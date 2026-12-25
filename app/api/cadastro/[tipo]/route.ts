import { NextResponse } from "next/server";
import { z } from "zod";

import {
  createAdopterAccount,
  createFosterAccount,
  createOrganizationAccount,
  RegistrationConflictError,
} from "@/lib/actions/auth-register";
import { muitasTentativas } from "@/lib/api/conta-http";
import { LegalDesatualizadoError } from "@/lib/legal";
import { LocationError } from "@/lib/localizacao";
import { cabeNoIp, ipDoVisitante } from "@/lib/login-rate-limit";
import { adopterRegistrationSchema } from "@/lib/schemas/adotante";
import {
  fosterRegistrationSchema,
  organizationRegistrationSchema,
} from "@/lib/schemas/perfil";

const registrationTypeSchema = z.enum(["adotante", "organizacao", "acolhedor"]);

function errorResponse(
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string[]>,
) {
  return NextResponse.json(
    { error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) } },
    { status },
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ tipo: string }> },
) {
  const parsedType = registrationTypeSchema.safeParse((await params).tipo);
  if (!parsedType.success) {
    return errorResponse(
      404,
      "REGISTRATION_TYPE_NOT_FOUND",
      "Tipo de cadastro não encontrado.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "VALIDATION_ERROR", "JSON inválido.");
  }

  const schema =
    parsedType.data === "adotante"
      ? adopterRegistrationSchema
      : parsedType.data === "organizacao"
        ? organizationRegistrationSchema
        : fosterRegistrationSchema;
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Revise os campos informados.",
      parsed.error.flatten().fieldErrors,
    );
  }

  if (!(await cabeNoIp("cadastro", ipDoVisitante(request.headers)))) return muitasTentativas();

  try {
    const user =
      parsedType.data === "adotante"
        ? await createAdopterAccount(
            parsed.data as z.infer<typeof adopterRegistrationSchema>,
          )
        : parsedType.data === "organizacao"
          ? await createOrganizationAccount(
              parsed.data as z.infer<typeof organizationRegistrationSchema>,
            )
          : await createFosterAccount(
              parsed.data as z.infer<typeof fosterRegistrationSchema>,
            );

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (error instanceof RegistrationConflictError) {
      const messages = {
        EMAIL_ALREADY_EXISTS: "E-mail já cadastrado.",
        CPF_ALREADY_EXISTS: "CPF já cadastrado.",
        CNPJ_ALREADY_EXISTS: "CNPJ já cadastrado.",
      } as const;
      return errorResponse(409, error.code, messages[error.code], { [error.field]: [messages[error.code]] });
    }
    if (error instanceof LegalDesatualizadoError) {
      return errorResponse(409, error.code, error.message);
    }
    if (error instanceof LocationError) {
      // CEP inexistente e erro de preenchimento e aponta para o campo;
      // provedor fora do ar e problema nosso e pede a escolha do municipio.
      return error.code === "CEP_SERVICE_UNAVAILABLE"
        ? errorResponse(503, error.code, error.message)
        : errorResponse(400, error.code, error.message, { cep: [error.message] });
    }
    throw error;
  }
}
