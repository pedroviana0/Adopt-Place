import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/legal/aceites/route";
import { GET } from "@/app/api/legal/versoes/route";
import { getServerSession } from "@/lib/auth";
import { aceitesAtuais, VERSOES_LEGAIS } from "@/lib/legal";
import { prisma } from "@/lib/prisma";

const corpo = {
  aceitaTermos: true,
  cientePrivacidade: true,
  maiorDeIdade: true,
  versaoTermos: VERSOES_LEGAIS.termos,
  versaoPrivacidade: VERSOES_LEGAIS.privacidade,
};
const aceitar = (mudancas: Record<string, unknown> = {}) =>
  POST(
    new Request("http://localhost/api/legal/aceites", {
      method: "POST",
      body: JSON.stringify({ ...corpo, ...mudancas }),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1" } } as never);
  vi.mocked(prisma.usuario.findUnique).mockResolvedValue({ id: "user-1", ativo: true } as never);
});

it("GET /api/legal/versoes devolve so as duas versoes, sem sessao", async () => {
  expect(await GET().json()).toEqual({
    termos: VERSOES_LEGAIS.termos,
    privacidade: VERSOES_LEGAIS.privacidade,
  });
  expect(getServerSession).not.toHaveBeenCalled();
});

describe("POST /api/legal/aceites", () => {
  it("grava os tres aceites na conta da sessao, sem duplicar", async () => {
    expect((await aceitar()).status).toBe(200);
    expect(prisma.aceiteLegal.createMany).toHaveBeenCalledWith({
      data: aceitesAtuais().map((aceite) => ({ ...aceite, usuarioId: "user-1" })),
      skipDuplicates: true,
    });
  });

  it("recusa sem sessao, conta desativada, marcacao faltando, versao antiga e conta alheia", async () => {
    const casos: [number, string, Record<string, unknown>][] = [
      [400, "VALIDATION_ERROR", { maiorDeIdade: false }],
      [400, "VALIDATION_ERROR", { usuarioId: "user-2" }],
      [409, "TERMS_OUTDATED", { versaoTermos: "antiga" }],
      [409, "TERMS_OUTDATED", { versaoPrivacidade: "antiga" }],
    ];
    for (const [status, code, mudancas] of casos) {
      const resposta = await aceitar(mudancas);
      expect([resposta.status, (await resposta.json()).error.code]).toEqual([status, code]);
    }
    vi.mocked(prisma.usuario.findUnique).mockResolvedValue({ ativo: false } as never);
    expect((await aceitar()).status).toBe(403);
    vi.mocked(getServerSession).mockResolvedValue(null);
    expect((await aceitar()).status).toBe(401);
    expect(prisma.aceiteLegal.createMany).not.toHaveBeenCalled();
  });
});
