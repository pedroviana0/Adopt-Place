"use server";

import {
  Prisma,
  SituacaoLT,
  StatusAnimal,
  StatusSolicitacao,
  TipoPerfil,
} from "@prisma/client";
import type { ZodError } from "zod";

import {
  isCanonicalBreedForSpecies,
  isCanonicalSpeciesName,
} from "@/lib/animal-catalog";
import {
  confirmarIdadeMinima,
  countAnimalPhotos,
  isPublishTransition,
  MIN_PHOTOS_TO_PUBLISH,
  newAnimalCannotPublishMessage,
  PHOTOS_REQUIRED_TO_PUBLISH,
  photosRequiredToPublishMessage,
} from "@/lib/animal-publication";
import {
  getResponsibleContext,
  ownsAnimal,
} from "@/lib/api/responsible-context";
import { travaDaConta } from "@/lib/conta/travas";
import {
  FOSTER_RESET_ON_ADOPTION,
  resolveFosterState,
} from "@/lib/lar-temporario";
import { prisma } from "@/lib/prisma";
import {
  animalInputSchema,
  animalStatusSchema,
  type AnimalInput,
} from "@/lib/schemas/animal";
import { idSchema } from "@/lib/schemas/common";
import { travarAnimal } from "@/lib/trava-do-animal";

type OwnedAnimal = {
  organizacaoId: string | null;
  acolhedorId: string | null;
  status: StatusAnimal;
  idadeMinimaConfirmadaEm: Date | null;
  especie: { nome: string };
  situacaoLT?: SituacaoLT;
  larTemporarioId?: string | null;
};

export type AnimalActionResult = {
  success?: boolean;
  id?: string;
  error?: string;
  code?: string;
};

function firstValidationError(error: ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos.";
}

async function findAnimalById(id: string): Promise<OwnedAnimal | null> {
  return prisma.animal.findUnique({
    where: { id },
    select: {
      organizacaoId: true,
      acolhedorId: true,
      status: true,
      idadeMinimaConfirmadaEm: true,
      especie: { select: { nome: true } },
      situacaoLT: true,
      larTemporarioId: true,
    },
  });
}

/**
 * Grava o animal, com a linha dele travada. Enquanto houver pedido aprovado, o
 * status so muda pelo pedido (concluir ou desfazer), que registra documento,
 * contrato e aviso (contrato B3).
 */
async function gravarAnimal(
  id: string,
  statusLido: StatusAnimal,
  data: Prisma.AnimalUncheckedUpdateInput & { status: StatusAnimal },
): Promise<AnimalActionResult> {
  return prisma.$transaction(async (tx) => {
    const igual = await travarAnimal(tx, id, statusLido);
    if (!igual || data.status !== statusLido) {
      const aprovado = await tx.solicitacaoAdocao.findFirst({
        where: { animalId: id, status: StatusSolicitacao.APROVADA },
        select: { id: true },
      });
      if (aprovado) {
        return {
          error:
            "Este animal tem um pedido aprovado. Para mudar o status, conclua a adoção ou desfaça a aprovação no pedido.",
          code: "ADOPTION_IN_PROGRESS",
        };
      }
    }
    if (!igual) {
      return {
        error: "O status do animal mudou enquanto você editava. Atualize a página e tente de novo.",
        code: "INVALID_TRANSITION",
      };
    }
    await tx.animal.update({ where: { id }, data });
    return { success: true };
  });
}

async function validateTaxonomy(
  especieId: string,
  racaId: string | null | undefined,
): Promise<{ especie: string } | { error: string; code: string }> {
  const species = await prisma.especie.findUnique({
    where: { id: especieId },
    select: { id: true, nome: true },
  });
  if (!species || !isCanonicalSpeciesName(species.nome)) {
    return {
      error: "A especie informada nao esta disponivel",
      code: "INVALID_SPECIES",
    };
  }

  if (!racaId) {
    return { especie: species.nome };
  }

  const breed = await prisma.raca.findUnique({
    where: { id: racaId },
    select: { especieId: true, nome: true },
  });

  return breed?.especieId === especieId &&
    isCanonicalBreedForSpecies(species.nome, breed.nome)
    ? { especie: species.nome }
    : {
        error: "A raca nao pertence a especie informada",
        code: "INVALID_BREED",
      };
}

export async function createAnimal(
  data: AnimalInput,
): Promise<AnimalActionResult> {
  const contextResult = await getResponsibleContext();

  if ("error" in contextResult) {
    return {
      error: contextResult.error.message,
      code: contextResult.error.code,
    };
  }

  const parsed = animalInputSchema.safeParse(data);

  if (!parsed.success) {
    return { error: firstValidationError(parsed.error), code: "INVALID_INPUT" };
  }

  // Um animal recem-criado ainda nao tem foto nenhuma, entao nunca pode nascer
  // anunciado. A interface cria, envia as fotos e so entao publica.
  if (isPublishTransition(StatusAnimal.EM_CUIDADOS, parsed.data.status)) {
    return {
      error: `${photosRequiredToPublishMessage}. ${newAnimalCannotPublishMessage}`,
      code: PHOTOS_REQUIRED_TO_PUBLISH,
    };
  }

  const taxonomy = await validateTaxonomy(
    parsed.data.especieId,
    parsed.data.racaId,
  );
  if ("error" in taxonomy) {
    return taxonomy;
  }

  // Animal novo ainda nao e anunciado: a idade minima se confirma ao publicar.
  const { idadeMinimaConfirmada: _confirmada, ...animalData } = parsed.data;
  const { context } = contextResult;
  const owner =
    context.tipoPerfil === TipoPerfil.ORGANIZACAO
      ? { organizacaoId: context.responsavelId, acolhedorId: null }
      : { organizacaoId: null, acolhedorId: context.responsavelId };

  const foster = await resolveFosterState({
    current: null,
    input: parsed.data,
    organizacaoId: owner.organizacaoId,
  });
  if ("error" in foster) {
    return foster;
  }

  const animal = await prisma.animal.create({
    data: {
      ...animalData,
      ...foster.data,
      ...owner,
    },
    select: { id: true },
  });

  return { id: animal.id };
}

export async function updateAnimal(
  id: string,
  data: AnimalInput,
): Promise<AnimalActionResult> {
  const parsedId = idSchema.safeParse(id);
  const parsed = animalInputSchema.safeParse(data);

  if (!parsedId.success || !parsed.success) {
    return {
      error: !parsed.success
        ? firstValidationError(parsed.error)
        : "Identificador inválido.",
      code: "INVALID_INPUT",
    };
  }

  const contextResult = await getResponsibleContext();
  if ("error" in contextResult) {
    return {
      error: contextResult.error.message,
      code: contextResult.error.code,
    };
  }

  const animal = await findAnimalById(parsedId.data);
  if (!animal) {
    return { error: "Animal nao encontrado", code: "NOT_FOUND" };
  }
  if (!ownsAnimal(contextResult.context, animal)) {
    return { error: "Acesso negado", code: "FORBIDDEN" };
  }

  if (isPublishTransition(animal.status, parsed.data.status)) {
    const trava = await travaDaConta(contextResult.context.userId);
    if (trava) return trava;
    const photos = await countAnimalPhotos(parsedId.data);
    if (photos < MIN_PHOTOS_TO_PUBLISH) {
      return {
        error: `${photosRequiredToPublishMessage}. Este animal tem ${photos}`,
        code: PHOTOS_REQUIRED_TO_PUBLISH,
      };
    }
  }

  const taxonomy = await validateTaxonomy(
    parsed.data.especieId,
    parsed.data.racaId,
  );
  if ("error" in taxonomy) {
    return taxonomy;
  }

  const { idadeMinimaConfirmada, ...animalData } = parsed.data;
  const idade = isPublishTransition(animal.status, animalData.status)
    ? confirmarIdadeMinima(
        taxonomy.especie,
        animal.idadeMinimaConfirmadaEm,
        idadeMinimaConfirmada,
      )
    : { data: {} };
  if ("error" in idade) {
    return idade;
  }

  // Campos de LT ausentes mantem o valor atual; ADOTADO zera (spec 009).
  const foster = await resolveFosterState({
    current: animal,
    input: parsed.data,
    organizacaoId: animal.organizacaoId,
  });
  if ("error" in foster) {
    return foster;
  }

  return gravarAnimal(parsedId.data, animal.status, {
    ...animalData,
    ...foster.data,
    ...idade.data,
  });
}

export async function updateAnimalStatus(
  id: string,
  status: StatusAnimal,
  idadeMinimaConfirmada?: boolean,
): Promise<AnimalActionResult> {
  const parsedId = idSchema.safeParse(id);
  const parsedStatus = animalStatusSchema.safeParse(status);

  if (!parsedId.success || !parsedStatus.success) {
    return { error: "Dados inválidos.", code: "INVALID_INPUT" };
  }

  const contextResult = await getResponsibleContext();
  if ("error" in contextResult) {
    return {
      error: contextResult.error.message,
      code: contextResult.error.code,
    };
  }

  const animal = await findAnimalById(parsedId.data);
  if (!animal) {
    return { error: "Animal nao encontrado", code: "NOT_FOUND" };
  }
  if (!ownsAnimal(contextResult.context, animal)) {
    return { error: "Acesso negado", code: "FORBIDDEN" };
  }

  let idade: { idadeMinimaConfirmadaEm?: Date } = {};
  if (isPublishTransition(animal.status, parsedStatus.data)) {
    const trava = await travaDaConta(contextResult.context.userId);
    if (trava) return trava;
    const photos = await countAnimalPhotos(parsedId.data);
    if (photos < MIN_PHOTOS_TO_PUBLISH) {
      return {
        error: `${photosRequiredToPublishMessage}. Este animal tem ${photos}`,
        code: PHOTOS_REQUIRED_TO_PUBLISH,
      };
    }
    const confirmacao = confirmarIdadeMinima(
      animal.especie.nome,
      animal.idadeMinimaConfirmadaEm,
      idadeMinimaConfirmada === true,
    );
    if ("error" in confirmacao) return confirmacao;
    idade = confirmacao.data;
  }

  return gravarAnimal(
    parsedId.data,
    animal.status,
    parsedStatus.data === StatusAnimal.ADOTADO
      ? { status: parsedStatus.data, ...FOSTER_RESET_ON_ADOPTION }
      : { status: parsedStatus.data, ...idade },
  );
}

export async function deleteAnimal(id: string): Promise<AnimalActionResult> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) {
    return { error: firstValidationError(parsedId.error), code: "INVALID_INPUT" };
  }

  const contextResult = await getResponsibleContext();
  if ("error" in contextResult) {
    return {
      error: contextResult.error.message,
      code: contextResult.error.code,
    };
  }

  const animal = await findAnimalById(parsedId.data);
  if (!animal) {
    return { error: "Animal nao encontrado", code: "NOT_FOUND" };
  }
  if (!ownsAnimal(contextResult.context, animal)) {
    return { error: "Acesso negado", code: "FORBIDDEN" };
  }

  try {
    await prisma.animal.delete({ where: { id: parsedId.data } });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return {
        error: "Animal possui dependências e não pode ser excluído",
        code: "HAS_DEPENDENCIES",
      };
    }
    throw error;
  }

  return { success: true };
}
