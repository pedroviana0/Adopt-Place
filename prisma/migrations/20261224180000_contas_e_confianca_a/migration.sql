-- CreateEnum
CREATE TYPE "TipoTokenConta" AS ENUM ('CONFIRMAR_EMAIL', 'REDEFINIR_SENHA');

-- CreateEnum
CREATE TYPE "DocumentoLegal" AS ENUM ('TERMOS', 'PRIVACIDADE', 'MAIORIDADE');

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "emailConfirmadoEm" TIMESTAMP(3),
ADD COLUMN     "versaoSessao" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Organizacao" ADD COLUMN     "instagram" TEXT,
ADD COLUMN     "responsavelCpf" TEXT,
ALTER COLUMN "cnpj" DROP NOT NULL;

-- CreateTable
CREATE TABLE "TokenConta" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tipo" "TipoTokenConta" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenConta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AceiteLegal" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "documento" "DocumentoLegal" NOT NULL,
    "versao" TEXT NOT NULL,
    "aceitoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AceiteLegal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TokenConta_tokenHash_key" ON "TokenConta"("tokenHash");

-- CreateIndex
CREATE INDEX "idx_token_conta_usuario_tipo" ON "TokenConta"("usuarioId", "tipo");

-- CreateIndex
CREATE UNIQUE INDEX "AceiteLegal_usuarioId_documento_versao_key" ON "AceiteLegal"("usuarioId", "documento", "versao");

-- CreateIndex
CREATE UNIQUE INDEX "Organizacao_responsavelCpf_key" ON "Organizacao"("responsavelCpf");

-- AddForeignKey
ALTER TABLE "TokenConta" ADD CONSTRAINT "TokenConta_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AceiteLegal" ADD CONSTRAINT "AceiteLegal_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

