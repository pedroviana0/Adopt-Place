import type { PrismaClient } from "@prisma/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  conectar,
  copiarBanco,
  examinarDestino,
  restaurarBanco,
  type CopiaBanco,
} from "@/scripts/backup/banco";

// Usa Postgres de verdade e so roda com BACKUP_TESTE_DATABASE_URL, uma variavel
// propria para nunca cair no banco de trabalho. O banco precisa estar na propria
// maquina e sem nenhuma tabela; o teste cria as dele e as apaga no fim.
const url = process.env.BACKUP_TESTE_DATABASE_URL;

const CRIAR = [
  `CREATE TYPE "Situacao" AS ENUM ('ABERTA', 'FECHADA')`,
  `CREATE TABLE "Pessoa" (
     "id" serial PRIMARY KEY,
     "nome" text NOT NULL,
     "situacao" "Situacao",
     "dia" date,
     "criadoEm" timestamp(3),
     "comFuso" timestamptz,
     "latitude" double precision,
     "valor" numeric,
     "etiquetas" text[],
     "animalId" integer
   )`,
  `CREATE TABLE "Animal" (
     "id" integer PRIMARY KEY,
     "pessoaId" integer NOT NULL REFERENCES "Pessoa"("id")
   )`,
  // Fecha o circulo: Pessoa aponta para Animal, que aponta para Pessoa.
  `ALTER TABLE "Pessoa" ADD CONSTRAINT "Pessoa_animalId_fkey"
     FOREIGN KEY ("animalId") REFERENCES "Animal"("id")`,
];
const ENCHER = [
  `INSERT INTO "Pessoa"
     ("nome", "situacao", "dia", "criadoEm", "comFuso", "latitude", "valor", "etiquetas")
   VALUES
     (E'Açã "aspas" \\\\ \\n fim', 'FECHADA', '2024-02-29', '2026-01-01 23:59:59.999',
      '2026-01-01 10:00:00.123456-03', 0.1::float8 + 0.2::float8, 1.10, '{a,"b,c",NULL}'),
     ('', NULL, NULL, NULL, NULL, NULL, NULL, NULL)`,
  `INSERT INTO "Animal" VALUES (10, 1), (20, 2)`,
  `UPDATE "Pessoa" SET "animalId" = "id" * 10`,
];
const LIMPAR = `TRUNCATE "Pessoa", "Animal" RESTART IDENTITY`;

describe.skipIf(!url)("cópia e restauração em Postgres", () => {
  let prisma: PrismaClient;
  let criouTabelas = false;

  beforeAll(async () => {
    if (!["127.0.0.1", "localhost"].includes(new URL(url!).hostname)) {
      throw new Error("BACKUP_TESTE_DATABASE_URL precisa apontar para 127.0.0.1 ou localhost.");
    }
    prisma = conectar(url!);
    if (!(await examinarDestino(prisma)).semTabelas) {
      throw new Error("BACKUP_TESTE_DATABASE_URL precisa ser um banco sem tabelas.");
    }
    criouTabelas = true;
    for (const comando of CRIAR) await prisma.$executeRawUnsafe(comando);
  });

  beforeEach(async () => {
    for (const comando of ENCHER) await prisma.$executeRawUnsafe(comando);
  });

  afterEach(async () => {
    await prisma.$executeRawUnsafe(LIMPAR);
  });

  afterAll(async () => {
    if (criouTabelas) {
      await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "Pessoa", "Animal" CASCADE`);
      await prisma.$executeRawUnsafe(`DROP TYPE IF EXISTS "Situacao"`);
    }
    await prisma?.$disconnect();
  });

  const ler = () =>
    prisma.$queryRaw<Record<string, unknown>[]>`
      SELECT "nome", "situacao"::text, "dia"::text, "criadoEm"::text,
             ("comFuso" AT TIME ZONE 'UTC')::text AS "comFuso", "latitude", "valor"::text,
             "etiquetas"::text, "animalId"
      FROM "Pessoa" ORDER BY "id"`;
  const totais = async () => (await copiarBanco(prisma)).tabelas.map((t) => t.total);
  const chavesAdiaveis = async () =>
    prisma.$queryRaw`SELECT conname::text FROM pg_constraint WHERE contype = 'f' AND condeferrable`;

  it("devolve enum, nulo, data, float e referência circular com o mesmo conteúdo", async () => {
    const copia = await copiarBanco(prisma);
    const antes = await ler();
    await prisma.$executeRawUnsafe(LIMPAR);

    const diferencas = await restaurarBanco(prisma, copia);

    expect(diferencas).toEqual([
      { tabela: "Animal", naCopia: 2, noBanco: 2, mesmoConteudo: true },
      { tabela: "Pessoa", naCopia: 2, noBanco: 2, mesmoConteudo: true },
    ]);
    expect(await ler()).toEqual(antes);
    // Valores por extenso: a igualdade acima passaria se a leitura fosse cega.
    expect(antes[0]).toMatchObject({
      situacao: "FECHADA",
      dia: "2024-02-29",
      criadoEm: "2026-01-01 23:59:59.999",
      comFuso: "2026-01-01 13:00:00.123456",
      latitude: 0.30000000000000004,
      valor: "1.10",
      animalId: 10,
    });
    expect(antes[1]).toMatchObject({ nome: "", situacao: null, dia: null, latitude: null });
    expect(await chavesAdiaveis()).toEqual([]);
    // A numeracao automatica continua de onde parou.
    expect(
      await prisma.$queryRaw`INSERT INTO "Pessoa" ("nome") VALUES ('nova') RETURNING "id"`,
    ).toEqual([{ id: 3 }]);
  });

  async function esperarDesfeita(adulterar: (copia: CopiaBanco) => void, erro?: RegExp) {
    const copia = await copiarBanco(prisma);
    adulterar(copia);
    await prisma.$executeRawUnsafe(LIMPAR);
    const restauracao = expect(restaurarBanco(prisma, copia)).rejects;
    await (erro ? restauracao.toThrow(erro) : restauracao.toThrow());
    expect(await totais()).toEqual([0, 0]);
    expect(await chavesAdiaveis()).toEqual([]);
  }

  it("desfaz tudo quando o conteúdo diverge", async () => {
    await esperarDesfeita((copia) => {
      const pessoa = copia.tabelas.find((t) => t.nome === "Pessoa")!;
      pessoa.linhas = pessoa.linhas.map((linha) => linha.replace("FECHADA", "ABERTA"));
    }, /Restauracao desfeita: conteudo diferente em Pessoa/);
  });

  it("desfaz tudo quando sobra referência para linha que não veio", async () => {
    await esperarDesfeita((copia) => {
      copia.tabelas.find((t) => t.nome === "Animal")!.linhas = [];
    });
  });

  it("recusa banco com dados e não muda nada", async () => {
    const copia = await copiarBanco(prisma);
    const antes = await ler();
    await expect(restaurarBanco(prisma, copia)).rejects.toThrow(/nao esta vazio/);
    expect(await ler()).toEqual(antes);
  });
});
