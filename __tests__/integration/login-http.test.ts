import { randomUUID } from "node:crypto";

import { temBancoLocal } from "./apoio/schema-proprio";

import { hashSync } from "bcryptjs";
import { NextRequest } from "next/server";
import { afterAll, describe, expect, it, vi } from "vitest";

import { GET, POST } from "@/app/api/auth/[...nextauth]/route";
import { MAX_FALHAS } from "@/lib/login-rate-limit";
import { prisma } from "@/lib/prisma";

// Nada simulado: o pedido passa pelo NextAuth, como o do navegador.
vi.unmock("@/lib/prisma");
vi.unmock("@/lib/auth");
vi.unmock("next-auth");
vi.setConfig({ testTimeout: 60_000 });

const SENHA = "senha-atual-1";
const BASE = "http://localhost:3000/api/auth";

/** Entra como a tela faz e devolve o endereco que o NextAuth manda ao navegador. */
async function entrar(email: string, password: string) {
  const csrf = await GET(new NextRequest(`${BASE}/csrf`));
  const { csrfToken } = await csrf.json();
  const resposta = await POST(
    new NextRequest(`${BASE}/callback/credentials`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Auth-Return-Redirect": "1",
        cookie: csrf.headers
          .getSetCookie()
          .map((c) => c.split(";")[0])
          .join("; "),
      },
      body: new URLSearchParams({ csrfToken, email, password, callbackUrl: "/" }),
    }),
  );
  const { searchParams } = new URL((await resposta.json()).url);
  return {
    error: searchParams.get("error"),
    code: searchParams.get("code"),
    sessao: resposta.headers.getSetCookie().some((c) => c.includes("session-token=")),
  };
}

describe.skipIf(!temBancoLocal)("login pelo NextAuth", () => {
  afterAll(() => prisma.$disconnect());

  it("conta desativada so e revelada a quem acerta a senha", async () => {
    vi.stubEnv("AUTH_TRUST_HOST", "true");
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const criar = (ativo: boolean) =>
      prisma.usuario.create({
        data: {
          email: `login-${randomUUID()}@example.com`,
          senhaHash: hashSync(SENHA, 4),
          tipoPerfil: "ADMIN",
          ativo,
        },
      });
    const [ativa, desativada] = [await criar(true), await criar(false)];
    const invalida = { error: "CredentialsSignin", code: "credentials", sessao: false };
    const revelada = { error: "CredentialsSignin", code: "ACCOUNT_DISABLED", sessao: false };

    expect(await entrar(ativa.email, SENHA)).toEqual({ error: null, code: null, sessao: true });
    expect(await entrar(ativa.email, "errada")).toEqual(invalida);
    expect(await entrar("ninguem@example.com", SENHA)).toEqual(invalida);
    expect(await entrar(desativada.email, "errada")).toEqual(invalida);
    expect(await entrar(desativada.email, SENHA)).toEqual(revelada);

    // O limite segue igual: a senha certa zera a contagem, e travada nao revela.
    for (let i = 0; i < MAX_FALHAS - 1; i += 1) await entrar(desativada.email, "errada");
    expect(await entrar(desativada.email, SENHA)).toEqual(revelada);
    for (let i = 0; i < MAX_FALHAS; i += 1) await entrar(desativada.email, "errada");
    expect(await entrar(desativada.email, SENHA)).toEqual(invalida);

    expect(JSON.stringify(log.mock.calls.flat().map(String))).not.toMatch(/@example|senha-atual/);
    log.mockRestore();
    vi.unstubAllEnvs();
  });
});
