import {
  Prisma,
  StatusAnimal,
  StatusSolicitacao,
} from "@prisma/client";
import { NextResponse } from "next/server";

import {
  apiError,
  requireActiveAdopter,
} from "@/lib/api/adopter-context";
import { travaDaConta } from "@/lib/conta/travas";
import { notificar } from "@/lib/notificacoes";
import { prisma } from "@/lib/prisma";
import {
  adopterRequestSelect,
  getAdopterRequests,
  toAdopterRequestDTO,
} from "@/lib/queries/adopter-requests";
import { animalDeResponsavelAtivoWhere } from "@/lib/responsavel-ativo";
import { adoptionRequestSchema } from "@/lib/schemas/solicitacao";
import { travarAnimal } from "@/lib/trava-do-animal";

export async function GET() {
  const current = await requireActiveAdopter();
  if ("response" in current) {
    return current.response;
  }

  const requests = await getAdopterRequests(current.adotanteId);
  return NextResponse.json({ requests: requests.map(toAdopterRequestDTO) });
}

export async function POST(request: Request) {
  const current = await requireActiveAdopter();
  if ("response" in current) {
    return current.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "VALIDATION_ERROR", "JSON inválido.");
  }

  const parsed = adoptionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "VALIDATION_ERROR",
      "Revise os campos informados.",
      parsed.error.flatten().fieldErrors,
    );
  }

  const trava = await travaDaConta(current.userId);
  if (trava) return apiError(403, trava.code, trava.error);

  const adopter = await prisma.adotante.findUnique({
    where: { id: current.adotanteId },
    select: { triagemConcluida: true },
  });

  if (!adopter?.triagemConcluida) {
    return apiError(
      409,
      "SCREENING_REQUIRED",
      "Conclua a triagem antes de solicitar adoção.",
    );
  }

  const animal = await prisma.animal.findUnique({
    where: { id: parsed.data.animalId, ...animalDeResponsavelAtivoWhere },
    select: {
      status: true,
      nome: true,
      organizacao: { select: { usuarioId: true } },
      acolhedor: { select: { usuarioId: true } },
    },
  });

  const indisponivel = () =>
    apiError(409, "ANIMAL_UNAVAILABLE", "Animal indisponível para adoção.");
  if (animal?.status !== StatusAnimal.DISPONIVEL) return indisponivel();

  const activeRequest = await prisma.solicitacaoAdocao.findFirst({
    where: {
      adotanteId: current.adotanteId,
      animalId: parsed.data.animalId,
      status: {
        in: [StatusSolicitacao.EM_ANALISE, StatusSolicitacao.APROVADA],
      },
    },
    select: { id: true },
  });

  if (activeRequest) {
    return apiError(
      409,
      "ACTIVE_REQUEST_EXISTS",
      "Você já tem uma solicitação ativa para este animal.",
    );
  }

  try {
    // Com o animal travado: a aprovacao de outro pedido ou ja o tirou da vitrine,
    // ou espera e recusa este junto.
    const created = await prisma.$transaction(async (tx) =>
      (await travarAnimal(tx, parsed.data.animalId, StatusAnimal.DISPONIVEL))
        ? tx.solicitacaoAdocao.create({
            data: {
              adotanteId: current.adotanteId,
              animalId: parsed.data.animalId,
              status: StatusSolicitacao.EM_ANALISE,
              orientacaoConfirmadaEm: new Date(),
            },
            select: adopterRequestSelect,
          })
        : null,
    );
    if (!created) return indisponivel();

    // Avisa o responsável pelo animal que há uma nova solicitação.
    const donoUsuarioId =
      animal.organizacao?.usuarioId ?? animal.acolhedor?.usuarioId;
    if (donoUsuarioId) {
      const adotante = await prisma.adotante.findUnique({
        where: { id: current.adotanteId },
        select: { nomeCompleto: true },
      });
      await notificar({
        usuarioId: donoUsuarioId,
        tipo: "SOLICITACAO_RECEBIDA",
        titulo: "Nova solicitação de adoção",
        mensagem: `${adotante?.nomeCompleto ?? "Um adotante"} quer adotar ${animal.nome}.`,
        href: `/dashboard/solicitacoes/${created.id}`,
      });
    }

    return NextResponse.json(
      { request: toAdopterRequestDTO(created) },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return apiError(
        409,
        "REQUEST_ALREADY_EXISTS",
        "Já existe uma solicitação para este animal.",
      );
    }
    throw error;
  }
}
