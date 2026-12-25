import { Prisma, TipoPerfil } from "@prisma/client";
import { NextResponse } from "next/server";
import type { z } from "zod";

import { muitasTentativas, senhaErrada } from "@/lib/api/conta-http";
import { getServerSession, INACTIVE_ACCOUNT_MESSAGE } from "@/lib/auth";
import { conferirSenha, gravarNovoEmail } from "@/lib/conta/conta";
import { enviarAvisoDeTroca, enviarConfirmacao } from "@/lib/conta/tokens";
import { depoisDaResposta } from "@/lib/depois-da-resposta";
import { aplicarLocalizacaoNoPatch, LocationError } from "@/lib/localizacao";
import { ipDoVisitante } from "@/lib/login-rate-limit";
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
    return errorResponse(404, "PROFILE_NOT_FOUND", "Perfil não encontrado.");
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
      response: errorResponse(400, "VALIDATION_ERROR", "JSON inválido."),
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

type Troca = { conferida: { id: string; email: string; senhaHash: string }; email: string };

/** E-mail novo exige a senha atual. A gravacao confere de novo o que foi lido aqui. */
async function autorizarTrocaDeEmail(
  usuario: { id: string; email: string },
  email: string | undefined,
  senhaAtual: string | undefined,
  request: Request,
): Promise<{ response: NextResponse } | { troca: Troca | null }> {
  if (!email || email === usuario.email) return { troca: null };
  if (!senhaAtual) return { response: senhaErrada() };

  const { senhaHash } = await prisma.usuario.findUniqueOrThrow({
    where: { id: usuario.id },
    select: { senhaHash: true },
  });
  const conferida = { id: usuario.id, email: usuario.email, senhaHash };
  const senha = await conferirSenha(conferida, senhaAtual, ipDoVisitante(request.headers));
  if (senha === "errada") return { response: senhaErrada() };
  if (senha === "bloqueada") return { response: muitasTentativas() };
  return { troca: { conferida, email } };
}

class SenhaMudouError extends Error {}
class CnpjJaInformadoError extends Error {}

const PERFIS = {
  [TipoPerfil.ADOTANTE]: { schema: adopterProfileUpdateSchema, relacao: "adotante" },
  [TipoPerfil.ORGANIZACAO]: { schema: organizationProfileUpdateSchema, relacao: "organizacao" },
  [TipoPerfil.ACOLHEDOR]: { schema: fosterProfileUpdateSchema, relacao: "acolhedor" },
} as const;

type PatchDePerfil = z.infer<typeof adopterProfileUpdateSchema> &
  z.infer<typeof organizationProfileUpdateSchema> &
  z.infer<typeof fosterProfileUpdateSchema>;

export async function PATCH(request: Request) {
  const current = await currentProfileUser();
  if ("response" in current) {
    return current.response;
  }

  const parsedBody = await parseBody(request);
  if ("response" in parsedBody) {
    return parsedBody.response;
  }

  const { user } = current;
  if (user.tipoPerfil === TipoPerfil.ADMIN) {
    return errorResponse(403, "ROLE_NOT_SUPPORTED", "Este perfil não pode ser editado.");
  }
  const { schema, relacao } = PERFIS[user.tipoPerfil];
  const parsed = schema.safeParse(parsedBody.body);
  if (!parsed.success) return validationResponse(parsed.error);
  // Cada schema e estrito: so chegam aqui os campos do proprio perfil.
  const { email, senhaAtual, ...dados } = parsed.data as PatchDePerfil;

  if (user.tipoPerfil === TipoPerfil.ORGANIZACAO) {
    const recusa = recusaDaOrganizacao(user.organizacao, dados);
    if (recusa) return recusa;
  }

  try {
    // Antes da senha: a consulta do CEP pode demorar, e nesse meio-tempo a senha
    // conferida poderia deixar de ser a da conta.
    const { cnpj, ...patch } = await aplicarLocalizacaoNoPatch({
      ...dados,
      ...(dados.razaoSocial !== undefined
        ? { razaoSocialNormalizada: normalizarNomeMunicipio(dados.razaoSocial) }
        : {}),
    });
    const autorizacao = await autorizarTrocaDeEmail(user, email, senhaAtual, request);
    if ("response" in autorizacao) return autorizacao.response;
    const { troca } = autorizacao;

    const salvar = (db: Prisma.TransactionClient) =>
      db.usuario.update({
        where: { id: user.id },
        data: { [relacao]: { update: patch } },
        select: profileSelect,
      });
    const updated =
      troca || cnpj
        ? await prisma.$transaction(async (tx) => {
            // Cada condicao e a sua gravacao sao um UPDATE so: de dois pedidos ao
            // mesmo tempo, apenas o primeiro passa.
            if (troca && !(await gravarNovoEmail(tx, troca.conferida, troca.email))) {
              throw new SenhaMudouError();
            }
            if (cnpj) {
              const { count } = await tx.organizacao.updateMany({
                where: { usuarioId: user.id, cnpj: null },
                data: { cnpj },
              });
              if (count === 0) throw new CnpjJaInformadoError();
            }
            return salvar(tx);
          })
        : await salvar(prisma);

    if (troca) {
      depoisDaResposta(async () => {
        await enviarAvisoDeTroca(user.id, user.email);
        await enviarConfirmacao(user.id, troca.email);
      });
    }

    const profile = profileDTO(updated);
    if (!profile) {
      return errorResponse(404, "PROFILE_NOT_FOUND", "Perfil não encontrado.");
    }

    return NextResponse.json({ profile });
  } catch (error) {
    if (error instanceof LocationError) {
      return error.code === "CEP_SERVICE_UNAVAILABLE"
        ? errorResponse(503, error.code, error.message)
        : errorResponse(400, error.code, error.message);
    }
    if (error instanceof SenhaMudouError) return senhaErrada();
    if (error instanceof CnpjJaInformadoError) return cnpjJaInformado();
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      if (String(error.meta?.target ?? "").includes("cnpj")) {
        return errorResponse(409, "CNPJ_ALREADY_EXISTS", "CNPJ já cadastrado.", {
          cnpj: ["CNPJ já cadastrado."],
        });
      }
      return errorResponse(
        409,
        "EMAIL_ALREADY_EXISTS",
        "E-mail já cadastrado.",
        { email: ["Este e-mail já está cadastrado."] },
      );
    }
    throw error;
  }
}
