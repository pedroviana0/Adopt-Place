import { describe, expect, it } from "vitest";

import { ehLocal } from "@/__tests__/integration/apoio/banco";
import { descreverBanco } from "@/prisma/endereco-do-banco";

describe("descreverBanco", () => {
  it.each([
    ["postgresql://u:segredo@db.example.com/app?sslmode=require", "db.example.com/app"],
    ["postgres://u@127.0.0.1:5432/app", "127.0.0.1:5432/app"],
    ["postgresql://u@localhost/app?schema=teste", "localhost/app?schema=teste"],
  ])("mostra servidor e banco, sem credencial", (url, esperado) => {
    expect(descreverBanco(url)).toBe(esperado);
  });

  it.each([
    undefined,
    "",
    "segredo",
    "mysql://u:segredo@localhost/app",
    "postgresql://u:segredo@localhost/app?host=db.example.com",
    "postgresql://u:segredo@localhost/app?HOST=db.example.com",
    "postgresql://u:segredo@localhost/app?port=6000",
    "postgresql://u:segredo@localhost/app?ho%73t=db.example.com",
    "postgresql://u:segredo@localhost@db.example.com/app",
    "postgresql://u:segredo@localhost/",
    "postgresql://u:segredo@localhost/app?schema=outro&schema=public",
    "postgresql://u:segredo@localhost/app?schema=",
  ])("recusa endereco ambiguo sem repetir o valor (caso %#)", (url) => {
    expect(() => descreverBanco(url)).toThrow(/^DATABASE_URL ausente ou invalida/);
    expect(() => descreverBanco(url)).not.toThrow(/segredo/);
  });
});

describe("trava de banco local dos testes", () => {
  it("aceita so esta maquina, sem desvio por parametro", () => {
    expect(ehLocal("postgresql://u@127.0.0.1:5432/app")).toBe(true);
    expect(ehLocal("postgresql://u@db.example.com/app")).toBe(false);
    expect(ehLocal("postgresql://u@127.0.0.1:5432/app?host=db.example.com")).toBe(false);
  });
});
