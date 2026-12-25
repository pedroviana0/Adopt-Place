import { randomUUID } from "node:crypto";

import { temBancoLocal } from "./apoio/schema-proprio";

import type { Prisma } from "@prisma/client";
import { compareSync, hashSync } from "bcryptjs";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as confirmar } from "@/app/api/conta/confirmar-email/route";
import { POST as esqueci } from "@/app/api/conta/esqueci-senha/route";
import { POST as redefinir } from "@/app/api/conta/redefinir-senha/route";
import { POST as reenviar } from "@/app/api/conta/reenviar-confirmacao/route";
import { POST as trocar } from "@/app/api/conta/trocar-senha/route";
import { PATCH as editarPerfil } from "@/app/api/perfil/route";
import { getServerSession } from "@/lib/auth";
import { authorizeCredentials } from "@/lib/auth-credentials";
import {
  criarToken,
  enviarConfirmacao,
  enviarRedefinicao,
  invalidarAnteriores,
} from "@/lib/conta/tokens";
import { depoisDaResposta } from "@/lib/depois-da-resposta";
import { enviarEmail, type Email } from "@/lib/email/enviar";
import { MAX_ENVIOS, MAX_FALHAS } from "@/lib/login-rate-limit";
import { prisma } from "@/lib/prisma";

vi.unmock("@/lib/prisma");
vi.mock("@/lib/email/enviar", () => ({ enviarEmail: vi.fn() }));
vi.setConfig({ testTimeout: 60_000 });

const SENHA = "senha-atual-1";
const NOVA = "senha-nova-22";
const caixa: Email[] = [];

const pedido = (corpo: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api", { method: "POST", headers, body: JSON.stringify(corpo) });
const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const codigo = async (resposta: Response) => (await resposta.json()).error?.code;

async function novaConta(dados: Partial<Prisma.UsuarioCreateInput> = {}) {
  const usuario = await prisma.usuario.create({
    data: {
      email: `conta-${randomUUID()}@example.com`,
      senhaHash: hashSync(SENHA, 4),
      tipoPerfil: "ACOLHEDOR",
      acolhedor: {
        create: {
          nomeCompleto: "Pessoa de Teste",
          cpf: randomUUID().slice(0, 11),
          telefone: "24999999999",
          endereco: "Rua A",
          cidade: "Volta Redonda",
          estado: "RJ",
        },
      },
      ...dados,
    },
  });
  vi.mocked(getServerSession).mockResolvedValue({
    expires: "2099-01-01T00:00:00.000Z",
    user: { id: usuario.id, email: "do-cookie@example.com", ativo: true },
  } as never);
  return usuario;
}
/** Token como o de um e-mail que o provedor aceitou. */
async function emitir(...dados: Parameters<typeof criarToken>) {
  const token = await criarToken(...dados);
  if (token) await invalidarAnteriores(token);
  return token;
}
const reler = (id: string) => prisma.usuario.findUniqueOrThrow({ where: { id } });

/** Roda o que ficou agendado para depois da resposta. */
async function terminar() {
  const tarefas = vi.mocked(depoisDaResposta).mock.calls.splice(0).map(([tarefa]) => tarefa);
  for (const tarefa of tarefas) await tarefa();
  return tarefas.length;
}
const tokenDe = (email: Email) => email.texto.match(/#token=([\w-]+)/)![1];

describe.skipIf(!temBancoLocal)("conta no Postgres", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    caixa.length = 0;
    await prisma.tentativaLogin.deleteMany();
    vi.mocked(enviarEmail).mockImplementation(async (email) => {
      caixa.push(email);
      return true;
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  afterAll(() => prisma.$disconnect());

  describe("confirmacao de e-mail", () => {
    it("confirma, aceita o mesmo link de novo sem mudar nada, e o banco guarda apenas o hash", async () => {
      const { id, email } = await novaConta();
      expect((await reenviar()).status).toBe(202);
      expect(caixa).toMatchObject([{ para: email }]);

      const token = tokenDe(caixa[0]);
      const linhas = await prisma.tokenConta.findMany({ where: { usuarioId: id } });
      expect(JSON.stringify(linhas)).not.toContain(token);

      const duas = await Promise.all([confirmar(pedido({ token })), confirmar(pedido({ token }))]);
      expect(duas.map((r) => r.status)).toEqual([200, 200]);
      const { emailConfirmadoEm } = await reler(id);
      expect(emailConfirmadoEm).toBeInstanceOf(Date);
      expect((await confirmar(pedido({ token }))).status).toBe(200);
      expect((await reler(id)).emailConfirmadoEm).toEqual(emailConfirmadoEm);

      // Com o e-mail trocado, ou passado o prazo, o link antigo nao diz nada.
      await prisma.usuario.update({ where: { id }, data: { emailConfirmadoEm: null } });
      expect(await codigo(await confirmar(pedido({ token })))).toBe("TOKEN_INVALID");
      expect((await reler(id)).emailConfirmadoEm).toBeNull();
      await prisma.usuario.update({ where: { id }, data: { emailConfirmadoEm } });
      await prisma.tokenConta.updateMany({
        where: { usuarioId: id },
        data: { expiraEm: new Date(Date.now() - 1) },
      });
      expect(await codigo(await confirmar(pedido({ token })))).toBe("TOKEN_INVALID");
      expect(await codigo(await reenviar())).toBe("ALREADY_CONFIRMED");
    });

    it("recusa token vencido, de outro tipo, substituido ou malformado", async () => {
      const { id, email } = await novaConta();
      const vencido = (await emitir(id, email, "CONFIRMAR_EMAIL"))!;
      await prisma.tokenConta.updateMany({
        where: { usuarioId: id },
        data: { expiraEm: new Date(Date.now() - 1) },
      });
      const substituido = (await emitir(id, email, "CONFIRMAR_EMAIL"))!;
      const valido = (await emitir(id, email, "CONFIRMAR_EMAIL"))!;
      const deSenha = (await emitir(id, email, "REDEFINIR_SENHA"))!;

      for (const token of [vencido, substituido, deSenha, "inventado", "", null]) {
        expect(await codigo(await confirmar(pedido({ token })))).toBe("TOKEN_INVALID");
      }
      expect((await reler(id)).emailConfirmadoEm).toBeNull();
      // Criar o token de senha nao derruba o de confirmacao.
      expect((await confirmar(pedido({ token: valido }))).status).toBe(200);
    });

    it("link substituido nao vale nem com a conta ja confirmada; e nao serve para a senha", async () => {
      const { id, email } = await novaConta();
      const substituido = (await emitir(id, email, "CONFIRMAR_EMAIL"))!;
      const token = (await emitir(id, email, "CONFIRMAR_EMAIL"))!;
      const naSenha = await redefinir(pedido({ token, password: NOVA }));
      expect([naSenha.status, await codigo(naSenha)]).toEqual([400, "TOKEN_INVALID"]);
      expect((await reler(id)).versaoSessao).toBe(0);

      expect((await confirmar(pedido({ token }))).status).toBe(200);
      expect(await codigo(await confirmar(pedido({ token: substituido })))).toBe("TOKEN_INVALID");
    });

    it.each(["confirmar", "redefinir"])("%s ao mesmo tempo que outro link nao se travam", async (acao) => {
      const { id, email } = await novaConta();
      const tipo = acao === "confirmar" ? "CONFIRMAR_EMAIL" : "REDEFINIR_SENHA";
      const token = (await emitir(id, email, tipo))!;
      let resposta!: Promise<Response>;
      // Segura a conta, como criarToken e a troca de e-mail, e so depois os tokens.
      await prisma.$transaction(
        async (tx) => {
          await tx.usuario.update({ where: { id }, data: { versaoSessao: { increment: 0 } } });
          resposta =
            acao === "confirmar"
              ? confirmar(pedido({ token }))
              : redefinir(pedido({ token, password: NOVA }));
          resposta.catch(() => undefined);
          await esperar(1500);
          await tx.tokenConta.updateMany({
            where: { usuarioId: id, usadoEm: null },
            data: { usadoEm: new Date() },
          });
        },
        { timeout: 30_000 },
      );
      expect(await codigo(await resposta)).toBe("TOKEN_INVALID");
    });

    it("limita os reenvios por hora, mesmo simultaneos", async () => {
      await novaConta();
      const status = (await Promise.all(Array.from({ length: 6 }, () => reenviar()))).map(
        (resposta) => resposta.status,
      );
      expect(status.filter((s) => s === 202)).toHaveLength(MAX_ENVIOS);
      expect(status.filter((s) => s === 429)).toHaveLength(6 - MAX_ENVIOS);
    });

    it("sem envio, responde 503 e nao gasta o limite da hora", async () => {
      await novaConta();
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      for (let i = 0; i <= MAX_ENVIOS; i += 1) {
        // Provedor que recusa e configuracao que falta chegam por caminhos diferentes.
        if (i % 2) vi.mocked(enviarEmail).mockResolvedValueOnce(false);
        else vi.mocked(enviarEmail).mockRejectedValueOnce(new Error("para pessoa@example.com"));
        const falha = await reenviar();
        expect([falha.status, await codigo(falha)]).toEqual([503, "EMAIL_UNAVAILABLE"]);
      }
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/@|token/);
      log.mockRestore();
      const status = [];
      for (let i = 0; i <= MAX_ENVIOS; i += 1) status.push((await reenviar()).status);
      expect(status).toEqual([...Array(MAX_ENVIOS).fill(202), 429]);
    });

    it("pedidos simultaneos deixam um unico token valendo", async () => {
      const { id, email } = await novaConta();
      await Promise.all(Array.from({ length: 5 }, () => emitir(id, email, "CONFIRMAR_EMAIL")));
      expect(await prisma.tokenConta.count({ where: { usuarioId: id, usadoEm: null } })).toBe(1);
    });
  });

  describe("limites de envio", () => {
    const enviadosPara = (email: string) => caixa.filter((e) => e.para === email).length;

    it("por destino: 3 por hora, sem contar maiusculas nem o que vem depois do +", async () => {
      const nome = randomUUID();
      const contas = [];
      for (const email of [1, 2, 3, 4, 5].map((n) => `${nome}+${n}@example.com`)) {
        contas.push(await novaConta({ email }));
      }
      const enviados = await Promise.all(contas.map((c) => enviarConfirmacao(c.id, c.email)));
      expect(enviados.filter((r) => r === "enviado")).toHaveLength(MAX_ENVIOS);
      expect(enviados.filter((r) => r === "limite")).toHaveLength(2);
      expect(caixa).toHaveLength(MAX_ENVIOS);
      // A senha tem a sua propria contagem, e o endereco da conta nao muda.
      await enviarRedefinicao(contas[4].email);
      expect(enviadosPara(contas[4].email)).toBeGreaterThanOrEqual(1);
      expect((await reler(contas[4].id)).email).toBe(`${nome}+5@example.com`);
      expect(await codigo(await reenviar())).toBe("TOO_MANY_REQUESTS");
    });

    it("geral por dia: a confirmacao para em 70% e a senha usa o que sobra", async () => {
      vi.stubEnv("EMAIL_LIMITE_DIARIO", "10");
      const contas = [];
      for (let i = 0; i < 12; i += 1) contas.push(await novaConta());
      // Endereco sem conta nao gasta o limite de ninguem.
      for (let i = 0; i < 5; i += 1) await enviarRedefinicao(`ninguem-${randomUUID()}@example.com`);

      const enviados = await Promise.all(contas.map((c) => enviarConfirmacao(c.id, c.email)));
      expect(enviados.filter((r) => r === "enviado")).toHaveLength(7);
      expect(enviados.filter((r) => r === "indisponivel")).toHaveLength(5);
      expect(await codigo(await reenviar())).toBe("EMAIL_UNAVAILABLE");

      caixa.length = 0;
      await Promise.all(contas.slice(0, 5).map((c) => enviarRedefinicao(c.email)));
      expect(caixa).toHaveLength(3);
    });

    it("senha: pedidos para variacoes com + nao bloqueiam a dona do endereco", async () => {
      const nome = randomUUID();
      const { email } = await novaConta({ email: `${nome}@example.com` });
      for (let i = 0; i < MAX_ENVIOS; i += 1) await enviarRedefinicao(`${nome}+x@example.com`);
      expect(caixa).toEqual([]);
      await enviarRedefinicao(email);
      expect(caixa.map((e) => e.para)).toEqual([email]);
      // Endereco sem conta nao deixa rastro no limite: sobram so as contagens acima.
      const linhas = await prisma.tentativaLogin.count();
      await enviarRedefinicao(`ninguem-${randomUUID()}@example.com`);
      expect(await prisma.tentativaLogin.count()).toBe(linhas);
    });

    it("aviso de troca: usa a parte guardada e conta so por conta", async () => {
      vi.stubEnv("EMAIL_LIMITE_DIARIO", "14");
      for (let i = 0; i < 9; i += 1) {
        const c = await novaConta();
        expect(await enviarConfirmacao(c.id, c.email)).toBe("enviado");
      }
      caixa.length = 0;
      const nome = randomUUID();
      const avisados = [];
      // Uma a mais que o limite por hora: a caixa de entrada e a mesma.
      for (let i = 0; i <= MAX_ENVIOS; i += 1) {
        const { email } = await novaConta({ email: `${nome}+${i}@example.com` });
        const troca = { email: `novo-${randomUUID()}@example.com`, senhaAtual: SENHA };
        expect((await editarPerfil(pedido(troca))).status).toBe(200);
        await terminar();
        avisados.push(email);
      }
      expect(caixa.map((e) => e.para)).toEqual(avisados);
    });

    it("o dia da cota vira a meia-noite UTC", async () => {
      vi.stubEnv("EMAIL_LIMITE_DIARIO", "1");
      const [a, b, c] = [await novaConta(), await novaConta(), await novaConta()];
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        vi.setSystemTime("2030-01-01T23:50:00.000Z");
        await enviarRedefinicao(a.email);
        await enviarRedefinicao(b.email);
        expect(caixa.map((e) => e.para)).toEqual([a.email]);
        vi.setSystemTime("2030-01-02T00:00:01.000Z");
        await enviarRedefinicao(b.email);
        expect(caixa.map((e) => e.para)).toEqual([a.email, b.email]);
        vi.setSystemTime("2030-01-02T23:49:00.000Z");
        await enviarRedefinicao(c.email);
        expect(caixa).toHaveLength(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it("esqueci a senha por IP: 10 por hora, sempre com a mesma resposta", async () => {
      vi.stubEnv("LOGIN_IP_HEADER", "x-ip");
      const { email } = await novaConta();
      const pedir = async (para: string, ip: string) => {
        const resposta = await esqueci(pedido({ email: para }, { "x-ip": ip }));
        await terminar();
        return [resposta.status, await resposta.text()];
      };
      const respostas = [];
      for (let i = 0; i < 10; i += 1) respostas.push(await pedir("ninguem@example.com", "203.0.113.7"));
      respostas.push(await pedir(email, "203.0.113.7"));
      expect(caixa).toEqual([]);
      respostas.push(await pedir(email, "203.0.113.8"));
      expect(caixa).toHaveLength(1);
      expect(new Set(respostas.map((r) => JSON.stringify(r))).size).toBe(1);
      expect(respostas[0][0]).toBe(202);
    });

    it("reenvio recusado pelo provedor mantem o link anterior valendo", async () => {
      const { id, email } = await novaConta();
      expect((await reenviar()).status).toBe(202);
      const anterior = tokenDe(caixa[0]);
      vi.mocked(enviarEmail).mockResolvedValueOnce(false);
      expect((await reenviar()).status).toBe(503);
      expect((await confirmar(pedido({ token: anterior }))).status).toBe(200);
      expect((await reler(id)).email).toBe(email);
    });

    it("sem saldo, trocar o e-mail continua funcionando, sem envio", async () => {
      vi.stubEnv("EMAIL_LIMITE_DIARIO", "0");
      const { id } = await novaConta();
      const email = `novo-${randomUUID()}@example.com`;
      expect((await editarPerfil(pedido({ email, senhaAtual: SENHA }))).status).toBe(200);
      await terminar();
      expect(caixa).toEqual([]);
      expect((await reler(id)).email).toBe(email);
      expect(await codigo(await reenviar())).toBe("EMAIL_UNAVAILABLE");
    });
  });

  describe("esqueci minha senha", () => {
    it("SC-04: responde igual para e-mail existente, inexistente, invalido e acima do limite", async () => {
      const { email } = await novaConta();
      const alvos = [email, "ninguem@example.com", "nao-e-email", ...Array(4).fill(email)];
      const respostas = [];
      for (const alvo of alvos) {
        const resposta = await esqueci(pedido({ email: alvo }));
        respostas.push([resposta.status, await resposta.text()]);
      }
      expect(new Set(respostas.map((r) => JSON.stringify(r))).size).toBe(1);
      expect(respostas[0][0]).toBe(202);
      // Nada foi consultado nem enviado antes da resposta.
      expect(await prisma.tokenConta.count({ where: { usuario: { email } } })).toBe(0);

      await terminar();
      expect(caixa.map((e) => e.para)).toEqual(Array(MAX_ENVIOS).fill(email));
    });

    it("o link nao segue o cabecalho Host", async () => {
      const { email } = await novaConta();
      await esqueci(pedido({ email }, { host: "invasor.test", "x-forwarded-host": "invasor.test" }));
      await terminar();
      expect(JSON.stringify(caixa)).not.toContain("invasor");
    });

    it("dois usos simultaneos do mesmo token trocam a senha uma vez", async () => {
      const { id, email } = await novaConta();
      const token = (await emitir(id, email, "REDEFINIR_SENHA"))!;
      const senhas = Array.from({ length: 4 }, (_, i) => `senha-nova-${i}`);
      const status = await Promise.all(
        senhas.map(async (password) => (await redefinir(pedido({ token, password }))).status),
      );
      expect([...status].sort()).toEqual([200, 400, 400, 400]);

      const depois = await reler(id);
      expect(depois.versaoSessao).toBe(1);
      expect(depois.emailConfirmadoEm).toBeInstanceOf(Date);
      expect(compareSync(senhas[status.indexOf(200)], depois.senhaHash)).toBe(true);
    });

    it("redefinir libera a conta travada por tentativas de outra pessoa; pedir o link nao", async () => {
      const { email } = await novaConta();
      for (let i = 0; i <= MAX_FALHAS; i += 1) {
        await authorizeCredentials({ email, password: "errada" });
      }
      await esqueci(pedido({ email }));
      await terminar();
      expect(await authorizeCredentials({ email, password: SENHA })).toBeNull();

      const token = tokenDe(caixa[0]);
      expect((await redefinir(pedido({ token, password: "curta" }))).status).toBe(400);
      expect((await redefinir(pedido({ token, password: NOVA }))).status).toBe(200);
      expect(await authorizeCredentials({ email, password: SENHA })).toBeNull();
      expect(await authorizeCredentials({ email, password: NOVA })).toMatchObject({
        versaoSessao: 1,
      });
    });
  });

  it("senha nova de administrador tem 12 caracteres, pelo link ou logado", async () => {
    const { id, email } = await novaConta();
    await prisma.usuario.update({ where: { id }, data: { tipoPerfil: "ADMIN" } });
    const token = (await emitir(id, email, "REDEFINIR_SENHA"))!;
    const pelaConta = await trocar(pedido({ senhaAtual: SENHA, novaSenha: "onze-carac1" }));
    expect((await pelaConta.json()).error.fieldErrors.novaSenha[0]).toContain("12 caracteres");
    const peloLink = await redefinir(pedido({ token, password: "onze-carac1" }));
    expect(peloLink.status).toBe(400);
    expect((await peloLink.json()).error).toMatchObject({
      code: "VALIDATION_ERROR",
      fieldErrors: { password: [expect.stringContaining("12 caracteres")] },
    });
    expect((await reler(id)).versaoSessao).toBe(0);
    // A recusa nao gasta o link.
    expect((await redefinir(pedido({ token, password: "doze-caracte" }))).status).toBe(200);
  });

  describe("trocar a senha", () => {
    it("exige a atual, encerra as sessoes e invalida link de redefinicao", async () => {
      const { id, email } = await novaConta();
      const link = (await emitir(id, email, "REDEFINIR_SENHA"))!;
      const errada = await trocar(pedido({ senhaAtual: "outra", novaSenha: NOVA }));
      expect([errada.status, await codigo(errada)]).toEqual([400, "WRONG_PASSWORD"]);
      expect((await reler(id)).versaoSessao).toBe(0);

      expect((await trocar(pedido({ senhaAtual: SENHA, novaSenha: NOVA }))).status).toBe(200);
      const depois = await reler(id);
      expect(depois.versaoSessao).toBe(1);
      expect(compareSync(NOVA, depois.senhaHash)).toBe(true);
      expect((await redefinir(pedido({ token: link, password: "mais-uma-1" }))).status).toBe(400);
    });

    it("soma no mesmo limite do login", async () => {
      const { email } = await novaConta();
      for (let i = 0; i < MAX_FALHAS / 2; i += 1) {
        await authorizeCredentials({ email, password: "errada" });
        await trocar(pedido({ senhaAtual: "errada", novaSenha: NOVA }));
      }
      const travada = await trocar(pedido({ senhaAtual: SENHA, novaSenha: NOVA }));
      expect([travada.status, await codigo(travada)]).toEqual([429, "TOO_MANY_REQUESTS"]);
    });
  });

  describe("trocar o e-mail no perfil", () => {
    it("exige a senha atual, zera a confirmacao e avisa os dois enderecos", async () => {
      const { id, email } = await novaConta({ emailConfirmadoEm: new Date() });
      const antigos = [
        (await emitir(id, email, "CONFIRMAR_EMAIL"))!,
        (await emitir(id, email, "REDEFINIR_SENHA"))!,
      ];
      const novo = `novo-${randomUUID()}@example.com`;
      for (const senhaAtual of [undefined, "", "errada"]) {
        const recusado = await editarPerfil(pedido({ email: novo, senhaAtual }));
        expect([recusado.status, await codigo(recusado)]).toEqual([400, "WRONG_PASSWORD"]);
      }
      expect(await reler(id)).toMatchObject({ email, emailConfirmadoEm: expect.any(Date) });
      expect(await terminar()).toBe(0);

      const aceito = await editarPerfil(pedido({ email: novo, senhaAtual: SENHA }));
      expect(aceito.status).toBe(200);
      expect(JSON.stringify(await aceito.json())).not.toMatch(/senha/i);
      expect(await reler(id)).toMatchObject({ email: novo, emailConfirmadoEm: null });

      await terminar();
      expect(caixa.map((e) => e.para)).toEqual([email, novo]);
      expect(JSON.stringify(caixa[0])).not.toContain(novo);
      expect(await codigo(await confirmar(pedido({ token: antigos[0] })))).toBe("TOKEN_INVALID");
      expect((await redefinir(pedido({ token: antigos[1], password: NOVA }))).status).toBe(400);
      expect((await confirmar(pedido({ token: tokenDe(caixa[1]) }))).status).toBe(200);
      // Link pedido para o endereco antigo, criado depois da troca, nao existe.
      expect(await emitir(id, email, "CONFIRMAR_EMAIL")).toBeNull();
    });

    const pessoa = {
      nomeCompleto: "Pessoa de Teste",
      telefone: "24999999999",
      endereco: "Rua A",
      cidade: "Volta Redonda",
      estado: "RJ",
    };
    it.each([
      ["ADOTANTE", { adotante: { create: { ...pessoa, cpf: "11144477735" } } }],
      [
        "ORGANIZACAO",
        {
          organizacao: {
            create: {
              razaoSocial: "Patinhas",
              razaoSocialNormalizada: "patinhas",
              cnpj: "11222333000181",
              telefone: "24999999999",
              endereco: "Rua A",
              cidade: "Volta Redonda",
              estado: "RJ",
              responsavelNome: "Ana",
            },
          },
        },
      ],
      ["ACOLHEDOR", {}],
    ] as const)("%s: mesma regra", async (tipoPerfil, perfil) => {
      const { id, email } = await novaConta({
        emailConfirmadoEm: new Date(),
        ...(tipoPerfil === "ACOLHEDOR" ? {} : { acolhedor: undefined, ...perfil }),
        tipoPerfil,
      });
      const novo = `novo-${randomUUID()}@example.com`;
      const recusado = await editarPerfil(pedido({ email: novo, senhaAtual: "errada" }));
      expect(await codigo(recusado)).toBe("WRONG_PASSWORD");
      expect((await reler(id)).email).toBe(email);

      const { email: outra } = await prisma.usuario.create({
        data: { email: `outra-${randomUUID()}@example.com`, senhaHash: "x", tipoPerfil: "ADMIN" },
      });
      const emUso = await editarPerfil(pedido({ email: outra, senhaAtual: SENHA }));
      expect([emUso.status, await codigo(emUso)]).toEqual([409, "EMAIL_ALREADY_EXISTS"]);
      expect(await reler(id)).toMatchObject({ email, emailConfirmadoEm: expect.any(Date) });

      const aceito = await editarPerfil(
        pedido({ email: novo, senhaAtual: SENHA, telefone: "24977777777" }),
      );
      expect((await aceito.json()).profile).toMatchObject({ email: novo, telefone: "24977777777" });
      expect(await reler(id)).toMatchObject({ email: novo, emailConfirmadoEm: null });
    });

    it("senha errada demais trava a troca, no mesmo limite do login", async () => {
      const { id, email } = await novaConta();
      const troca = { email: `novo-${randomUUID()}@example.com` };
      for (let i = 0; i < MAX_FALHAS; i += 1) {
        expect(await codigo(await editarPerfil(pedido({ ...troca, senhaAtual: "errada" })))).toBe(
          "WRONG_PASSWORD",
        );
      }
      const travada = await editarPerfil(pedido({ ...troca, senhaAtual: SENHA }));
      expect([travada.status, await codigo(travada)]).toEqual([429, "TOO_MANY_REQUESTS"]);
      expect((await reler(id)).email).toBe(email);
    });

    it("senha redefinida durante a consulta do CEP vence a troca", async () => {
      await prisma.municipio.create({
        data: {
          codigoIbge: "3306305",
          nome: "Volta Redonda",
          nomeNormalizado: "volta redonda",
          uf: "RJ",
          latitude: -22.52,
          longitude: -44.1,
        },
      });
      const { id, email } = await novaConta();
      const token = (await emitir(id, email, "REDEFINIR_SENHA"))!;
      let soltar!: () => void;
      const presa = new Promise<void>((resolve) => (soltar = resolve));
      const cep = vi.fn(async () => {
        await presa;
        throw new Error("sem rede");
      });
      vi.stubGlobal("fetch", cep);
      const troca = editarPerfil(
        pedido({
          email: `novo-${randomUUID()}@example.com`,
          senhaAtual: SENHA,
          cep: "27255000",
          municipioId: "3306305",
        }),
      );
      await vi.waitFor(() => expect(cep).toHaveBeenCalled(), { timeout: 20_000 });
      expect((await redefinir(pedido({ token, password: NOVA }))).status).toBe(200);
      soltar();

      expect(await codigo(await troca)).toBe("WRONG_PASSWORD");
      expect((await reler(id)).email).toBe(email);
      expect(await terminar()).toBe(0);
    });

    it("senha trocada entre a conferencia e a gravacao tambem vence", async () => {
      const { id, email } = await novaConta();
      let troca!: Promise<Response>;
      await prisma.$transaction(
        async (tx) => {
          await tx.usuario.update({ where: { id }, data: { senhaHash: hashSync(NOVA, 4) } });
          // Le a senha antiga, que ainda vale para quem esta de fora, e para na gravacao.
          troca = editarPerfil(
            pedido({
              email: `novo-${randomUUID()}@example.com`,
              senhaAtual: SENHA,
              telefone: "24966666666",
            }),
          );
          await esperar(1500);
        },
        { timeout: 30_000 },
      );
      expect(await codigo(await troca)).toBe("WRONG_PASSWORD");
      expect((await reler(id)).email).toBe(email);
      const { telefone } = await prisma.acolhedorIndependente.findUniqueOrThrow({
        where: { usuarioId: id },
      });
      expect(telefone).toBe("24999999999");
    });

    it("mesmo e-mail nao pede senha nem mexe na confirmacao", async () => {
      const { id, email } = await novaConta({ emailConfirmadoEm: new Date() });
      const resposta = await editarPerfil(pedido({ email, telefone: "24988888888" }));
      expect(resposta.status).toBe(200);
      expect((await reler(id)).emailConfirmadoEm).toBeInstanceOf(Date);
      expect(await terminar()).toBe(0);
    });
  });
});
