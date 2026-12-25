# Deploy do AdoptPlace

Dois ambientes, mesmo código, nada em comum entre os dados:

| | Produção | Demonstração |
|---|---|---|
| Dados | só de pessoas e animais reais | só fictícios, recriados pelo seed |
| Banco (Neon) | projeto próprio | projeto próprio, marcado como demo |
| Backend (Vercel, raiz do repositório) | projeto próprio | projeto próprio |
| Frontend (Vercel, pasta `frontend/`) | projeto próprio | projeto próprio, com `VITE_MODO_DEMO=true` |
| Arquivos (UploadThing) | app próprio | app próprio |

São quatro projetos na Vercel ligados ao mesmo repositório. **Todo merge na `main` publica os
quatro.** Não existe branch por ambiente: o que muda é só variável.

O navegador fala só com o frontend, que encaminha `/api/*` para o backend do mesmo ambiente. É isso
que mantém o cookie de login na mesma origem.

Contas, pagamentos, segredos e qualquer ação em produção dependem do ok do Pedro.

## Variáveis de cada ambiente

**Backend** (Settings → Environment Variables):

| Nome | Valor |
|---|---|
| `DATABASE_URL` | conexão do banco **daquele** ambiente |
| `NEXTAUTH_SECRET` | `openssl rand -base64 32`, um diferente por ambiente |
| `NEXTAUTH_URL` | URL pública do **frontend** daquele ambiente |
| `UPLOADTHING_TOKEN` | token V7 completo do app do UploadThing daquele ambiente (a chave `sk_...` não serve) |
| `LOGIN_IP_HEADER` | nome do cabeçalho que traz o IP do visitante. **Condição para abrir o cadastro ao público**: sem ela, login, cadastro e "esqueci a senha" ficam sem limite por IP. Antes de criar, faça a prova da seção "Provar o cabeçalho do IP" |
| `APP_URL` | URL pública do **frontend** daquele ambiente, com `https://`. É a base dos links enviados por e-mail |
| `RESEND_API_KEY` | chave de envio do Resend, só da produção. A cota é por conta do Resend: a demonstração e o site de teste ficam sem chave ou usam conta própria |
| `EMAIL_REMETENTE` | `AdoptPlace <nome@dominio>`, com o domínio já verificado no Resend |
| `EMAIL_LIMITE_DIARIO` | opcional, padrão 100. Total de e-mails por dia; 30% ficam guardados para a redefinição de senha e o aviso de troca de e-mail. O dia vira à meia-noite UTC. Não passe do limite do plano do Resend |
| `VITE_CONTATO_EMAIL` | opcional. Canal de contato citado nos e-mails; sem ela, nenhum contato é prometido. Crie também no projeto do **frontend**, com o mesmo valor: nas telas ela só aparece depois de publicar o frontend de novo |

Sem `APP_URL`, `RESEND_API_KEY` ou `EMAIL_REMETENTE`, cadastro e login funcionam, mas nenhum e-mail
sai: ninguém confirma a conta nem redefine a senha. O log do backend mostra `SEM_APP_URL` ou
`SEM_CONFIGURACAO`.

**Frontend**, todas lidas no build (mudou, precisa de novo deploy):

| Nome | Produção | Demonstração |
|---|---|---|
| `BACKEND_ORIGIN` | origem do backend de produção | origem do backend da demo |
| `NITRO_PRESET` | `vercel` | `vercel` |
| `VITE_MODO_DEMO` | **não criar** | `true` |
| `VITE_DEMO_PASSWORD` | **não criar** | a mesma senha usada em `SEED_DEMO_PASSWORD` |

`BACKEND_ORIGIN` é obrigatória: `https://`, sem barra no fim e sem caminho, por exemplo
`https://api.exemplo.com`. Quem a lê é `frontend/nitro.config.ts`, no começo do `vite build`;
ausente ou inválida, o deploy falha e o site anterior continua no ar. O endereço
vira uma regra de rota da própria Vercel dentro do pacote gerado. Fora da Vercel a variável é
opcional: sem ela, o build local sai sem o encaminhamento, e em desenvolvimento quem encaminha é o
proxy do Vite. O CI gera o pacote dos dois jeitos e confere a regra.

Marque `BACKEND_ORIGIN` para **Production e Preview**, em **todo** projeto de frontend ligado a este
repositório; sem o escopo Preview, todo PR falha no build daquele projeto.
Nos projetos de produção, prefira desligar os deploys de preview: assim nenhum código de PR roda com
as variáveis de produção.

Toda variável `VITE_*` vai para o pacote que o navegador baixa. Nunca ponha segredo nela;
`VITE_DEMO_PASSWORD` só existe porque as contas da demo são públicas de propósito.

**Só no terminal de quem executa**, nunca na Vercel nem em arquivo: `SEED_DEMO_PASSWORD` (12
caracteres ou mais), `PERMITIR_SEED_DEMO`, `SEED_APAGAR_CADASTROS`, `RESTORE_DATABASE_URL` e `BACKUP_ENCRYPTION_KEY`.

## Scripts do banco

Rodam na raiz, contra a `DATABASE_URL` do terminal. **Se ela não estiver definida ali, o Prisma usa a
do `.env` sem avisar**: defina e confira o host antes de cada comando desta tabela.

| Comando | Produção | Demo | O que faz |
|---|---|---|---|
| `npx prisma migrate deploy` | sim | sim | aplica as migrations pendentes |
| `npm run dados:referencia` | sim | dispensável | insere espécies, raças e municípios. Pode repetir; nunca apaga |
| `npm run admin:criar` | sim | não | cria um administrador, sem mostrar nem gravar a senha |
| `npm run demo:marcar` | **nunca** | uma vez | grava no banco a marca de demo. Recusa banco com e-mail fora de `@example.com` |
| `npm run prisma:seed` | **nunca** | sim | apaga tudo e recria os dados fictícios. Exige a marca, `PERMITIR_SEED_DEMO=true` e `SEED_DEMO_PASSWORD`. Com cadastros de visitantes, exige também `SEED_APAGAR_CADASTROS` |

### Apontar o terminal para um banco

Não edite o `.env` para isso. Numa janela nova do PowerShell, na raiz do repositório:

```powershell
$env:DATABASE_URL = Read-Host "Cole a conexao"
npm run backup:host
```

**Confira o host antes de seguir.** `Read-Host` evita que a conexão fique no histórico do terminal.
Ao terminar, feche a janela.

## Criar a produção

1. **Banco.** Criar um projeto novo no Neon, em `sa-east-1`. No campo da versão, **escolher Postgres
   16**: o Neon pode sugerir outra, e o CI testa na 16. Não copie nem ramifique o da demo.
2. **Tabelas e referência.** Com o terminal apontado para ele e o host conferido:

   ```powershell
   npx prisma migrate deploy
   npm run dados:referencia
   ```
3. **Arquivos.** Criar um app novo no UploadThing e guardar o token V7.
4. **Backend.** Na Vercel, Add New → Project, este repositório, Root Directory `/`. Preencher as
   variáveis do backend e publicar. `NEXTAUTH_URL` entra no passo 6.
5. **Frontend.** Outro projeto, Root Directory `frontend`, com `BACKEND_ORIGIN` apontando para a URL
   do passo 4 e `NITRO_PRESET=vercel`. Sem nenhuma variável de demo. Publicar.
6. **Ligar as pontas.** `NEXTAUTH_URL` do backend = URL do frontend. Redeploy do backend.
7. **Administrador.** `npm run admin:criar`, com e-mail e senha escolhidos por quem executa. Não
   passe a senha como argumento do comando: ela ficaria no histórico.
8. **Conferir** com a lista abaixo.
9. **Cópia de segurança** diária ligada e uma restauração ensaiada **antes** do primeiro dado real:
   [`docs/operacao/copia-de-seguranca.md`](docs/operacao/copia-de-seguranca.md).

## Preparar ou reiniciar a demo

Com o terminal apontado para o banco da demo e o host conferido:

```powershell
npx prisma migrate deploy
npm run demo:marcar                       # só na primeira vez
$env:PERMITIR_SEED_DEMO = "true"
$env:SEED_DEMO_PASSWORD = Read-Host "Senha da demo"
npm run prisma:seed
```

O seed desloga todo mundo e troca os ids dos animais. Se a senha mudou, atualize
`VITE_DEMO_PASSWORD` no frontend da demo e publique de novo.

## Publicar uma mudança

1. PR com o CI verde.
2. **Migration antes do merge, em todos os bancos.** O site de teste da internet também publica a
   `main`, então o banco dele entra na conta. Se o PR traz migration, aplique no banco de teste com
   `npx prisma migrate deploy`, confira, e depois na produção, cada uma numa janela apontada para o
   seu banco e com o host conferido. Só então faça o merge. Na ordem inversa, o site sobe lendo coluna
   que ainda não existe.
3. Se a migration altera ou apaga algo que já existe, faça antes uma cópia manual da produção
   (`npm run backup:criar`) e ensaie a migration nessa cópia restaurada.
4. **Variável nova antes do merge**, em todos os projetos que a usam.
5. Merge, com o ok do Pedro.
6. Conferir os dois sites. Se houve migration, atualizar o SHA do workflow de cópia de segurança.

### Ordem da spec 012

1. CI.
2. Migration de `ConfiguracaoAmbiente` e do limite de login, aplicada nos bancos.
3. Backend.
4. `BACKEND_ORIGIN` criada nos projetos de frontend já existentes, em Production e Preview,
   antes de publicar uma versão que tenha `frontend/nitro.config.ts` (PR #151 em diante).
5. Prova do encaminhamento em preview (seção abaixo) e merge.
6. Frontend, com as variáveis de demo criadas antes no projeto da demo.
7. Produção nova e cópia de segurança.

### Ordem da spec 013, fatia A

1. Domínio de envio verificado no Resend, com os registros de DNS que ele pedir.
2. `APP_URL`, `RESEND_API_KEY`, `EMAIL_REMETENTE` e, se for o caso, `EMAIL_LIMITE_DIARIO` no backend.
   Antes de abrir o cadastro ao público, também `LOGIN_IP_HEADER`, já provada.
3. Cópia manual (`npm run backup:criar`) e a migration `20261224180000_contas_e_confianca_a`, no banco
   de teste e depois na produção. Ela retira a obrigação do CNPJ, então vale o passo 3 da lista
   acima: ensaiar na cópia restaurada.
4. Envio real de teste, pelo painel do Resend ou por um ambiente que não seja a produção, para uma
   caixa de fora do domínio. Conferir se chegou e se não caiu no spam.
5. Merge. Em seguida, criar uma conta de teste no site e abrir o link recebido.

**Voltar o código depois da primeira ONG sem CNPJ.** O código anterior a esta fatia espera um CNPJ em
toda organização e não conhece a coluna vazia. Antes de voltar, conte as organizações sem CNPJ. Se
houver alguma, prefira corrigir para a frente com um PR novo. Não preencha CNPJ inventado e não
devolva a obrigação à coluna. Voltar o código também desliga a confirmação de e-mail e a saída das
outras sessões ao trocar a senha.

### Provar o cabeçalho do IP

Antes de criar `LOGIN_IP_HEADER`, no ambiente publicado e passando pela URL do **frontend**:

1. O cabeçalho escolhido traz o IP de quem acessa.
2. **Duas redes diferentes geram dois valores diferentes**, por exemplo o Wi-Fi e a rede do celular. Se
   vier o mesmo valor, ele é o IP do encaminhamento: o site inteiro dividiria os mesmos limites, como
   10 pedidos de senha por hora, e em silêncio, porque a resposta de "esqueci a senha" não muda.
3. O visitante não consegue escrevê-lo: um pedido que já chega com o cabeçalho preenchido à mão tem de
   mostrar o IP real, e não o valor inventado.

### Provar o encaminhamento em preview

Feito no PR #151. Repita ao mudar `frontend/nitro.config.ts` ou `frontend/backend-origin.ts`, antes do merge:

1. No projeto do frontend da demo, criar `BACKEND_ORIGIN` em Production e Preview, com a origem do
   backend da demo. Em Settings, Environment Variables, conferir que a opção **Enable access to
   System Environment Variables** está ligada: sem ela, o build não sabe que está na Vercel e
   deixa de exigir `BACKEND_ORIGIN`. Vale para todo projeto de frontend.
2. Abrir o PR (ou Redeploy do preview, se ele foi criado antes da variável) e esperar o build.
3. Na URL do preview, já autenticado na Vercel se ela pedir, conferir:
   - `/api/animais` responde JSON com animais. Se vier 404 ou uma página HTML, o encaminhamento não
     funcionou;
   - no DevTools, aba Rede, a resposta da página inicial traz `X-Frame-Options: DENY`,
     `Content-Security-Policy`, `Strict-Transport-Security`, `Referrer-Policy` e
     `Permissions-Policy`;
   - `/api/auth/session`, sem login, responde JSON (`null`), e não uma página HTML;
   - no deploy, aba Functions (ou Resources), a região é `gru1`.
   O preview usa o backend e o banco apontados em `BACKEND_ORIGIN`, já publicados: confira só
   lendo, sem criar conta, fazer pedido nem enviar arquivo. O login se testa no ambiente local.
4. Provar a trava: apagar `BACKEND_ORIGIN` só do escopo Preview e fazer Redeploy. O build tem de
   falhar citando a variável. Recriá-la em seguida e repetir o build.
5. Se o passo 3 falhar, não faça o merge.

## Conferir depois de publicar

- Produção: a vitrine abre sem erro, sem faixa de demonstração e sem lista de contas no login; o
  administrador entra.
- Demo: faixa visível, vitrine com animais, "Entrar como" funciona.
- Nos dois: `/api/animais` na URL do **frontend** responde JSON.
- Falha só no login costuma ser `NEXTAUTH_URL` (tem de ser a URL do frontend) ou `BACKEND_ORIGIN`.

## Plano de volta

**O site quebrou depois de um merge.** Na Vercel, no projeto afetado: Deployments → o deploy
anterior → Instant Rollback. **No plano Hobby só dá para voltar ao deploy de produção imediatamente
anterior** ([documentação](https://vercel.com/docs/instant-rollback)); se o defeito entrou antes dele,
o caminho é reverter o PR no GitHub e esperar o novo deploy. Vale para backend e frontend, e cada
deploy carrega o próprio encaminhamento de `/api`, então voltar o frontend também volta o endereço do
backend daquele deploy. Depois,
reverta o PR no GitHub: enquanto a volta estiver ativa, novos merges não vão ao ar sozinhos. Com o
revert publicado, promova-o: isso religa a publicação automática.

**Variável errada.** Corrija e faça Redeploy: o deploy no ar continua com o valor antigo.

**Migration.** Não existe comando de desfazer. As que só criam tabela não atrapalham o código
anterior: volte o código e deixe a tabela lá. Para as demais, escreva uma migration nova que
corrija. Nunca use `migrate reset`.

**Dado apagado ou corrompido.** Até 6 horas atrás, use a restauração do próprio Neon. Além disso, a
cópia de segurança.

## Restaurar uma cópia

Só em banco **vazio**, nunca por cima do atual: o comando recusa. O banco com problema fica guardado
até o fim.

1. Criar um banco vazio no Neon, com a **mesma versão principal do Postgres ou mais nova** que a da
   cópia. A produção é **16**.
2. Baixar o artefato da cópia no repositório privado e extrair o `.apbk` para fora do repositório.
3. Usar o código da data da cópia: `git checkout <commit que estava na main>` e `npm ci`.
4. Numa janela nova do PowerShell:

   ```powershell
   $env:RESTORE_DATABASE_URL = Read-Host "Conexao do banco VAZIO (direta, sem -pooler)"
   $env:BACKUP_ENCRYPTION_KEY = Read-Host "Chave da copia"
   npm run backup:restaurar -- "C:\caminho\adoptplace-....apbk"
   ```

   Ele mostra o host de destino, cria as tabelas, insere, compara total e conteúdo de cada tabela e
   só então confirma.
5. Voltar à `main` e aplicar no banco restaurado as migrations posteriores à cópia, na mesma janela:

   ```powershell
   git checkout main
   git pull
   npm ci
   $env:DATABASE_URL = $env:RESTORE_DATABASE_URL
   npm run backup:host
   ```

   **Pare e confira:** as duas linhas têm de mostrar o mesmo banco, o que acabou de ser restaurado. Se
   o comando falhar ou os bancos diferirem, não siga. Só então:

   ```powershell
   npx prisma migrate deploy
   ```

   O `migrate deploy` só olha para `DATABASE_URL`; sem ela no terminal, migraria o banco do `.env`.
6. **Reaplicar as exclusões de conta feitas depois da cópia.** A cópia traz de volta quem pediu para
   sair, e isso precisa ser refeito antes de o banco receber acesso. _Passo reservado: a lista de
   exclusões e o comando nascem na spec 013. Até lá, confira à mão os pedidos recebidos desde a data
   da cópia._
7. Trocar `DATABASE_URL` no backend, fazer Redeploy e conferir o site.
8. Conferir os arquivos: `npm run backup:conferir -- <arquivo> --lista <destino.json>` traz a lista
   da data da cópia, para comparar com o painel do UploadThing.
9. Apagar da máquina a cópia e a lista, e fechar o terminal.
