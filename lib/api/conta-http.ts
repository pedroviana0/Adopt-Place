import type { Prisma } from "@prisma/client";
import type { NextResponse } from "next/server";
import type { z } from "zod";

import { apiError } from "@/lib/api/adopter-context";
import { getServerSession, INACTIVE_ACCOUNT_MESSAGE } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const contaSelect = {
  id: true,
  email: true,
  senhaHash: true,
  tipoPerfil: true,
  ativo: true,
  emailConfirmadoEm: true,
} satisfies Prisma.UsuarioSelect;

type Conta = Prisma.UsuarioGetPayload<{ select: typeof contaSelect }>;

/** Conta logada, de qualquer perfil, com os dados atuais do banco. */
export async function exigirConta(): Promise<{ usuario: Conta } | { response: NextResponse }> {
  const session = await getServerSession();
  const usuario = session?.user?.id
    ? await prisma.usuario.findUnique({ where: { id: session.user.id }, select: contaSelect })
    : null;

  if (!usuario) {
    return { response: apiError(401, "UNAUTHENTICATED", "Autenticacao necessaria.") };
  }
  if (!usuario.ativo) {
    return { response: apiError(403, "INACTIVE_ACCOUNT", INACTIVE_ACCOUNT_MESSAGE) };
  }
  return { usuario };
}

export async function lerCorpo<S extends z.ZodTypeAny>(
  request: Request,
  schema: S,
): Promise<{ data: z.output<S> } | { response: NextResponse }> {
  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return { response: apiError(400, "VALIDATION_ERROR", "JSON inválido.") };
  }
  const parsed = schema.safeParse(corpo);
  return parsed.success
    ? { data: parsed.data }
    : {
        response: apiError(
          400,
          "VALIDATION_ERROR",
          "Revise os campos informados.",
          parsed.error.flatten().fieldErrors,
        ),
      };
}

export const tokenInvalido = () =>
  apiError(400, "TOKEN_INVALID", "Este link não vale mais. Peça um novo.");

export const muitasTentativas = () =>
  apiError(429, "TOO_MANY_REQUESTS", "Muitas tentativas. Aguarde um pouco e tente de novo.");

/** `campo` e o nome com que a rota recebe a senha nova. */
export const senhaFraca = (campo: "password" | "novaSenha") => {
  const mensagem = "A senha de administrador deve ter pelo menos 12 caracteres.";
  return apiError(400, "VALIDATION_ERROR", mensagem, { [campo]: [mensagem] });
};

export const senhaErrada = () =>
  apiError(400, "WRONG_PASSWORD", "Senha atual incorreta.", { senhaAtual: ["Senha atual incorreta."] });
