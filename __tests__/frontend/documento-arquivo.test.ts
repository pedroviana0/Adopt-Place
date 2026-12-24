import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { healthDocumentMimeSchema } from "@/lib/schemas/documento-saude";
import {
  HEALTH_DOCUMENT_MIME_TYPES,
  validateDocumentFile,
  withDocumentType,
} from "../../frontend/src/lib/data/documentos";

const arquivo = (nome: string, type: string) => new File(["x"], nome, { type });

// O schema não exporta a lista, então ela é lida do código do servidor.
function tiposDoServidor(): string[] {
  const codigo = readFileSync("lib/schemas/documento-saude.ts", "utf8");
  const [, lista = ""] = /HEALTH_DOCUMENT_MIME_TYPES = new Set\(\[([^\]]*)\]/.exec(codigo) ?? [];
  return [...lista.matchAll(/"([^"]+)"/g)].map(([, tipo]) => tipo);
}

describe("arquivo de documento de saúde", () => {
  it("tem na tela a mesma lista do servidor", () => {
    const servidor = tiposDoServidor();
    expect(servidor.length).toBeGreaterThan(0);
    expect([...HEALTH_DOCUMENT_MIME_TYPES].sort()).toEqual(servidor.sort());
  });

  it("aceita cada tipo da lista", () => {
    for (const type of HEALTH_DOCUMENT_MIME_TYPES) {
      const nome = `exame.${type.split("/")[1]}`;
      expect(() => validateDocumentFile(arquivo(nome, type))).not.toThrow();
    }
  });

  it.each([
    ["exame.heic", "image/heic"],
    ["EXAME.HEIF", "image/heif"],
    ["exame.pdf", "application/pdf"],
  ])("completa pela extensão o tipo que o navegador não informou: %s", async (nome, tipo) => {
    const original = arquivo(nome, "");
    expect(() => validateDocumentFile(original)).not.toThrow();
    const enviado = withDocumentType(original);
    expect(enviado.type).toBe(tipo);
    expect(enviado.name).toBe(nome);
    expect(await enviado.text()).toBe("x");
    expect(healthDocumentMimeSchema.safeParse(enviado.type).success).toBe(true);
  });

  it("não troca o tipo informado", () => {
    const svg = arquivo("exame.png", "image/svg+xml");
    expect(withDocumentType(svg)).toBe(svg);
  });

  it.each([
    ["exame.svg", "image/svg+xml"],
    ["exame.png", "image/svg+xml"],
    ["exame.jpg", "image/tiff"],
    ["exame.svg", ""],
    ["exame", ""],
    ["exame.exe", "application/pdf"],
    ["exame.png", "application/pdf"],
    ["exame.pdf", "image/png"],
  ])("recusa %s do tipo '%s' e diz o que é aceito", (nome, type) => {
    expect(() => validateDocumentFile(arquivo(nome, type))).toThrow(/Formato não aceito.*PDF.*JPG/);
  });
});
