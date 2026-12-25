import { aceitePendente } from "@/lib/legal";
import { prisma } from "@/lib/prisma";

export type Trava = {
  code: "EMAIL_NOT_CONFIRMED" | "TERMS_PENDING";
  error: string;
};

/**
 * O que falta na conta para publicar animal ou pedir adocao (contrato A6), ou
 * null se nada falta. Usada pela rota e pela action, com a mesma resposta.
 */
export async function travaDaConta(usuarioId: string): Promise<Trava | null> {
  const usuario = await prisma.usuario.findUniqueOrThrow({
    where: { id: usuarioId },
    select: {
      tipoPerfil: true,
      emailConfirmadoEm: true,
      aceites: { select: { documento: true, versao: true } },
    },
  });
  if (!usuario.emailConfirmadoEm) {
    return { code: "EMAIL_NOT_CONFIRMED", error: "Confirme seu e-mail para continuar." };
  }
  if (aceitePendente(usuario.tipoPerfil, usuario.aceites)) {
    return { code: "TERMS_PENDING", error: "Aceite a versão atual dos termos para continuar." };
  }
  return null;
}
