"use server";

import { StatusAnimal, StatusSolicitacao } from "@prisma/client";
import type { ZodError } from "zod";

import {
  getResponsibleContext,
  type ResponsibleContext,
} from "@/lib/api/responsible-context";
import { getServerSession } from "@/lib/auth";
import { travaDaConta } from "@/lib/conta/travas";
import { FOSTER_RESET_ON_ADOPTION } from "@/lib/lar-temporario";
import { notificar } from "@/lib/notificacoes";
import { prisma } from "@/lib/prisma";
import { animalDeResponsavelAtivoWhere } from "@/lib/responsavel-ativo";
import { adoptionRequestSchema, type AdoptionRequestInput } from "@/lib/schemas/solicitacao";
import {
  adoptionCompletionSchema,
  type AdoptionCompletionInput,
  requestDecisionSchema,
  type RequestDecisionInput,
} from "@/lib/schemas/solicitacao-decisao";

type ActionResult = { success?: boolean; error?: string; code?: string };

class InvalidTransitionError extends Error {}

function firstValidationError(error: ZodError): string {
  return error.issues[0]?.message ?? "Dados invalidos.";
}

function ownershipFilter(context: ResponsibleContext) {
  return context.tipoPerfil === "ORGANIZACAO"
    ? { organizacaoId: context.responsavelId }
    : { acolhedorId: context.responsavelId };
}

async function resolveResponsibleContext(
  provided?: ResponsibleContext,
): Promise<{ context: ResponsibleContext } | { error: string; code: string }> {
  if (provided) return { context: provided };
  const current = await getResponsibleContext();
  return "error" in current
    ? { error: current.error.message, code: current.error.code }
    : current;
}

export async function createAdoptionRequest(
  data: AdoptionRequestInput,
): Promise<ActionResult> {
  const session = await getServerSession();

  if (!session?.user?.id) return { error: "Não autenticado" };
  if (!session.user.ativo) return { error: "Conta desativada" };
  if (session.user.tipoPerfil !== "ADOTANTE") {
    return { error: "Apenas adotantes podem solicitar adoção" };
  }

  const parsed = adoptionRequestSchema.safeParse(data);
  if (!parsed.success) return { error: firstValidationError(parsed.error) };
  if (!session.user.adotanteId) {
    return { error: "Perfil de adotante não encontrado." };
  }

  const trava = await travaDaConta(session.user.id);
  if (trava) return trava;

  const adotanteId = session.user.adotanteId;
  const validatedAnimalId = parsed.data.animalId;
  const adotante = await prisma.adotante.findUnique({
    where: { id: adotanteId },
    select: { triagemConcluida: true },
  });
  if (!adotante?.triagemConcluida) {
    return {
      error: "Conclua a triagem em /dashboard/triagem antes de solicitar adoção",
    };
  }

  const animal = await prisma.animal.findUnique({
    where: { id: validatedAnimalId, ...animalDeResponsavelAtivoWhere },
    select: {
      status: true,
      nome: true,
      organizacao: { select: { usuarioId: true } },
      acolhedor: { select: { usuarioId: true } },
    },
  });
  if (animal?.status !== StatusAnimal.DISPONIVEL) {
    return { error: "Animal indisponível para adoção" };
  }

  const existingRequest = await prisma.solicitacaoAdocao.findFirst({
    where: {
      adotanteId,
      animalId: validatedAnimalId,
      status: StatusSolicitacao.EM_ANALISE,
    },
    select: { id: true },
  });
  if (existingRequest) {
    return { error: "Você já tem uma solicitação ativa para este animal" };
  }

  const created = await prisma.solicitacaoAdocao.create({
    data: {
      adotanteId,
      animalId: validatedAnimalId,
      status: StatusSolicitacao.EM_ANALISE,
      orientacaoConfirmadaEm: new Date(),
    },
    select: { id: true, adotante: { select: { nomeCompleto: true } } },
  });

  // Avisa o responsável pelo animal (organização ou acolhedor).
  const donoUsuarioId = animal.organizacao?.usuarioId ?? animal.acolhedor?.usuarioId;
  if (donoUsuarioId) {
    await notificar({
      usuarioId: donoUsuarioId,
      tipo: "SOLICITACAO_RECEBIDA",
      titulo: "Nova solicitação de adoção",
      mensagem: `${created.adotante.nomeCompleto} quer adotar ${animal.nome}.`,
      href: `/dashboard/solicitacoes/${created.id}`,
    });
  }

  return { success: true };
}

export async function decideAdoptionRequest(
  solicitacaoId: string,
  data: RequestDecisionInput,
  providedContext?: ResponsibleContext,
): Promise<ActionResult> {
  const current = await resolveResponsibleContext(providedContext);
  if ("error" in current) return current;

  const parsed = requestDecisionSchema.safeParse(data);
  if (!parsed.success) {
    return {
      error: firstValidationError(parsed.error),
      code: "VALIDATION_ERROR",
    };
  }

  const request = await prisma.solicitacaoAdocao.findFirst({
    where: {
      id: solicitacaoId,
      animal: ownershipFilter(current.context),
    },
    select: {
      id: true,
      animalId: true,
      status: true,
      adotante: { select: { usuarioId: true } },
      animal: { select: { id: true, nome: true } },
    },
  });

  if (!request) {
    return { error: "Solicitacao nao encontrada", code: "NOT_FOUND" };
  }
  if (request.status !== StatusSolicitacao.EM_ANALISE) {
    return {
      error: "Apenas solicitacoes em analise podem receber uma decisao",
      code: "INVALID_TRANSITION",
    };
  }

  const decididaEm = new Date();
  let recusadosJunto: { adotante: { usuarioId: string } }[] = [];
  try {
    await prisma.$transaction(async (tx) => {
      const changed = await tx.solicitacaoAdocao.updateMany({
        where: {
          id: solicitacaoId,
          status: StatusSolicitacao.EM_ANALISE,
        },
        data: {
          status: parsed.data.decision,
          observacoes: parsed.data.observacoes,
          decididaEm,
        },
      });
      if (changed.count !== 1) throw new InvalidTransitionError();

      if (parsed.data.decision === StatusSolicitacao.RECUSADA) return;

      const animalChanged = await tx.animal.updateMany({
        where: {
          id: request.animalId,
          status: StatusAnimal.DISPONIVEL,
        },
        data: { status: StatusAnimal.EM_PROCESSO_ADOCAO },
      });
      if (animalChanged.count !== 1) throw new InvalidTransitionError();

      await tx.solicitacaoAdocao.updateMany({
        where: {
          animalId: request.animalId,
          status: StatusSolicitacao.EM_ANALISE,
          id: { not: solicitacaoId },
        },
        data: { status: StatusSolicitacao.RECUSADA, decididaEm },
      });
      // updateMany nao devolve as linhas: a data desta decisao diz quais foram.
      recusadosJunto = await tx.solicitacaoAdocao.findMany({
        where: {
          animalId: request.animalId,
          status: StatusSolicitacao.RECUSADA,
          decididaEm,
        },
        select: { adotante: { select: { usuarioId: true } } },
      });

      const conversation = await tx.conversaAdocao.upsert({
        where: { solicitacaoId },
        create: { solicitacaoId, status: "ATIVA" },
        update: {},
        select: { id: true },
      });
      await tx.conversaParticipante.createMany({
        data: [
          {
            conversaId: conversation.id,
            usuarioId: request.adotante.usuarioId,
          },
          {
            conversaId: conversation.id,
            usuarioId: current.context.userId,
          },
        ],
        skipDuplicates: true,
      });
    });
  } catch (error) {
    if (error instanceof InvalidTransitionError) {
      return {
        error: "A solicitacao ou o animal mudou durante a decisao",
        code: "INVALID_TRANSITION",
      };
    }
    throw error;
  }

  // Avisa do resultado quem foi analisado e quem foi recusado junto (RF-15).
  const aprovada = parsed.data.decision === StatusSolicitacao.APROVADA;
  await notificar([
    {
      usuarioId: request.adotante.usuarioId,
      tipo: aprovada ? "SOLICITACAO_APROVADA" : "SOLICITACAO_RECUSADA",
      titulo: aprovada ? "Solicitação aprovada" : "Solicitação recusada",
      mensagem: aprovada
        ? `Sua solicitação para ${request.animal.nome} foi aprovada. Converse com o responsável para combinar os próximos passos.`
        : `Sua solicitação para ${request.animal.nome} não foi aprovada desta vez.`,
      href: aprovada ? "/mensagens" : "/minhas-solicitacoes",
    },
    ...recusadosJunto.map(({ adotante }) => ({
      usuarioId: adotante.usuarioId,
      tipo: "SOLICITACAO_RECUSADA" as const,
      titulo: "Solicitação recusada",
      mensagem: `Sua solicitação para ${request.animal.nome} não foi aprovada, porque outra pessoa foi escolhida.`,
      href: "/minhas-solicitacoes",
    })),
  ]);

  return { success: true };
}

export async function completeAdoption(
  solicitacaoId: string,
  data: AdoptionCompletionInput,
  providedContext?: ResponsibleContext,
): Promise<ActionResult> {
  const current = await resolveResponsibleContext(providedContext);
  if ("error" in current) return current;

  const parsed = adoptionCompletionSchema.safeParse(data);
  if (!parsed.success) {
    return {
      error: firstValidationError(parsed.error),
      code: "VALIDATION_ERROR",
    };
  }

  const request = await prisma.solicitacaoAdocao.findFirst({
    where: {
      id: solicitacaoId,
      animal: ownershipFilter(current.context),
    },
    select: {
      id: true,
      animalId: true,
      status: true,
      adotante: { select: { usuarioId: true } },
      animal: { select: { nome: true } },
    },
  });
  if (!request) {
    return { error: "Solicitacao nao encontrada", code: "NOT_FOUND" };
  }
  if (request.status !== StatusSolicitacao.APROVADA) {
    return {
      error: "Apenas solicitacoes aprovadas podem ser concluidas",
      code: "INVALID_TRANSITION",
    };
  }

  const conferidoEm = new Date();
  try {
    await prisma.$transaction(async (tx) => {
      const changed = await tx.solicitacaoAdocao.updateMany({
        where: {
          id: solicitacaoId,
          status: StatusSolicitacao.APROVADA,
        },
        // decididaEm fica como esta: e a data da aprovacao (RF-12).
        data: {
          status: StatusSolicitacao.CONCLUIDA,
          documentoConferidoEm: conferidoEm,
          contratoAssinadoEm: conferidoEm,
          conferidoPorUsuarioId: current.context.userId,
        },
      });
      if (changed.count !== 1) throw new InvalidTransitionError();

      const animalChanged = await tx.animal.updateMany({
        where: {
          id: request.animalId,
          status: StatusAnimal.EM_PROCESSO_ADOCAO,
        },
        // Mesmo comando condicional: adotado sai de LT junto (spec 009, RF-013).
        data: { status: StatusAnimal.ADOTADO, ...FOSTER_RESET_ON_ADOPTION },
      });
      if (animalChanged.count !== 1) throw new InvalidTransitionError();

      await tx.conversaAdocao.updateMany({
        where: { solicitacaoId },
        data: { status: "ARQUIVADA", arquivadaEm: new Date() },
      });
    });
  } catch (error) {
    if (error instanceof InvalidTransitionError) {
      return {
        error: "A solicitacao ou o animal mudou durante a conclusao",
        code: "INVALID_TRANSITION",
      };
    }
    throw error;
  }

  await notificar({
    usuarioId: request.adotante.usuarioId,
    tipo: "ADOCAO_CONCLUIDA",
    titulo: "Adoção concluída",
    mensagem: `A adoção de ${request.animal.nome} foi concluída. Boa vida juntos!`,
    href: "/minhas-solicitacoes",
  });

  return { success: true };
}
