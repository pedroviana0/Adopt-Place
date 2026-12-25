import { describe, expect, it } from "vitest";

import { ehLocal } from "@/__tests__/integration/apoio/banco";
import { descreverBanco, descreverBancoComSchema } from "@/prisma/endereco-do-banco";

const REGRAS = [
  ["descreverBanco", descreverBanco],
  ["descreverBancoComSchema", descreverBancoComSchema],
] as const;

function tentar(regra: (url: string | undefined) => string, url: string | undefined): string {
  try {
    return `ACEITOU ${regra(url)}`;
  } catch (erro) {
    return (erro as Error).message;
  }
}

describe.each(REGRAS)("%s", (_nome, regra) => {
  it.each([
    ["postgresql://u:segredo@db.example.com/app?sslmode=require", "db.example.com/app"],
    ["postgres://u@127.0.0.1:5432/app", "127.0.0.1:5432/app"],
    ["postgresql://u:a%40b%2Fc@host/base", "host/base"],
    [
      "postgresql://u:x@host/base?sslmode=require&channel_binding=require&connect_timeout=15&pgbouncer=true",
      "host/base",
    ],
  ])("mostra servidor e banco, sem credencial (caso %#)", (url, esperado) => {
    expect(regra(url)).toBe(esperado);
  });

  it.each([
    undefined,
    "",
    "segredo",
    "usuario:segredo@host/base",
    "mysql://usuario:segredo@host/base",
    // Senha com caractere especial sem escape.
    "postgresql://usuario:12/segredo@host/base",
    "postgresql://usuario:12#segredo@host/base",
    "postgresql://usuario:12?segredo@host/base",
    "postgresql://usuario:segredo/x@host/base",
    "postgresql://usuario:a@segredo/b@host/base",
    "postgresql://usuario:a@segredo/b?c@host/base",
    "postgresql://usuario:a@segredo/b#c@host/base",
    "postgresql://usuario:a@segredo@host/base",
    // Falta usuario ou banco.
    "postgresql://host/base",
    "postgresql://usuario:segredo@host",
    "postgresql://usuario:segredo@host/",
    // Parametro que muda o destino, ou desconhecido.
    "postgresql://usuario:x@host/base?host=segredo",
    "postgresql://usuario:x@host/base?HOST=segredo",
    "postgresql://usuario:x@host/base?ho%73t=segredo",
    "postgresql://usuario:segredo@host/base?port=6000",
    "postgresql://usuario:x@host/base?sslmode=require&port=1&schema=segredo",
    "postgresql://usuario:x@host/base?segredo",
    "postgresql://usuario:segredo@host/base#x",
    // Schema vazio, ou parametro repetido.
    "postgresql://usuario:segredo@host/base?schema=",
    "postgresql://usuario:segredo@host/base?schema=outro&schema=public",
    "postgresql://usuario:segredo@host/base?sslmode=require&sslmode=disable",
  ])("recusa sem repetir nada do valor (caso %#)", (url) => {
    const mensagem = tentar(regra, url);
    expect(mensagem).toMatch(/^Endereco do banco ausente ou invalido/);
    expect(mensagem).not.toContain("segredo");
  });
});

describe("parâmetros que só os scripts do Prisma aceitam", () => {
  it.each([
    ["schema=segredo", "host/base?schema=segredo"],
    ["pool_timeout=60", "host/base"],
    ["connection_limit=1", "host/base"],
  ])("%s", (parametro, esperado) => {
    const url = `postgresql://usuario:x@host/base?${parametro}`;
    expect(descreverBancoComSchema(url)).toBe(esperado);
    const mensagem = tentar(descreverBanco, url);
    expect(mensagem).toMatch(/^Endereco do banco ausente ou invalido/);
    expect(mensagem).not.toContain("segredo");
  });
});

describe("trava de banco local dos testes", () => {
  it("aceita so esta maquina, sem desvio por parametro", () => {
    expect(ehLocal("postgresql://u@127.0.0.1:5432/app")).toBe(true);
    expect(ehLocal("postgresql://u@db.example.com/app")).toBe(false);
    expect(ehLocal("postgresql://u@127.0.0.1:5432/app?host=db.example.com")).toBe(false);
  });
});
