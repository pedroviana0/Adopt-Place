-- CreateTable
CREATE TABLE "ConfiguracaoAmbiente" (
    "id" TEXT NOT NULL DEFAULT 'ambiente',
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ConfiguracaoAmbiente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TentativaLogin" (
    "chave" TEXT NOT NULL,
    "falhas" INTEGER NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TentativaLogin_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE INDEX "idx_tentativa_login_expira_em" ON "TentativaLogin"("expiraEm");
