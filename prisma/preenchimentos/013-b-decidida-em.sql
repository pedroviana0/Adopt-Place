-- Preenche a data da decisao dos pedidos decididos antes da migration
-- 20261225120000_contas_e_confianca_b. Nao e migration: altera dado existente e
-- so roda a parte, com autorizacao propria. Rodar de novo nao muda nada.
-- Sem ele o sistema funciona igual: data nula usa "dataAtualizacao".
UPDATE "SolicitacaoAdocao"
SET "decididaEm" = "dataAtualizacao"
WHERE "decididaEm" IS NULL
  AND "status" IN ('APROVADA', 'RECUSADA', 'CONCLUIDA');
