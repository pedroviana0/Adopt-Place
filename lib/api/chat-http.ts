import { TipoPerfil } from "@prisma/client";
import { NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth";
import { isActiveSession, type AppSession } from "@/lib/permissions";

export function chatApiError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/** Devolve a sessao ja conferida: passe-a adiante para nao consultar a conta de novo. */
export async function requireActiveChatParticipant(): Promise<
  { userId: string; session: AppSession } | { response: NextResponse }
> {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return {
      response: chatApiError(401, "UNAUTHENTICATED", "Nao autenticado"),
    };
  }

  if (!isActiveSession(session)) {
    return {
      response: chatApiError(403, "INACTIVE_ACCOUNT", "Conta desativada"),
    };
  }
  if (
    session.user.tipoPerfil !== TipoPerfil.ADOTANTE &&
    session.user.tipoPerfil !== TipoPerfil.ORGANIZACAO &&
    session.user.tipoPerfil !== TipoPerfil.ACOLHEDOR
  ) {
    return { response: chatApiError(403, "FORBIDDEN", "Acesso negado") };
  }

  return { userId: session.user.id, session };
}

export function chatActionError(error: string) {
  if (error === "Conversa arquivada") {
    return chatApiError(409, "CONVERSATION_ARCHIVED", error);
  }
  if (error === "Acesso negado") {
    return chatApiError(404, "NOT_FOUND", "Conversa nao encontrada");
  }
  return chatApiError(400, "INVALID_REQUEST", error);
}
