import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, expect } from "vitest";

import { rodar, temBancoLocal, urlDoBanco } from "./banco";

/*
 * Para testes que usam o cliente do app (`@/lib/prisma`) num banco de verdade.
 * Importe ANTES de qualquer modulo do app: a DATABASE_URL passa a apontar para
 * um schema so deste arquivo de teste, criado no inicio e apagado no fim.
 */
const schema = `teste_${randomUUID().replaceAll("-", "")}`;

if (temBancoLocal) {
  const endereco = new URL(urlDoBanco);
  endereco.searchParams.set("schema", schema);
  process.env.DATABASE_URL = endereco.toString();

  beforeAll(async () => {
    const { codigo, texto } = await rodar(
      ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      { DATABASE_URL: process.env.DATABASE_URL },
    );
    expect(codigo, texto).toBe(0);
  }, 120_000);

  afterAll(async () => {
    const banco = new PrismaClient({ datasourceUrl: urlDoBanco });
    await banco.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await banco.$disconnect();
  }, 120_000);
}

export { temBancoLocal };
