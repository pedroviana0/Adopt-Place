# Tarefas da spec 012

Cada tarefa escreve o teste antes. `[P]` pode andar em paralelo com as outras frentes.

## PR A: CI (`infra`)
- [ ] T001 [P] Workflow com os dois portões, Postgres descartável, permissões só de leitura e nenhum segredo

## PR B: backend
- [ ] T010 [P] Migration: `ConfiguracaoAmbiente` e tabela do limite de login (só criação)
- [ ] T011 [P] Limite de login no banco (contrato 4), com teste em Postgres de verdade para SC-06
- [ ] T012 [P] Rota do arquivo e `openHref` (contratos 1 e 2), incluindo o retorno do upload
- [ ] T013 [P] 404 para animal não anunciado e filtro dos relacionados (contrato 3)
- [ ] T014 Trava do seed, senha por variável e script `marcar-banco-demo` (contratos 5 e 6)
- [ ] T015 Script de dados de referência, idempotente
- [ ] T016 Script de criação de administrador

## PR C: ambientes (`infra`)
- [ ] T020 [P] Encaminhamento de `/api` com `BACKEND_ORIGIN` em `frontend/nitro.config.ts`, os mesmos cabeçalhos e teste; prova em preview
- [ ] T021 [P] Cópia de segurança cifrada, restauração em banco vazio e comparação de totais (SC-05)
- [ ] T022 `DEPLOY.md`: criação da produção nova, ordem de publicação e plano de volta

## PR D: frontend
- [ ] T030 [P] Login sem contas e modo demo com faixa (contrato 5)
- [ ] T031 [P] Intervalo de 60 segundos em Navbar, sino e painel
- [ ] T032 [P] Página do animal adotado (C2)
- [ ] T033 Conferir que o pacote de produção não contém dado de demonstração (SC-02)

## Fecho (coordenador e `revisor`)
- [ ] T040 Busca final pela senha antiga e pelos critérios SC-01 a SC-06
- [ ] T041 `ENTREGA.md`, índice das specs e seção 10 do `CLAUDE.md`
