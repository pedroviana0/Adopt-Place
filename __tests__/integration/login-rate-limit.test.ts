import { randomUUID } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { hashSync } from "bcryptjs";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { rodarTs, temBancoLocal, urlDoBanco } from "./apoio/banco";
import {
  ipDoVisitante,
  iniciarTentativa,
  JANELA_MS,
  MAX_FALHAS,
  MAX_FALHAS_IP,
} from "@/lib/login-rate-limit";
import { prisma as clienteDoApp } from "@/lib/prisma";

vi.unmock("@/lib/prisma");
// Cada contagem e uma gravacao em disco: numa maquina ocupada passa de 5 s.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const novoEmail = () => `limite-${randomUUID()}@example.com`;

describe.skipIf(!temBancoLocal)("limite de login no Postgres", () => {
  let banco: PrismaClient;
  let antes: Set<string>;

  const novas = async () =>
    (await banco.tentativaLogin.findMany()).filter((linha) => !antes.has(linha.chave));

  beforeAll(async () => {
    banco = new PrismaClient({ datasourceUrl: urlDoBanco });
    antes = new Set((await banco.tentativaLogin.findMany()).map((linha) => linha.chave));
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await banco.tentativaLogin.deleteMany({
      where: { chave: { in: (await novas()).map((linha) => linha.chave) } },
    });
  });

  afterAll(async () => {
    await banco.usuario.deleteMany({ where: { email: { startsWith: "limite-" } } });
    await Promise.all([banco.$disconnect(), clienteDoApp.$disconnect()]);
  });

  it("SC-06: falhas de login somam entre processos diferentes", async () => {
    const [alvo, outro] = [novoEmail(), novoEmail()];
    const senha = randomUUID();
    const senhaHash = hashSync(senha, 4);
    await banco.usuario.createMany({
      data: [alvo, outro].map((email) => ({ email, senhaHash, tipoPerfil: "ADMIN" as const })),
    });
    const entrar = async (email: string, senhas: string[]) => {
      const { codigo, texto } = await rodarTs("__tests__/integration/apoio/tentar-login.ts", {
        TESTE_EMAIL: email,
        TESTE_SENHAS: JSON.stringify(senhas),
      });
      expect(codigo, texto).toBe(0);
      // A reserva em memoria nao pode ter entrado no lugar do banco.
      expect(texto).not.toContain("Limite de login");
      return JSON.parse(texto.trim()) as { pid: number; entrou: boolean[] };
    };
    const erradas = Array<string>(MAX_FALHAS / 2).fill("senha-errada");

    const [a, b] = await Promise.all([entrar(alvo, erradas), entrar(alvo, erradas)]);
    expect(a.pid).not.toBe(b.pid);
    expect([...a.entrou, ...b.entrou]).not.toContain(true);
    expect(await novas()).toMatchObject([{ falhas: MAX_FALHAS }]);

    // Um terceiro processo, com a senha certa, encontra a conta travada.
    expect((await entrar(alvo, [senha])).entrou).toEqual([false]);
    // A trava e do e-mail: outra conta entra, e o login certo limpa a contagem.
    expect((await entrar(outro, ["senha-errada", senha])).entrou).toEqual([false, true]);
    expect(await novas()).toHaveLength(1);
  });

  it("deixa passar exatamente o limite numa rajada simultanea", async () => {
    const email = novoEmail();
    const tentativas = await Promise.all(
      Array.from({ length: 30 }, () => iniciarTentativa(email, null)),
    );
    expect(tentativas.filter((t) => !t.bloqueada)).toHaveLength(MAX_FALHAS);
    expect(await novas()).toMatchObject([{ falhas: 30 }]);
  });

  it("nao grava e-mail nem IP em claro", async () => {
    const email = novoEmail();
    await iniciarTentativa(email, "203.0.113.9");
    const linhas = await novas();
    expect(linhas).toHaveLength(2);
    for (const linha of linhas) expect(linha.chave).toMatch(/^[0-9a-f]{64}$/);
  });

  it("libera depois da janela, sem que novas tentativas a estendam", async () => {
    const email = novoEmail();
    await iniciarTentativa(email, null);
    const [primeira] = await novas();
    expect(primeira.expiraEm.getTime()).toBeGreaterThan(Date.now() + JANELA_MS - 60_000);

    for (let i = 0; i < MAX_FALHAS; i += 1) await iniciarTentativa(email, null);
    expect((await iniciarTentativa(email, null)).bloqueada).toBe(true);
    expect((await novas())[0].expiraEm).toEqual(primeira.expiraEm);

    await banco.tentativaLogin.update({
      where: { chave: primeira.chave },
      data: { expiraEm: new Date(Date.now() - 1) },
    });
    expect((await iniciarTentativa(email, null)).bloqueada).toBe(false);
  });

  it("qualquer tentativa apaga todos os registros vencidos, de quem quer que sejam", async () => {
    const chaves = [randomUUID(), randomUUID()];
    await banco.tentativaLogin.createMany({
      data: chaves.map((chave) => ({ chave, falhas: 3, expiraEm: new Date(Date.now() - 1000) })),
    });

    await iniciarTentativa(novoEmail(), null);

    expect(await banco.tentativaLogin.count({ where: { chave: { in: chaves } } })).toBe(0);
  });

  it("trava por IP acima do limite, sem somar no e-mail, e login certo nao zera o IP", async () => {
    const ip = `198.51.100.${Math.floor(Math.random() * 250)}`;
    for (let i = 0; i < MAX_FALHAS_IP; i += 1) {
      expect((await iniciarTentativa(novoEmail(), ip)).bloqueada).toBe(false);
    }
    const contagemDoIp = async () => Math.max(...(await novas()).map((linha) => linha.falhas));
    const vitima = novoEmail();

    const linhasAntes = (await novas()).length;
    expect((await iniciarTentativa(vitima, ip)).bloqueada).toBe(true);
    expect(await novas()).toHaveLength(linhasAntes);
    expect((await iniciarTentativa(vitima, null)).bloqueada).toBe(false);

    const total = await contagemDoIp();
    await (await iniciarTentativa(novoEmail(), ip)).acertou();
    expect(await contagemDoIp()).toBe(total);
  });
});

describe("IP do visitante", () => {
  const com = (valor: string) => new Headers({ "x-forwarded-for": valor });

  afterEach(() => vi.unstubAllEnvs());

  it("fica desligado sem LOGIN_IP_HEADER", () => {
    vi.stubEnv("LOGIN_IP_HEADER", "");
    expect(ipDoVisitante(com("203.0.113.9"))).toBeNull();
  });

  it.each([
    ["203.0.113.9", "203.0.113.9"],
    ["203.0.113.9, 10.0.0.1", null],
    ["nao-e-ip", null],
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
    ["2001:DB8:1:2::9", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["::ffff:203.0.113.9", "203.0.113.9"],
  ])("le %s como %s", (valor, esperado) => {
    vi.stubEnv("LOGIN_IP_HEADER", "x-forwarded-for");
    expect(ipDoVisitante(com(valor))).toBe(esperado);
  });

  it("ignora a falta do cabecalho", () => {
    vi.stubEnv("LOGIN_IP_HEADER", "x-forwarded-for");
    expect(ipDoVisitante(new Headers())).toBeNull();
    expect(ipDoVisitante(undefined)).toBeNull();
  });
});
