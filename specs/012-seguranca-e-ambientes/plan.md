# Plano da spec 012

## Quem faz o quê

| Frente | Requisitos | Arquivos |
|---|---|---|
| `backend` | RF-03 (seed), RF-04, RF-05, RF-06, RF-07, RF-08 | `prisma/`, `lib/`, `app/`, `__tests__/` |
| `frontend` | RF-02, RF-11, tela de C2 | `frontend/src/`, `__tests__/frontend/` |
| `infra` | RF-01, RF-09, RF-10 | `.github/`, `scripts/`, `frontend/nitro.config.ts`, `frontend/vercel.json`, `DEPLOY.md` |
| `revisor` | cada PR e os critérios SC-01 a SC-06 | só leitura |

O seed fica com o `backend` porque depende da migration de `ConfiguracaoAmbiente`.

## Ordem de publicação

A `main` publica sozinha, então a ordem importa:

1. **CI** (`infra`). Não muda o site.
2. **Migration** com `ConfiguracaoAmbiente` e a tabela do limite de login: só cria tabelas. Aplicada no
   banco **antes** do merge do backend.
3. **Backend**: rota de documento, `openHref`, 404 e limite de login. O frontend atual já abre o que
   vier em `openHref`, então não quebra no intervalo.
4. **`BACKEND_ORIGIN`** configurada na Vercel **antes** do merge que passa o encaminhamento de `/api` para a regra do Nitro.
5. **Frontend**: login sem contas, faixa, intervalos e tela de adotado.
6. **Produção nova** e cópia de segurança.

## Riscos

- O encaminhamento de `/api` some se a regra do Nitro não chegar à Vercel: provar num deploy de preview, só lendo, antes do merge. O login se testa no ambiente local.
- Os testes `frontend-vercel-headers.test.ts` e `documentos-saude.test.ts` fixam o formato antigo e
  mudam junto com o código.
- `__tests__/seed/organization-search-seed.test.ts` consulta um banco real. O CI precisa de um
  Postgres descartável, com migration e seed.
