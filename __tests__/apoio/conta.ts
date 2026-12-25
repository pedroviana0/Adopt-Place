import { TipoPerfil } from "@prisma/client";
import { vi } from "vitest";

import { aceitesAtuais } from "@/lib/legal";
import { prisma } from "@/lib/prisma";

/** Conta com e-mail confirmado e aceite em dia, como `travaDaConta` a le. */
export function mockContaEmDia(mudancas: Record<string, unknown> = {}): void {
  vi.mocked(prisma.usuario.findUniqueOrThrow).mockResolvedValue({
    tipoPerfil: TipoPerfil.ADOTANTE,
    emailConfirmadoEm: new Date("2026-12-24T12:00:00.000Z"),
    aceites: aceitesAtuais(),
    ...mudancas,
  } as never);
}
