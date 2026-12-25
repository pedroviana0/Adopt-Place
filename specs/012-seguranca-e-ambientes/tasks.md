# Tarefas da spec 012

Cada tarefa escreve o teste antes. `[P]` pode andar em paralelo com as outras frentes.

## PR A: CI (`infra`)
- [x] T001 [P] Workflow com os dois portões, Postgres descartável, permissões só de leitura e nenhum segredo

## PR B: backend
- [x] T010 [P] Migration: `ConfiguracaoAmbiente` e tabela do limite de login (só criação)
- [x] T011 [P] Limite de login no banco (contrato 4), com teste em Postgres de verdade para SC-06
- [x] T012 [P] Rota do arquivo e `openHref` (contratos 1 e 2), incluindo o retorno do upload
- [x] T013 [P] 404 para animal não anunciado e filtro dos relacionados (contrato 3)
- [x] T014 Trava do seed, senha por variável e script `marcar-banco-demo` (contratos 5 e 6)
- [x] T015 Script de dados de referência, idempotente
- [x] T016 Script de criação de administrador

## PR C: ambientes (`infra`)
- [x] T020 [P] Encaminhamento de `/api` com `BACKEND_ORIGIN` em `frontend/nitro.config.ts`, os mesmos cabeçalhos e teste; prova em preview
- [x] T021 [P] Cópia de segurança cifrada, restauração em banco vazio e comparação de totais (SC-05)
- [x] T022 `DEPLOY.md`: criação da produção nova, ordem de publicação e plano de volta

## PR D: frontend
- [x] T030 [P] Login sem contas e modo demo com faixa (contrato 5)
- [x] T031 [P] Intervalo de 60 segundos em Navbar, sino e painel
- [x] T032 [P] Página do animal adotado (C2)
- [x] T033 Conferir que o pacote de produção não contém dado de demonstração (SC-02)

## Fecho (coordenador e `revisor`)
- [x] T040 Busca final pela senha antiga e pelos critérios SC-01 a SC-06
- [x] T041 `ENTREGA.md`, índice das specs e seção 10 do `CLAUDE.md`
