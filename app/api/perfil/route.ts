import { Prisma, TipoPerfil } from "@prisma/client";
import { NextResponse } from "next/server";
import type { z } from "zod";

import { muitasTentativas, senhaErrada } from "@/lib/api/conta-http";
import { getServerSession, INACTIVE_ACCOUNT_MESSAGE } from "@/lib/auth";
import { conferirSenha } from "@/lib/conta/conta";
import { enviarConfirmacao } from "@/lib/conta/tokens";
import { depoisDaResposta } from "@/lib/depois-da-resposta";
import { enviarEmail } from "@/lib/email/enviar";
import { emailDeAvisoDeTroca } from "@/lib/email/modelos";
import { aplicarLocalizacaoNoPatch, LocationError } from "@/lib/localizacao";
import { ipDoVisitante, podeEnviar } from "@/lib/login-rate-limit";
import { normalizarNomeMunicipio } from "@/lib/municipios";
import { prisma } from "@/lib/prisma";
import {
  adopterProfileUpdateSchema,
  fosterProfileUpdateSchema,
  organizationProfileUpdateSchema,
} from "@/lib/schemas/perfil";

const profileSelect = {
  id: true,
  email: true,
  tipoPerfil: true,
  ativo: true,
  adotante: {
    select: {
      id: true,
      nomeCompleto: true,
      cpf: true,
      telefone: true,
      instagram: true,
      endereco: true,
      cidade: true,
      estado: true,
    },
  },
  organizacao: {
    select: {
      id: true,
      razaoSocial: true,
      descricao: true,
      fotoUrl: true,
      cnpj: true,
      responsavelCpf: true,
      instagram: true,
      telefone: true,
      endereco: true,
      cidade: true,
      estado: true,
      responsavelNome: true,
      capacidadeMaxima: true,
    },
  },
  acolhedor: {
    select: {
      id: true,
      nomeCompleto: true,
      descricao: true,
      fotoUrl: true,
      cpf: true,
      telefone: true,
      endereco: true,
      cidade: true,
      estado: true,
      capacidadeAtual: true,
    },
  },
} satisfies Prisma.UsuarioSelect;

type ProfileUser = Prisma.UsuarioGetPayload<{ select: typeof profileSelect }>;

function errorResponse(
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string[] | undefined>,
) {
  return NextResponse.json(
    { error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) } },
    { status },
  );
}

async function currentProfileUser(): Promise<
  { user: ProfileUser } | { response: NextResponse }
> {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return {
      response: errorResponse(
        401,
        "UNAUTHENTICATED",
        "Autenticacao necessaria.",
      ),
    };
  }

  const user = await prisma.usuario.findUnique({
    where: { id: session.user.id },
    select: profileSelect,
  });

  if (!user?.ativo) {
    return {
      response: errorResponse(
        403,
        "INACTIVE_ACCOUNT",
        INACTIVE_ACCOUNT_MESSAGE,
      ),
    };
  }

  return { user };
}

function profileDTO(user: ProfileUser) {
  if (user.tipoPerfil === TipoPerfil.ADOTANTE && user.adotante) {
    return {
      tipoPerfil: user.tipoPerfil,
      email: user.email,
      ...user.adotante,
    };
  }
  if (user.tipoPerfil === TipoPerfil.ORGANIZACAO && user.organizacao) {
    return {
      tipoPerfil: user.tipoPerfil,
      email: user.email,
      ...user.organizacao,
    };
  }
  if (user.tipoPerfil === TipoPerfil.ACOLHEDOR && user.acolhedor) {
    return {
      tipoPerfil: user.tipoPerfil,
      email: user.email,
      ...user.acolhedor,
    };
  }
  return null;
}

export async function GET() {
  const current = await currentProfileUser();
  if ("response" in current) {
    return current.response;
  }

  const profile = profileDTO(current.user);
  if (!profile) {
    return errorResponse(404, "PROFILE_NOT_FOUND", "Perfil nao encontrado.");
  }

  return NextResponse.json({ profile });
}

async function parseBody(request: Request): Promise<
  { body: unknown } | { response: NextResponse }
> {
  try {
    return { body: await request.json() };
  } catch {
    return {
      response: errorResponse(400, "VALIDATION_ERROR", "JSON invalido."),
    };
  }
}

function validationResponse(error: z.ZodError) {
  return errorResponse(
    400,
    "VALIDATION_ERROR",
    "Revise os campos informados.",
    error.flatten().fieldErrors,
  );
}

const cnpjJaInformado = () =>
  errorResponse(400, "VALIDATION_ERROR", "Revise os campos informados.", {
    cnpj: ["O CNPJ já foi informado e não pode ser trocado por aqui."],
  });

/** O CNPJ entra uma vez so, e sem ele o Instagram e obrigatorio. */
function recusaDaOrganizacao(
  atual: { cnpj: string | null } | null,
  patch: { cnpj?: string; instagram?: string | null },
): NextResponse | null {
  if (patch.cnpj && atual?.cnpj) return cnpjJaInformado();
  if (patch.instagram === null && !atual?.cnpj && !patch.cnpj) {
    return errorResponse(400, "VALIDATION_ERROR", "Revise os campos informados.", {
      instagram: ["Sem CNPJ, o Instagram da organização é obrigatório."],
    });
  }
  return null;
}

/**
 * E-mail novo exige a senha atual, volta a ficar sem confirmacao e invalida os
 * links ja enviados, tudo na mesma escrita do perfil.
 */
async function prepararTrocaDeEmail(
  usuario: { id: string; email: string },
  email: string | undefined,
  senhaAtual: string | undefined,
  request: Request,
): Promise<
  | { response: NextResponse }
  | { novoEmail: string | null; data: Prisma.UsuarioUpdateInput }
> {
  if (!email || email === usuario.email) return { novoEmail: null, data: {} };
  if (!senhaAtual) return { response: senhaErrada() };

  const { senhaHash } = await prisma.usuario.findUniqueOrThrow({
    where: { id: usuario.id },
    select: { senhaHash: true },
  });
  const senha = await conferirSenha(
    { email: usuario.email, senhaHash },
    senhaAtual,
    ipDoVisitante(request.headers),
  );
  if (senha === "errada") return { response: senhaErrada() };
  // Cada troca manda dois e-mails: vale o mesmo limite por hora do reenvio.
  if (senha === "bloqueada" || !(await podeEnviar("confirmacao", usuario.id))) {
    return { response: muitasTentativas() };
  }

  return {
    novoEmail: email,
    data: {
      email,
      emailConfirmadoEm: null,
      tokensConta: {
        updateMany: { where: { usadoEm: null }, data: { usadoEm: new Date() } },
      },
    },
  };
}

export async function PATCH(request: Request) {
  const current = await currentProfileUser();
  if ("response" in current) {
    return current.response;
  }

  const parsedBody = await parseBody(request);
  if ("response" in parsedBody) {
    return parsedBody.response;
  }

  let informouCnpj = false;
  try {
    let updated: ProfileUser;
    let novoEmail: string | null;

    if (current.user.tipoPerfil === TipoPerfil.ADOTANTE) {
      const parsed = adopterProfileUpdateSchema.safeParse(parsedBody.body);
      if (!parsed.success) return validationResponse(parsed.error);
      const { email, senhaAtual, ...profile } = parsed.data;
      const troca = await prepararTrocaDeEmail(current.user, email, senhaAtual, request);
      if ("response" in troca) return troca.response;
      novoEmail = troca.novoEmail;
      updated = await prisma.usuario.update({
        where: { id: current.user.id },
        data: {
          ...troca.data,
          adotante: { update: await aplicarLocalizacaoNoPatch(profile) },
        },
        select: profileSelect,
      });
    } else if (current.user.tipoPerfil === TipoPerfil.ORGANIZACAO) {
      const parsed = organizationProfileUpdateSchema.safeParse(parsedBody.body);
      if (!parsed.success) return validationResponse(parsed.error);
      const { email, senhaAtual, ...profile } = parsed.data;
      const recusa = recusaDaOrganizacao(current.user.organizacao, profile);
      if (recusa) return recusa;
      const troca = await prepararTrocaDeEmail(current.user, email, senhaAtual, request);
      if ("response" in troca) return troca.response;
      novoEmail = troca.novoEmail;
      const organizationPatch = {
        ...profile,
        ...(profile.razaoSocial !== undefined
          ? {
              razaoSocialNormalizada: normalizarNomeMunicipio(
                profile.razaoSocial,
              ),
            }
          : {}),
      };
      const { cnpj, ...patch } = await aplicarLocalizacaoNoPatch(organizationPatch);
      informouCnpj = cnpj !== undefined;
      const { id } = current.user;
      const salvar = (db: Prisma.TransactionClient) =>
        db.usuario.update({
          where: { id },
          data: { ...troca.data, organizacao: { update: patch } },
          select: profileSelect,
        });
      updated = informouCnpj
        ? await prisma.$transaction(async (tx) => {
            // Condicao e gravacao num UPDATE so: de dois pedidos ao mesmo
            // tempo, apenas o primeiro informa o CNPJ.
            await tx.organizacao.update({
              where: { usuarioId: id, AND: { cnpj: null } },
              data: { cnpj },
              select: { id: true },
            });
            return salvar(tx);
          })
        : await salvar(prisma);
    } else if (current.user.tipoPerfil === TipoPerfil.ACOLHEDOR) {
      const parsed = fosterProfileUpdateSchema.safeParse(parsedBody.body);
      if (!parsed.success) return validationResponse(parsed.error);
      const { email, senhaAtual, ...profile } = parsed.data;
      const troca = await prepararTrocaDeEmail(current.user, email, senhaAtual, request);
      if ("response" in troca) return troca.response;
      novoEmail = troca.novoEmail;
      updated = await prisma.usuario.update({
        where: { id: current.user.id },
        data: {
          ...troca.data,
          acolhedor: { update: await aplicarLocalizacaoNoPatch(profile) },
        },
        select: profileSelect,
      });
    } else {
      return errorResponse(
        403,
        "ROLE_NOT_SUPPORTED",
        "Este perfil nao pode ser editado.",
      );
    }

    if (novoEmail) {
      const [id, antigo, novo] = [current.user.id, current.user.email, novoEmail];
      depoisDaResposta(async () => {
        await enviarEmail({ para: antigo, ...emailDeAvisoDeTroca() });
        await enviarConfirmacao(id, novo);
      });
    }

    const profile = profileDTO(updated);
    if (!profile) {
      return errorResponse(404, "PROFILE_NOT_FOUND", "Perfil nao encontrado.");
    }

    return NextResponse.json({ profile });
  } catch (error) {
    if (error instanceof LocationError) {
      return error.code === "CEP_SERVICE_UNAVAILABLE"
        ? errorResponse(503, error.code, error.message)
        : errorResponse(400, error.code, error.message);
    }
    if (
      informouCnpj &&
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return cnpjJaInformado();
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      if (String(error.meta?.target ?? "").includes("cnpj")) {
        return errorResponse(409, "CNPJ_ALREADY_EXISTS", "CNPJ ja cadastrado.", {
          cnpj: ["CNPJ ja cadastrado."],
        });
      }
      return errorResponse(
        409,
        "EMAIL_ALREADY_EXISTS",
        "E-mail ja cadastrado.",
        { email: ["Este e-mail já está cadastrado."] },
      );
    }
    throw error;
  }
}
