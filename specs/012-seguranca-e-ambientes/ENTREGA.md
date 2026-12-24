# Entrega — Spec 012: Segurança e ambientes

| | |
|---|---|
| **Período** | 2026-12-24 → |
| **Branch** | `012-seguranca-e-ambientes` e uma branch por PR de `tasks.md` |
| **PRs** | #149, #150, #151, #152, #153, #154, #155, #156, #157, #158 |
| **Status** | CÓDIGO ENTREGUE. Falta criar o ambiente de produção separado (seção 4) |
| **Spec** | [`spec.md`](spec.md) |

## 1. O que a spec promete

| Frente | Estado |
|---|---|
| CI (RF-10) | Entregue |
| Documentos e animais não anunciados (RF-06, RF-07) | Entregue |
| Limite de login no banco (RF-08) | Entregue por e-mail; por IP existe e nasce desligado |
| Seed, dados de referência e administrador (RF-03 a RF-05) | Entregue |
| Cópia de segurança (RF-09) | Comandos e ensaio no CI entregues; a rotina diária não foi ligada |
| Endereço do backend por ambiente e modo demo (RF-01, RF-02) | Entregue no código; os ambientes ainda não foram separados |
| Consultas a cada 60 segundos (RF-11) | Entregue |

## 2. O que foi entregue

| PR | Merge | Conteúdo |
|---|---|---|
| #149 | `f1f6f2e` | CI em todo PR, com Postgres 16 descartável, sem segredo |
| #150 | `2ace1e2` | Arquivo de documento de saúde por rota do sistema; animal não anunciado responde 404 |
| #153, #154 | `a6961af`, `a335539` | Contas e faixa de demonstração só com `VITE_MODO_DEMO`; página do adotado; verificador do pacote; HEIC sem tipo informado |
| #152 | `2bca201` | Limite de login no banco, trava do seed e os scripts `demo:marcar`, `dados:referencia` e `admin:criar` |
| #151 | `52da471` | `BACKEND_ORIGIN`, comandos `backup:*`, `DEPLOY.md` e `README.md` revisados |
| #155 | `24399eb` | `getServerSession` lê o estado e o perfil da conta no banco, a cada chamada |
| #157 | ver histórico | Falha ao ler a sessão com nova tentativa; página logada sem sessão vai ao login; capacidade da ONG opcional |
| #156 | `133c178` | Seed confere de novo os usuários antes de apagar; endereço do banco com parâmetros restritos |

**Migration:** `20261224120000_ambiente_e_limite_de_login`, aplicada na produção em 2026-12-24, antes
do merge do #152. Só cria duas tabelas e um índice.

**Critérios:**

| Critério | Como foi conferido |
|---|---|
| SC-01 | Busca pela senha antiga nos arquivos versionados: nenhuma ocorrência. Ela segue no histórico do git, então não pode voltar a ser usada |
| SC-02 | `frontend/scripts/verificar-pacote.mjs`, no CI, nos pacotes de produção e de demonstração. Conferido também nos arquivos do site publicado |
| SC-03 | Acesso: `__tests__/api/health-document-file.test.ts`. Endereço fora das respostas: `__tests__/api/health-documents.test.ts` e `__tests__/queries/documentos-saude.test.ts` |
| SC-04 | `__tests__/integration/scripts-de-banco.test.ts`, com contagem de todas as tabelas |
| SC-05 | Passo "Copia de seguranca e restauracao em banco vazio" do CI |
| SC-06 | `__tests__/integration/login-rate-limit.test.ts`, com processos diferentes |

## 3. Decisões que não se reabrem

C1 a C5 da `spec.md`, e mais:

- **Sessão num ponto só.** `auth` não é exportado por `lib/auth.ts`; código novo usa `getServerSession`.
- **Seed exige três coisas:** a variável de autorização, a senha e a marca gravada no banco.
  Se houver usuário fora de `@example.com`, exige também o endereço do banco em `SEED_APAGAR_CADASTROS`.
- **`VITE_MODO_DEMO` só em projeto ligado a um banco de demonstração.** Nunca num que use dados reais.

## 4. O que a spec previa e não foi entregue

- **Produção e demonstração separadas.** O código e o roteiro estão prontos (`DEPLOY.md`); criar os
  projetos depende do dono.
- **Cópia diária.** Há o modelo em `docs/operacao/backup-diario.modelo.yml`. Ligá-la depende de decidir
  onde a cópia fica.
- **Limite por IP.** Ligar só depois de provar, no ambiente publicado, qual cabeçalho traz o IP do visitante.
- **Provas que faltam:** documento aberto com conta de ONG no site publicado, arquivo perto de 10 MB,
  iPhone e envio real de HEIC.

## 5. Armadilhas descobertas

- Um dos testes não simula o Prisma: `organization-search-seed.test.ts` lê a `DATABASE_URL` do `.env`.
- `dashboard-render.test.ts` importa o React de `frontend/node_modules`: worktree novo e CI precisam
  instalar as dependências do `frontend/` antes de `npm test`.
- **`vite build` pode terminar o pacote e não encerrar.** Use `scripts/build-frontend.mjs`, que confere o
  pacote, encerra o processo e devolve o código de saída certo.
- **Dois builds do frontend ao mesmo tempo se atropelam** quando dividem `frontend/node_modules` (`.nitro`).
- **`vercel.ts` não aceita valor calculado em `rewrites`:** a Vercel valida o arquivo antes do build. Por
  isso `/api` é regra de rota do Nitro (C1).
- **Todo projeto de frontend na Vercel precisa de `BACKEND_ORIGIN`**, em Production e Preview, e da opção
  "Enable access to System Environment Variables" ligada. Sem a variável, o build falha de propósito.
- **Testes de integração precisam de `NEXTAUTH_SECRET`.** `__tests__/integration/apoio/banco.ts` define um
  valor de teste.
- **Teste verde não prova a regra.** Nas revisões, a regra foi retirada de propósito para ver o teste
  falhar; assim apareceram proteções sem cobertura.

- **Visitante que se cadastra durante o seed da demo pode interrompê-lo** entre as duas conferências. Basta
  rodar de novo.

## 6. Onde o código vive

| Assunto | Lugar |
|---|---|
| CI | `.github/workflows/ci.yml`, `scripts/build-frontend.mjs`, `scripts/conferir-rotas-vercel.mjs` |
| Documento de saúde | `app/api/saude/documentos/[id]/arquivo/route.ts`, `lib/uploadthing-storage.ts` |
| Login e sessão | `lib/login-rate-limit.ts`, `lib/auth-credentials.ts`, `lib/auth.ts` |
| Travas de banco | `prisma/demo-guard.ts`, `prisma/endereco-do-banco.ts`, `scripts/executar.ts` |
| Cópia de segurança | `scripts/backup/`, `docs/operacao/` |
| Encaminhamento de `/api` | `frontend/nitro.config.ts`, `frontend/backend-origin.ts` |
| Demonstração | `frontend/src/components/app/demo/`, `frontend/scripts/verificar-pacote.mjs` |

## 7. Para quem vier depois

A spec 013 acrescenta a versão da sessão em `getServerSession`: não crie outro ponto de leitura. Leia o
`DEPLOY.md` antes de criar projeto na Vercel ou banco no Neon.
