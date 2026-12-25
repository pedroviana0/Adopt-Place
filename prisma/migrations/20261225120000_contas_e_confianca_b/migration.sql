-- AlterTable
ALTER TABLE "Animal" ADD COLUMN     "idadeMinimaConfirmadaEm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SolicitacaoAdocao" ADD COLUMN     "conferidoPorUsuarioId" TEXT,
ADD COLUMN     "contratoAssinadoEm" TIMESTAMP(3),
ADD COLUMN     "decididaEm" TIMESTAMP(3),
ADD COLUMN     "documentoConferidoEm" TIMESTAMP(3),
ADD COLUMN     "orientacaoConfirmadaEm" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "SolicitacaoAdocao" ADD CONSTRAINT "SolicitacaoAdocao_conferidoPorUsuarioId_fkey" FOREIGN KEY ("conferidoPorUsuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

