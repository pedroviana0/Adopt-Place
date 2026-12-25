# AdoptPlace

O AdoptPlace conecta animais resgatados a famílias interessadas em adoção responsável na região
de Volta Redonda/RJ. A plataforma atende adotantes, organizações protetoras, acolhedores
independentes e administradores durante todo o ciclo da adoção: da vitrine ao novo lar.

**Sistema no ar:** [adoptplace-demo.vercel.app](https://adoptplace-demo.vercel.app), com dados de
demonstração.

Trabalho de Conclusão de Curso do IFRJ Campus Pinheiral, apresentado à banca em dezembro de 2026.
Construído com duas organizações reais da região, a Cia Animal VR e a SPA-VR. A base de municípios
cobre todo o Brasil, então qualquer ONG ou protetor independente pode usar.

## Funcionalidades

**Para quem quer adotar**

- Vitrine pública com filtros por espécie, porte, sexo, cidade e saúde, com paginação.
- Ficha do animal com fotos, dados, resumo de saúde, animais relacionados e responsável.
- Feels: descoberta de animais em cartões, um de cada vez, ordenados por distância real entre
  municípios, com raio opcional e as cidades alcançadas.
- Cadastro com validação de CPF, e-mail e telefone; cidade e UF derivadas do CEP.
- Triagem adaptativa preenchida uma vez e vista por todas as ONGs, com declaração de veracidade.
- Favoritos, solicitação de adoção, acompanhamento por status, avisos e mensagens.

**Para quem cuida dos animais**

- Painel operacional com o que precisa de atenção hoje, indicadores de adoção e de saúde, funil de
  adoção dos últimos 30 dias, atividade recente e ações rápidas.
- Gestão de animais com fotos e vínculos. Um animal só vai para a vitrine com pelo menos duas fotos.
- Central de Saúde: agenda de cuidados, atrasados, próximos 7 dias, animais em tratamento, testes
  positivos e conclusão de cuidado que vira registro no histórico.
- Documentos de saúde (exames, receitas, laudos) ligados ao animal.
- Lares temporários: tutores, animais vinculados e animais procurando lar. Visível só para a ONG.
- Análise de solicitações com a triagem em modo leitura, aprovação, recusa automática dos outros
  pedidos do mesmo animal, mensagens com o adotante e conclusão da adoção.
- Perfil público da organização, com catálogo próprio filtrável, e busca por nome que ignora caixa
  e acento.

**Geral**

- Notificações internas, administração de contas e temas claro e escuro.
- Layout responsivo, foco visível, skip-link e suporte a movimento reduzido.

### Privacidade por perfil

As respostas públicas não expõem CPF, CNPJ, e-mail, telefone ou coordenadas. Endereço público
completo existe somente para organizações. Acolhedores e adotantes exibem apenas o município.

A triagem e o endereço completo do adotante são selecionados pelo servidor somente para o próprio
adotante, para a administração ou para um responsável que tenha ou tenha tido uma solicitação
daquele adotante. Dados de lar temporário e tratamentos nunca saem nas consultas públicas.

### Segurança

- Senhas com bcrypt e comparação em tempo constante, para o login não revelar quais e-mails existem.
- Limite de tentativas de login.
- Todo corpo de requisição passa por schema Zod estrito; nenhuma consulta SQL crua.
- Cabeçalhos de segurança no frontend e na API (`X-Frame-Options`, CSP `frame-ancestors`,
  `nosniff`, HSTS, `Referrer-Policy`, `Permissions-Policy`).

Detalhes em [`docs/seguranca/revisao-banca-2026-11-29.md`](./docs/seguranca/revisao-banca-2026-11-29.md).

## Arquitetura

O repositório contém dois aplicativos TypeScript independentes:

| Camada           | Diretório                            | Tecnologias                                                           |
| ---------------- | ------------------------------------ | --------------------------------------------------------------------- |
| Backend e API    | raiz, `app/api/`, `lib/` e `prisma/` | Next.js 15, NextAuth, Prisma 5, PostgreSQL e Zod                      |
| Frontend oficial | `frontend/`                          | TanStack Start, React 19, Vite, React Query, Tailwind CSS e shadcn/ui |

Em desenvolvimento, o Vite encaminha `/api/*` para o backend em `http://localhost:3000`. O
frontend fica disponível em `http://localhost:8080`, preservando a autenticação por cookie na
mesma origem vista pelo navegador.

Em produção são dois projetos na Vercel, na região de São Paulo (`gru1`), e o banco é o Neon em
`sa-east-1`. O frontend reescreve `/api/*` para o backend, e o cookie continua first-party.

A coordenada de cada pessoa vem do centroide do município (tabela com os 5.571 municípios do IBGE).
O provedor de CEP só valida o CEP e devolve o código IBGE; nenhuma tela chama serviço externo para
calcular distância.

> `legacy/` contém uma interface histórica e não faz parte da aplicação atual.

## Pré-requisitos

- Node.js 18 ou superior.
- npm.
- PostgreSQL acessível localmente ou por um provedor compatível, como Neon.
- Credenciais do Uploadthing apenas para testar uploads reais.

## Configuração

1. Instale as dependências dos dois aplicativos:

```bash
npm install
npm --prefix frontend install
```

2. Copie o arquivo de ambiente e preencha os valores:

```bash
cp .env.example .env
```

| Variável            | Finalidade                                                                             |
| ------------------- | -------------------------------------------------------------------------------------- |
| `DATABASE_URL`      | String de conexão com o PostgreSQL                                                     |
| `NEXTAUTH_SECRET`   | Segredo de sessão; gere com `openssl rand -base64 32`                                  |
| `NEXTAUTH_URL`      | Em desenvolvimento, `http://localhost:3000`; em produção, a origem pública do frontend |
| `UPLOADTHING_TOKEN` | Token da aplicação no Uploadthing                                                      |

> Use um banco próprio e vazio para desenvolvimento: um Postgres local ou um projeto separado no Neon.
> Não use a produção nem uma cópia dela, porque o seed apaga todos os dados.

3. Prepare o Prisma e aplique as migrations:

```bash
npm run prisma:generate
npx prisma migrate deploy
```

4. Marque o banco de desenvolvimento como demo e carregue os dados fictícios:

```bash
npm run demo:marcar
PERMITIR_SEED_DEMO=true SEED_DEMO_PASSWORD='<escolha uma, com 12 caracteres ou mais>' npm run prisma:seed
```

No PowerShell, defina antes as variáveis com `$env:PERMITIR_SEED_DEMO = "true"` e
`$env:SEED_DEMO_PASSWORD = "..."`. As duas ficam só no terminal: não grave `PERMITIR_SEED_DEMO` em
arquivo nenhum, nem no `.env`, porque ela autoriza apagar todos os dados do banco. O seed mostra em qual
banco vai mexer; se houver nele usuários fora de `@example.com`, recusa e explica a variável
`SEED_APAGAR_CADASTROS`.

Para um banco sem dados fictícios, só com espécies, raças e municípios, use
`npm run dados:referencia`. Para criar um administrador, `npm run admin:criar`.

## Executando localmente

Abra dois terminais na raiz do repositório.

Backend:

```bash
npm run dev
```

Frontend:

```bash
npm --prefix frontend run dev
```

Acesse [http://localhost:8080](http://localhost:8080).

Os scripts `predev` verificam as portas 3000 e 8080 e interrompem a inicialização quando já existe
outro servidor ativo. Isso evita executar instâncias concorrentes e servir código desatualizado.

## Dados de demonstração

O seed (`prisma/seed.ts`) **apaga e recria** todos os dados, menos a tabela de municípios. Só roda em
banco marcado por `npm run demo:marcar`. Ele cria:

- 37 animais com duas fotos reais do mesmo indivíduo cada (Wikimedia Commons, autor e licença em
  `prisma/demo-animais.ts`), espalhados por Volta Redonda, Barra Mansa, Resende e Angra dos Reis.
- Histórico de saúde para as etiquetas Vacinado, Vermifugado e Testado da vitrine.
- Na Organização de Teste: cuidados atrasados e da semana, um animal em tratamento, um teste
  positivo, dois lares temporários com animais, animais relacionados, documentos e duas adoções
  concluídas (`prisma/demo-banca.ts`).
- O adotante aprovado com a triagem respondida. O animal sugerido para a demonstração ao vivo é o
  **Thor**.

Cada ensaio completo da demonstração aprova e conclui uma adoção no banco da demo. Para voltar ao
estado inicial, rode o seed de novo. Isso desloga todo mundo e troca os ids dos animais.

> O seed **nunca** roda na produção. Os dois ambientes estão descritos em [`DEPLOY.md`](./DEPLOY.md).

## Contas de demonstração

A senha é a que você definiu em `SEED_DEMO_PASSWORD`. A da conta de administração é sorteada pelo seed
e não é exibida.

| E-mail                            | Perfil        | Estado de demonstração                  |
| --------------------------------- | ------------- | --------------------------------------- |
| `admin.teste@example.com`         | Administração | Gestão de contas                        |
| `organizacao.teste@example.com`   | Organização   | Organização de Volta Redonda (da demo)  |
| `organizacao.resende@example.com` | Organização   | Organização de Resende                  |
| `acolhedor.teste@example.com`     | Acolhedor     | Acolhedor de Barra Mansa                |
| `acolhedor.angra@example.com`     | Acolhedor     | Acolhedor de Angra dos Reis             |
| `adotante.aprovado@example.com`   | Adotante      | Triagem concluída, duas adoções antigas |
| `adotante.pendente@example.com`   | Adotante      | Triagem pendente                        |

## Qualidade e testes

Backend, na raiz:

```bash
npx tsc --noEmit
npm test
npm run prisma:validate
```

Frontend:

```bash
npm --prefix frontend exec tsc -- --noEmit
npm --prefix frontend run build
```

Não execute o build enquanto o servidor de desenvolvimento correspondente estiver ativo: ambos
escrevem nos mesmos diretórios de saída.

## Estrutura principal

```text
app/api/                 endpoints HTTP do backend
lib/                     autenticação, queries, schemas e integrações
prisma/                  schema, migrations, seed e dados municipais
__tests__/               testes Vitest do backend, contratos e seed
frontend/src/routes/     páginas do frontend TanStack
frontend/src/components/ componentes de interface e produto
frontend/src/lib/data/   clientes tipados para /api
specs/                   especificações, planos e registros de entrega
docs/                    revisão de segurança e operação (cópia de segurança)
```

## Deploy

Produção e demonstração são ambientes separados, com o mesmo código. O roteiro completo, com as
variáveis de cada ambiente, a ordem de publicação e o plano de volta, está em
[`DEPLOY.md`](./DEPLOY.md). A cópia de segurança está em
[`docs/operacao/copia-de-seguranca.md`](./docs/operacao/copia-de-seguranca.md).

## Documentação do projeto

- [`CLAUDE.md`](./CLAUDE.md): contexto canônico, arquitetura e guardrails.
- [`specs/README.md`](./specs/README.md): índice das funcionalidades especificadas (001 a 012).
- [`specs/012-seguranca-e-ambientes/ENTREGA.md`](./specs/012-seguranca-e-ambientes/ENTREGA.md):
  entrega mais recente.
- [`docs/seguranca/revisao-banca-2026-11-29.md`](./docs/seguranca/revisao-banca-2026-11-29.md):
  revisão de segurança.
- [`DEPLOY.md`](./DEPLOY.md): publicação do sistema.

## Equipe

Arthur Reis, Gustavo Ferreira, Igor Gomes, Matheus Fortes, Pedro Sales, Pedro Viana e Petrus
Dalbosco. Com agradecimento aos professores Daniel Martins e Rosenclever Gazoni, à Cia Animal VR e
à SPA-VR.
