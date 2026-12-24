import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { notificar } from "@/lib/notificacoes";
import { prisma } from "@/lib/prisma";

const entrada = {
  usuarioId: "user-1",
  tipo: "SOLICITACAO_RECEBIDA" as const,
  titulo: "Nova solicitação de adoção",
  mensagem: "Maria da Silva quer adotar Thor.",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

it("falha ao notificar nao derruba a operacao nem leva dado pessoal ao log", async () => {
  vi.mocked(prisma.notificacao.createMany).mockRejectedValue(
    new Prisma.PrismaClientKnownRequestError(`Invalid createMany: ${JSON.stringify(entrada)}`, {
      code: "P2003",
      clientVersion: "5",
    }),
  );

  await expect(notificar(entrada)).resolves.toBeUndefined();

  const [argumentos] = vi.mocked(console.error).mock.calls;
  expect(argumentos).toEqual([
    "Falha ao registrar notificacao",
    "PrismaClientKnownRequestError P2003",
  ]);
});
