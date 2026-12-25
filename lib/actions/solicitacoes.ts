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
import { travarAnimal } from "@/lib/trava-do-animal";

type ActionResult = { success?: boolean; error?: string; code?: string };

class InvalidTransitionError extends Error {}

function firstValidationError(error: ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos.";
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

  // Com o animal travado: a aprovacao de outro pedido ou ja o tirou da vitrine,
  // ou espera e recusa este junto.
  const created = await prisma.$transaction(async (tx) =>
    (await travarAnimal(tx, validatedAnimalId, StatusAnimal.DISPONIVEL))
      ? tx.solicitacaoAdocao.create({
          data: {
            adotanteId,
            animalId: validatedAnimalId,
            status: StatusSolicitacao.EM_ANALISE,
            orientacaoConfirmadaEm: new Date(),
          },
          select: { id: true, adotante: { select: { nomeCompleto: true } } },
        })
      : null,
  );
  if (!created) return { error: "Animal indisponível para adoção" };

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
    return { error: "Solicitação não encontrada", code: "NOT_FOUND" };
  }
  const { decision, observacoes } = parsed.data;
  if (decision === "DESFAZER_APROVACAO") {
    return desfazerAprovacao(request, observacoes);
  }
  if (request.status !== StatusSolicitacao.EM_ANALISE) {
    return {
      error: "Apenas solicitações em análise podem receber uma decisão",
      code: "INVALID_TRANSITION",
    };
  }

  const decididaEm = new Date();
  let recusadosJunto: { adotante: { usuarioId: string } }[] = [];
  try {
    await prisma.$transaction(async (tx) => {
      // O animal vem antes do pedido (ver `travarAnimal`).
      if (decision === StatusSolicitacao.APROVADA) {
        const animalChanged = await tx.animal.updateMany({
          where: {
            id: request.animalId,
            status: StatusAnimal.DISPONIVEL,
          },
          data: { status: StatusAnimal.EM_PROCESSO_ADOCAO },
        });
        if (animalChanged.count !== 1) throw new InvalidTransitionError();
      }

      const changed = await tx.solicitacaoAdocao.updateMany({
        where: {
          id: solicitacaoId,
          status: StatusSolicitacao.EM_ANALISE,
        },
        data: { status: decision, observacoes, decididaEm },
      });
      if (changed.count !== 1) throw new InvalidTransitionError();

      if (decision === StatusSolicitacao.RECUSADA) return;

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
        error: "A solicitação ou o animal mudou durante a decisão",
        code: "INVALID_TRANSITION",
      };
    }
    throw error;
  }

  // Avisa do resultado quem foi analisado e quem foi recusado junto (RF-15).
  const aprovada = decision === StatusSolicitacao.APROVADA;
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

/**
 * Volta atras numa aprovacao (contrato B3). O animal sai do processo para fora da
 * vitrine, ate o responsavel anunciar de novo; se ele ja estava em outro status
 * (dado antigo), fica como esta. Quem foi recusado antes nao volta.
 */
async function desfazerAprovacao(
  request: {
    id: string;
    animalId: string;
    adotante: { usuarioId: string };
    animal: { nome: string };
  },
  observacoes: string | undefined,
): Promise<ActionResult> {
  const agora = new Date();
  try {
    await prisma.$transaction(async (tx) => {
      await tx.animal.updateMany({
        where: { id: request.animalId, status: StatusAnimal.EM_PROCESSO_ADOCAO },
        data: { status: StatusAnimal.EM_CUIDADOS },
      });
      const changed = await tx.solicitacaoAdocao.updateMany({
        where: { id: request.id, status: StatusSolicitacao.APROVADA },
        data: { status: StatusSolicitacao.RECUSADA, observacoes, decididaEm: agora },
      });
      if (changed.count !== 1) throw new InvalidTransitionError();
      await tx.conversaAdocao.updateMany({
        where: { solicitacaoId: request.id },
        data: { status: "ARQUIVADA", arquivadaEm: agora },
      });
    });
  } catch (error) {
    if (error instanceof InvalidTransitionError) {
      return {
        error: "Apenas solicitações aprovadas podem ter a aprovação desfeita",
        code: "INVALID_TRANSITION",
      };
    }
    throw error;
  }

  await notificar({
    usuarioId: request.adotante.usuarioId,
    tipo: "SOLICITACAO_RECUSADA",
    titulo: "Aprovação desfeita",
    mensagem: `O responsável desfez a aprovação da sua solicitação para ${request.animal.nome}. A conversa foi encerrada.`,
    href: "/minhas-solicitacoes",
  });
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
      decididaEm: true,
      dataAtualizacao: true,
      adotante: { select: { usuarioId: true } },
      animal: { select: { nome: true } },
    },
  });
  if (!request) {
    return { error: "Solicitação não encontrada", code: "NOT_FOUND" };
  }
  if (request.status !== StatusSolicitacao.APROVADA) {
    return {
      error: "Apenas solicitações aprovadas podem ser concluídas",
      code: "INVALID_TRANSITION",
    };
  }

  const conferidoEm = new Date();
  try {
    await prisma.$transaction(async (tx) => {
      const animalChanged = await tx.animal.updateMany({
        where: {
          id: request.animalId,
          status: StatusAnimal.EM_PROCESSO_ADOCAO,
        },
        // Mesmo comando condicional: adotado sai de LT junto (spec 009, RF-013).
        data: { status: StatusAnimal.ADOTADO, ...FOSTER_RESET_ON_ADOPTION },
      });
      if (animalChanged.count !== 1) throw new InvalidTransitionError();

      const changed = await tx.solicitacaoAdocao.updateMany({
        where: {
          id: solicitacaoId,
          status: StatusSolicitacao.APROVADA,
        },
        data: {
          status: StatusSolicitacao.CONCLUIDA,
          // A data da aprovacao fica como esta (RF-12). Aprovacao antiga nao a
          // tem: vale a ultima atualizacao, que esta gravacao vai mudar.
          decididaEm: request.decididaEm ?? request.dataAtualizacao,
          documentoConferidoEm: conferidoEm,
          contratoAssinadoEm: conferidoEm,
          conferidoPorUsuarioId: current.context.userId,
        },
      });
      if (changed.count !== 1) throw new InvalidTransitionError();

      await tx.conversaAdocao.updateMany({
        where: { solicitacaoId },
        data: { status: "ARQUIVADA", arquivadaEm: new Date() },
      });
    });
  } catch (error) {
    if (error instanceof InvalidTransitionError) {
      return {
        error: "A solicitação ou o animal mudou durante a conclusão",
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
