# Spec 012: Segurança e ambientes

**Branch**: `012-seguranca-e-ambientes` · **Criada em**: 2026-12-24 · **Estado**: Em andamento

## Por quê

O TCC terminou e o AdoptPlace vai receber pessoas e animais reais. Esta spec prepara o terreno: um
ambiente de produção limpo, uma demonstração separada, e as proteções que o uso real pede.

## Histórias

### US1 (P1): produção e demonstração separadas

A equipe mantém dois sites com o mesmo código. A demonstração só tem dados fictícios e avisa isso.
A produção só tem dados reais.

- **RF-01** O endereço do backend é configurado por ambiente, na hora do build. Não existe branch
  permanente por ambiente. Build sem o endereço configurado falha.
- **RF-02** Com `VITE_MODO_DEMO=true`, o login mostra as contas de demonstração (nunca a de
  administrador) e uma faixa avisa que os dados são fictícios. Sem a variável, nada disso entra no
  pacote gerado.
- **RF-03** O seed de demonstração lê a senha de `SEED_DEMO_PASSWORD` e só roda com autorização
  explícita e num banco marcado como demo. Fora disso, falha antes da primeira escrita.
- **RF-04** Um script idempotente insere espécies, raças e municípios. Nunca apaga.
- **RF-05** Um script cria administrador com e-mail e senha informados por quem executa, sem
  mostrar nem gravar a senha.

### US2 (P1): documentos e animais só aparecem para quem deve ver

- **RF-06** O arquivo de um documento de saúde é entregue por uma rota do sistema que confere sessão,
  conta ativa e dono, com `Cache-Control: private, no-store`. As respostas da API não trazem o
  endereço do armazenamento.
- **RF-07** A página pública de um animal responde 404 se ele não estiver anunciado
  (`EM_CUIDADOS`). Animais relacionados seguem a mesma regra.

### US3 (P1): login protegido entre instâncias

- **RF-08** O limite de tentativas fica no banco, por e-mail e por IP, e preserva a proteção de tempo
  de resposta de `lib/auth-credentials.ts`.

### US4 (P1): recuperar os dados

- **RF-09** Cópia de segurança do banco e da lista de arquivos, com restauração testada num banco
  vazio e documentada.

### US5 (P2): qualidade e consumo

- **RF-10** Todo PR roda os dois portões automaticamente.
- **RF-11** Avisos, navbar e painel consultam o servidor a cada 60 segundos. A conversa aberta
  continua em 15 segundos.

## Critérios de sucesso

- **SC-01** Nenhum arquivo do repositório contém senha de demonstração.
- **SC-02** O pacote de produção do frontend não contém e-mail nem senha de conta de demonstração.
- **SC-03** A rota de documento nega acesso sem login, com perfil adotante e com login de outro
  responsável. Nenhuma resposta da API contém o endereço do armazenamento de um documento.
- **SC-04** O seed contra um banco sem a marca de demo falha e as contagens das tabelas não mudam.
- **SC-05** Uma cópia restaurada num banco vazio tem os mesmos totais por tabela.
- **SC-06** Falhas de login somam entre processos diferentes.

## Decisões

| # | Decisão | Motivo |
|---|---|---|
| C1 | O endereço do backend vem da variável `BACKEND_ORIGIN`, lida no build por `frontend/vercel.ts`, que substitui `frontend/vercel.json` | A Vercel executa esse arquivo no build e aceita só um arquivo de configuração por projeto. A documentação não confirma variável no destino do rewrite nem o uso em subpasta (lida em 2026-12-24): provar em preview. Se falhar, a alternativa é a regra de rota do Nitro |
| C2 | `/animais/[id]` continua respondendo para `DISPONIVEL`, `EM_PROCESSO_ADOCAO` e `ADOTADO`. Adotado mostra "Já foi adotado" e não oferece o pedido | Link antigo compartilhado não quebra, e a história do animal continua visível |
| C3 | O limite de login por IP é mais folgado que o por e-mail | Muitas pessoas podem dividir o mesmo IP numa rede de celular ou numa feira de adoção |
| C4 | A marca de demo é um dado gravado no banco, além da variável de ambiente | Variável errada no terminal não basta para apagar um banco |
| C5 | Cópia de segurança diária, cifrada, guardada fora deste repositório | O repositório é público, e o plano gratuito do Neon só restaura as últimas 6 horas (documentação lida em 2026-12-24) |

## Fora de escopo

E-mail, recuperação de senha, termos, cadastro sem CNPJ e demais itens de conta (spec 013). Hospedagem
fora da Vercel (spec 017).
