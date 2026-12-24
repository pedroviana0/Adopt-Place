import { createHash } from "node:crypto";

import { Prisma, PrismaClient } from "@prisma/client";

const TABELA_MIGRATIONS = "_prisma_migrations";
const LINHAS_POR_LOTE = 1000;
const TEMPO_LIMITE_MS = 15 * 60 * 1000;

type Transacao = Prisma.TransactionClient;

export type TabelaCopiada = {
  nome: string;
  colunas: string[];
  total: number;
  /** SHA-256 do conteudo, independente da ordem das linhas. */
  resumo: string;
  /** Cada linha como o JSON que o proprio Postgres gerou. Nunca reinterpretar em JS. */
  linhas: string[];
};

export type CopiaBanco = {
  versaoPostgres: string;
  migrations: string[];
  tabelas: TabelaCopiada[];
  sequencias: { nome: string; valor: string }[];
};

export type Diferenca = {
  tabela: string;
  naCopia: number | null;
  noBanco: number | null;
  mesmoConteudo: boolean;
};

export function conectar(url: string): PrismaClient {
  return new PrismaClient({ datasources: { db: { url } }, log: [] });
}

function id(nome: string): string {
  return `"${nome.replaceAll('"', '""')}"`;
}

export function resumir(linhas: string[]): string {
  const hash = createHash("sha256");
  for (const linha of [...linhas].sort()) hash.update(linha).update("\n");
  return hash.digest("hex");
}

async function listarTabelas(tx: Transacao): Promise<string[]> {
  const tabelas = await tx.$queryRaw<{ nome: string }[]>`
    SELECT tablename::text AS nome FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> ${TABELA_MIGRATIONS}
    ORDER BY tablename::text COLLATE "C"`;
  return tabelas.map((t) => t.nome);
}

async function listarMigrations(tx: Transacao): Promise<string[]> {
  const [{ existe }] = await tx.$queryRaw<{ existe: boolean }[]>`
    SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS existe`;
  if (!existe) return [];

  const migrations = await tx.$queryRaw<{ nome: string }[]>`
    SELECT migration_name::text AS nome FROM public._prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
    ORDER BY migration_name::text COLLATE "C"`;
  return migrations.map((m) => m.nome);
}

async function lerTabela(tx: Transacao, nome: string): Promise<TabelaCopiada> {
  const colunas = await tx.$queryRaw<{ nome: string }[]>`
    SELECT column_name::text AS nome FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${nome} AND is_generated = 'NEVER'
    ORDER BY column_name::text COLLATE "C"`;
  const linhas = await tx.$queryRawUnsafe<{ linha: string }[]>(
    `SELECT to_jsonb(t)::text AS linha FROM public.${id(nome)} t`,
  );
  const textos = linhas.map((l) => l.linha);

  return {
    nome,
    colunas: colunas.map((c) => c.nome),
    total: textos.length,
    resumo: resumir(textos),
    linhas: textos,
  };
}

async function lerBanco(tx: Transacao): Promise<CopiaBanco> {
  await tx.$executeRaw`SET LOCAL TIME ZONE 'UTC'`;
  const [{ versao }] = await tx.$queryRaw<{ versao: string }[]>`
    SELECT current_setting('server_version') AS versao`;
  const migrations = await listarMigrations(tx);
  const tabelas: TabelaCopiada[] = [];
  for (const nome of await listarTabelas(tx)) tabelas.push(await lerTabela(tx, nome));
  const sequencias = await tx.$queryRaw<{ nome: string; valor: string }[]>`
    SELECT sequencename::text AS nome, last_value::text AS valor FROM pg_sequences
    WHERE schemaname = 'public' AND last_value IS NOT NULL
    ORDER BY sequencename::text COLLATE "C"`;

  return { versaoPostgres: versao, migrations, tabelas, sequencias };
}

/** Le tudo numa unica transacao so de leitura: a copia e a foto de um instante. */
export function copiarBanco(prisma: PrismaClient): Promise<CopiaBanco> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      return lerBanco(tx);
    },
    { isolationLevel: "RepeatableRead", timeout: TEMPO_LIMITE_MS, maxWait: 30_000 },
  );
}

export function comparar(copia: CopiaBanco, banco: CopiaBanco): Diferenca[] {
  const nomes = new Set([...copia.tabelas, ...banco.tabelas].map((t) => t.nome));
  return [...nomes].sort().map((tabela) => {
    const a = copia.tabelas.find((t) => t.nome === tabela);
    const b = banco.tabelas.find((t) => t.nome === tabela);
    return {
      tabela,
      naCopia: a?.total ?? null,
      noBanco: b?.total ?? null,
      mesmoConteudo: a !== undefined && a.resumo === b?.resumo,
    };
  });
}

async function exigirVazio(tx: Transacao, tabelas: string[]): Promise<void> {
  for (const nome of tabelas) {
    const [{ temLinha }] = await tx.$queryRawUnsafe<{ temLinha: boolean }[]>(
      `SELECT EXISTS (SELECT 1 FROM public.${id(nome)}) AS "temLinha"`,
    );
    if (temLinha) {
      throw new Error(
        `Restauracao recusada: o banco de destino nao esta vazio (tabela ${nome}). Nada foi alterado.`,
      );
    }
  }
}

/** Recusa destino com dados e diz se ainda falta criar as tabelas. */
export function examinarDestino(prisma: PrismaClient): Promise<{ semTabelas: boolean }> {
  return prisma.$transaction(async (tx) => {
    const tabelas = await listarTabelas(tx);
    await exigirVazio(tx, tabelas);
    return { semTabelas: tabelas.length === 0 };
  });
}

function exigirMesmaEstrutura(
  copia: CopiaBanco,
  destino: Map<string, string[]>,
  migrations: string[],
): void {
  if (copia.migrations.join() !== migrations.join()) {
    throw new Error(
      "Restauracao recusada: as migrations do destino nao sao as da copia. Use o codigo da data da copia.",
    );
  }
  const naCopia = copia.tabelas.map((t) => `${t.nome}(${t.colunas.join()})`);
  const noDestino = [...destino].map(([nome, colunas]) => `${nome}(${colunas.join()})`);
  if (naCopia.join(";") !== noDestino.join(";")) {
    throw new Error("Restauracao recusada: tabelas ou colunas do destino diferem da copia.");
  }
}

/** Tudo ou nada: qualquer erro ou diferenca desfaz a restauracao inteira. */
export function restaurarBanco(prisma: PrismaClient, copia: CopiaBanco): Promise<Diferenca[]> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET LOCAL TIME ZONE 'UTC'`;
      const nomes = await listarTabelas(tx);
      if (nomes.length > 0) {
        await tx.$executeRawUnsafe(
          `LOCK TABLE ${nomes.map((n) => `public.${id(n)}`).join(", ")} IN ACCESS EXCLUSIVE MODE`,
        );
      }
      await exigirVazio(tx, nomes);
      const estrutura = new Map<string, string[]>();
      for (const nome of nomes) estrutura.set(nome, (await lerTabela(tx, nome)).colunas);
      exigirMesmaEstrutura(copia, estrutura, await listarMigrations(tx));

      // Chaves estrangeiras conferidas so no fim: dispensa ordenar as tabelas
      // e aceita referencia circular.
      const chaves = await tx.$queryRaw<{ tabela: string; nome: string }[]>`
        SELECT r.relname::text AS tabela, c.conname::text AS nome
        FROM pg_constraint c
        JOIN pg_class r ON r.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = r.relnamespace
        WHERE c.contype = 'f' AND n.nspname = 'public' AND NOT c.condeferrable`;
      const alterarChaves = async (modo: string) => {
        for (const { tabela, nome } of chaves) {
          await tx.$executeRawUnsafe(
            `ALTER TABLE public.${id(tabela)} ALTER CONSTRAINT ${id(nome)} ${modo}`,
          );
        }
      };
      await alterarChaves("DEFERRABLE INITIALLY DEFERRED");

      for (const { nome, colunas, linhas } of copia.tabelas) {
        const lista = colunas.map(id).join(", ");
        for (let i = 0; i < linhas.length; i += LINHAS_POR_LOTE) {
          await tx.$executeRawUnsafe(
            `INSERT INTO public.${id(nome)} (${lista}) OVERRIDING SYSTEM VALUE
             SELECT ${lista} FROM jsonb_populate_recordset(NULL::public.${id(nome)}, $1::text::jsonb)`,
            `[${linhas.slice(i, i + LINHAS_POR_LOTE).join(",")}]`,
          );
        }
      }
      for (const { nome, valor } of copia.sequencias) {
        await tx.$executeRawUnsafe(
          `SELECT setval($1::text::regclass, $2::text::bigint)`,
          `public.${id(nome)}`,
          valor,
        );
      }

      await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      await alterarChaves("NOT DEFERRABLE");

      const diferencas = comparar(copia, await lerBanco(tx));
      const divergentes = diferencas.filter((d) => !d.mesmoConteudo);
      if (divergentes.length > 0) {
        throw new Error(
          `Restauracao desfeita: conteudo diferente em ${divergentes.map((d) => d.tabela).join(", ")}.`,
        );
      }
      return diferencas;
    },
    { timeout: TEMPO_LIMITE_MS, maxWait: 30_000 },
  );
}
