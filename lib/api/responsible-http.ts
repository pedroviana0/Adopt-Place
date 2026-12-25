import { TipoPerfil } from "@prisma/client";
import { NextResponse } from "next/server";

import {
  getResponsibleContext,
  type ResponsibleContext,
} from "@/lib/api/responsible-context";

export function responsibleApiError(
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string[] | undefined>,
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(fieldErrors ? { fieldErrors } : {}),
      },
    },
    { status },
  );
}

export async function requireActiveResponsible(): Promise<
  { context: ResponsibleContext } | { response: NextResponse }
> {
  const result = await getResponsibleContext();
  if ("error" in result) {
    return {
      response: responsibleApiError(
        result.error.status,
        result.error.code,
        result.error.message,
      ),
    };
  }
  return result;
}

// Lar temporario e so de organizacao (spec 009, D6): acolhedor tambem e
// responsavel, mas recebe 403 aqui.
export async function requireActiveOrganization(): Promise<
  { context: ResponsibleContext } | { response: NextResponse }
> {
  const current = await requireActiveResponsible();
  if ("response" in current) return current;
  if (current.context.tipoPerfil !== TipoPerfil.ORGANIZACAO) {
    return {
      response: responsibleApiError(
        403,
        "FORBIDDEN",
        "Apenas organizações podem gerenciar lares temporários",
      ),
    };
  }
  return current;
}

export function actionErrorResponse(result: {
  error?: string;
  code?: string;
}): NextResponse {
  const code = result.code ?? "OPERATION_FAILED";
  const status =
    code === "UNAUTHENTICATED"
      ? 401
      : code === "FORBIDDEN" ||
          code === "INACTIVE_ACCOUNT" ||
          code === "EMAIL_NOT_CONFIRMED" ||
          code === "TERMS_PENDING"
        ? 403
        : code === "NOT_FOUND"
          ? 404
          : code === "HAS_DEPENDENCIES" ||
              code === "PRIMARY_REPLACEMENT_REQUIRED" ||
              code === "INVALID_TRANSITION" ||
              code === "ADOPTION_IN_PROGRESS" ||
              code === "PHOTOS_REQUIRED_TO_PUBLISH" ||
              code === "MIN_AGE_CONFIRMATION_REQUIRED" ||
              code === "PUBLISHED_MIN_PHOTOS"
            ? 409
            : 400;

  return responsibleApiError(
    status,
    code,
    result.error ?? "Operação não concluída",
  );
}

export async function readJson(
  request: Request,
): Promise<{ body: unknown } | { response: NextResponse }> {
  try {
    return { body: await request.json() } as const;
  } catch {
    return {
      response: responsibleApiError(
        400,
        "INVALID_JSON",
        "Corpo JSON inválido",
      ),
    } as const;
  }
}
