import { describe, expect, it } from "vitest";

import { healthDocumentMimeSchema } from "@/lib/schemas/documento-saude";
import {
  HEALTH_DOCUMENT_MIME_TYPES,
  validateDocumentFile,
} from "../../frontend/src/lib/data/documentos";

const arquivo = (nome: string, type: string) => new File(["x"], nome, { type });

describe("arquivo de documento de saúde", () => {
  it("aceita na tela só o que o servidor aceita", () => {
    for (const type of HEALTH_DOCUMENT_MIME_TYPES) {
      expect(healthDocumentMimeSchema.safeParse(type).success).toBe(true);
      const nome = type === "application/pdf" ? "exame.pdf" : `exame.${type.split("/")[1]}`;
      expect(() => validateDocumentFile(arquivo(nome, type))).not.toThrow();
    }
  });

  it.each([
    ["exame.svg", "image/svg+xml"],
    ["exame.png", "image/svg+xml"],
    ["exame.jpg", "image/tiff"],
    ["exame.png", ""],
    ["exame.exe", "application/pdf"],
  ])("recusa %s do tipo '%s' e diz o que é aceito", (nome, type) => {
    expect(() => validateDocumentFile(arquivo(nome, type))).toThrow(/Formato não aceito.*PDF.*JPG/);
  });
});
