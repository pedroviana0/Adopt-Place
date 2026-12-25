import { randomUUID } from "node:crypto";

import { Prisma, PrismaClient } from "@prisma/client";
import { compareSync } from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { rodar, rodarTs, temBancoLocal, urlDoBanco } from "./apoio/banco";

// Cada execucao cria um schema so dela no mesmo servidor, aplica as migrations
// nele e o apaga no fim. O banco que os outros testes leem nao e tocado.
describe.skipIf(!temBancoLocal)("scripts que escrevem no banco", () => {
  const schema = `teste_${randomUUID().replaceAll("-", "")}`;
  const senhaDemo = randomUUID();
  const senhaAdmin = randomUUID();
  const emailAdmin = "pessoa@dominio-real.test";
  let url: string;
  let banco: PrismaClient;

  const autorizado = () => ({
    DATABASE_URL: url,
    PERMITIR_SEED_DEMO: "true",
    SEED_DEMO_PASSWORD: senhaDemo,
  });
  const seed = (env: Record<string, string | undefined> = {}) =>
    rodarTs("prisma/seed.ts", { ...autorizado(), ...env });
  const marcar = () => rodarTs("scripts/marcar-banco-demo.ts", { DATABASE_URL: url });
  const criarAdmin = (argumentos: string[] = [], password: string = senhaAdmin) =>
    rodarTs(
      "scripts/criar-admin.ts",
      { DATABASE_URL: url, ADMIN_EMAIL: emailAdmin, ADMIN_PASSWORD: password },
      argumentos,
    );

  /** Total de linhas de todas as tabelas do schema. */
  async function contagens(): Promise<Record<string, number>> {
    const totais: Record<string, number> = {};
    for (const { name } of Prisma.dmmf.datamodel.models) {
      const tabela = (name[0].toLowerCase() + name.slice(1)) as "usuario";
      totais[name] = await banco[tabela].count();
    }
    return totais;
  }

  beforeAll(async () => {
    const endereco = new URL(urlDoBanco);
    endereco.searchParams.set("schema", schema);
    url = endereco.toString();
    const { codigo, texto } = await rodar(
      ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      { DATABASE_URL: url },
    );
    expect(codigo, texto).toBe(0);
    banco = new PrismaClient({ datasourceUrl: url });
  }, 120_000);

  afterAll(async () => {
    await banco?.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await banco?.$disconnect();
  }, 120_000);

  it("dados:referencia insere, pode repetir e nunca apaga", async () => {
    const referencia = () => rodarTs("scripts/dados-referencia.ts", { DATABASE_URL: url });
    const primeira = await referencia();
    expect(primeira.codigo, primeira.texto).toBe(0);
    const especie = await banco.especie.findFirstOrThrow();
    await banco.raca.create({ data: { nome: "Raca cadastrada a mao", especieId: especie.id } });
    const antes = await contagens();
    expect(antes.Municipio).toBeGreaterThan(5000);
    expect(antes.Especie).toBe(2);

    expect((await referencia()).codigo).toBe(0);
    expect(await contagens()).toEqual(antes);
  }, 120_000);

  it("admin:criar cria uma vez, recusa repetido e nao mostra a senha", async () => {
    const comArgumento = await criarAdmin([senhaAdmin]);
    expect(comArgumento.codigo).toBe(1);
    expect(comArgumento.texto).not.toContain(senhaAdmin);
    expect((await criarAdmin([], "curta")).codigo).toBe(1);
    expect(await banco.usuario.count()).toBe(0);

    const criado = await criarAdmin();
    expect(criado.codigo, criado.texto).toBe(0);
    expect(criado.texto).not.toContain(senhaAdmin);
    const admin = await banco.usuario.findUniqueOrThrow({ where: { email: emailAdmin } });
    expect(admin).toMatchObject({ tipoPerfil: "ADMIN", ativo: true });
    expect(compareSync(senhaAdmin, admin.senhaHash)).toBe(true);

    const repetido = await criarAdmin([], randomUUID());
    expect(repetido.codigo).toBe(1);
    expect(repetido.texto).toContain("Ja existe");
    expect(await banco.usuario.findUniqueOrThrow({ where: { email: emailAdmin } })).toEqual(admin);
  }, 120_000);

  it("SC-04: o seed recusa banco sem a marca e nao muda nenhuma contagem", async () => {
    const antes = await contagens();
    expect(antes.Usuario).toBe(1);

    const { codigo, texto } = await seed();
    expect(codigo).toBe(1);
    expect(texto).toContain("nao esta marcado");
    expect(await contagens()).toEqual(antes);
  }, 60_000);

  it("demo:marcar recusa banco com usuario real e pode repetir no banco ficticio", async () => {
    const recusada = await marcar();
    expect(recusada.codigo).toBe(1);
    expect(recusada.texto).not.toContain(emailAdmin);
    expect(await banco.configuracaoAmbiente.count()).toBe(0);

    await banco.usuario.deleteMany();
    expect((await marcar()).codigo).toBe(0);
    expect((await marcar()).codigo).toBe(0);
    expect(await banco.configuracaoAmbiente.findMany()).toEqual([{ id: "ambiente", demo: true }]);
  }, 60_000);

  it("com a marca, o seed ainda exige autorizacao e senha", async () => {
    const antes = await contagens();
    for (const env of [
      { PERMITIR_SEED_DEMO: "" },
      { PERMITIR_SEED_DEMO: "1" },
      { SEED_DEMO_PASSWORD: "" },
      { SEED_DEMO_PASSWORD: "onze-letras" },
    ]) {
      const { codigo, texto } = await seed(env);
      expect(codigo).toBe(1);
      expect(texto).toContain("Seed recusado");
    }
    expect(await contagens()).toEqual(antes);
  }, 60_000);

  it("com a marca, recusa se houver cadastro fora do dominio ficticio", async () => {
    const visitante = "visitante@dominio-real.test";
    await banco.usuario.create({
      data: { email: visitante, senhaHash: "x", tipoPerfil: "ADMIN" },
    });
    const antes = await contagens();
    const alvo = new URL(url);
    const servidorEBanco = `${alvo.host}${alvo.pathname}`;

    // Sem autorizacao, com um "sim" generico e com o endereco incompleto.
    for (const SEED_APAGAR_CADASTROS of [undefined, "true", servidorEBanco]) {
      const { codigo, texto } = await seed({ SEED_APAGAR_CADASTROS });
      expect(codigo).toBe(1);
      expect(texto).toContain("1 usuario(s)");
      expect(texto).not.toContain(visitante);
    }
    expect(await contagens()).toEqual(antes);

    const { codigo, texto } = await seed({
      SEED_APAGAR_CADASTROS: `${servidorEBanco}?schema=${schema}`,
    });
    expect(codigo, texto).toBe(0);
    expect(await banco.usuario.count({ where: { email: visitante } })).toBe(0);
  }, 120_000);

  it("autorizado, cria a demo com a senha informada, menos no administrador", async () => {
    const { codigo, texto } = await seed();
    expect(codigo, texto).toBe(0);
    expect(texto).not.toContain(senhaDemo);

    const usuarios = await banco.usuario.findMany({ include: { aceites: true } });
    expect(usuarios).toHaveLength(7);
    for (const usuario of usuarios) {
      // Sem isto a demonstracao para na confirmacao de e-mail ou no aceite.
      expect(usuario.emailConfirmadoEm, usuario.email).toBeInstanceOf(Date);
      expect(usuario.aceites.map((a) => a.documento).sort()).toEqual([
        "MAIORIDADE",
        "PRIVACIDADE",
        "TERMOS",
      ]);
      expect(compareSync(senhaDemo, usuario.senhaHash), usuario.email).toBe(
        usuario.tipoPerfil !== "ADMIN",
      );
    }
    // A marca sobrevive: da para rodar o seed de novo.
    expect((await banco.configuracaoAmbiente.findFirst())?.demo).toBe(true);
  }, 120_000);
});
