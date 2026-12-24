# Entrega — Spec 012: Segurança e ambientes

| | |
|---|---|
| **Período** | 2026-12-24 → |
| **Branch** | `012-seguranca-e-ambientes` e uma branch por PR de `tasks.md` |
| **PRs** | |
| **Status** | EM ANDAMENTO |
| **Spec** | [`spec.md`](spec.md) |

## 1. O que a spec promete

| Frente | Estado |
|---|---|
| Spec, contratos, plano e tarefas | Escritos |
| CI | Em aberto |
| Backend | Em aberto |
| Ambientes e cópia de segurança | Em aberto |
| Frontend | Em aberto |

## 2. O que foi entregue

Nada em código ainda.

**Linha de base (2026-12-24, `524e940`):** `tsc` da raiz e do frontend verdes. Os 524 testes passam
com um Postgres local que tem migrations e seed. O build do frontend gera o pacote completo, mas o
processo não encerrou sozinho nesta máquina (ver seção 5).

## 3. Decisões que não se reabrem

C1 a C5 da `spec.md`.

## 4. O que a spec previa e não foi entregue

Preencher ao fechar.

## 5. Armadilhas descobertas

- Um dos testes não simula o Prisma: `organization-search-seed.test.ts` lê a `DATABASE_URL` do `.env`.
- `dashboard-render.test.ts` importa o React de `frontend/node_modules`: worktree novo e CI precisam
  instalar as dependências do `frontend/` antes de `npm test`.
- `npm run build` no frontend terminou em 52 s ("You can deploy this build") e o `vite build` seguiu
  aberto por minutos, até ser encerrado. Causa não investigada. O CI precisa de limite de tempo.

## 6. Onde o código vive

Preencher por PR.

## 7. Para quem vier depois

Preencher ao fechar.
