import { StatusAnimal } from "@prisma/client";

import { isCanonicalSpeciesName } from "@/lib/animal-catalog";
import { prisma } from "@/lib/prisma";

// Regra de anuncio: um animal so aparece na vitrine publica com pelo menos
// duas fotos reais. Uma foto sozinha nao mostra o animal o bastante para
// alguem decidir adotar.
export const MIN_PHOTOS_TO_PUBLISH = 2;

export const PHOTOS_REQUIRED_TO_PUBLISH = "PHOTOS_REQUIRED_TO_PUBLISH";
export const PUBLISHED_MIN_PHOTOS = "PUBLISHED_MIN_PHOTOS";

export const photosRequiredToPublishMessage = `O anúncio exige pelo menos ${MIN_PHOTOS_TO_PUBLISH} fotos do animal`;

export const publishedMinPhotosMessage = `Um animal anunciado precisa manter pelo menos ${MIN_PHOTOS_TO_PUBLISH} fotos. Envie outra foto ou tire o animal da vitrine antes de remover esta`;

export const MIN_AGE_CONFIRMATION_REQUIRED = "MIN_AGE_CONFIRMATION_REQUIRED";

/**
 * Cao e gato so sao anunciados com 90 dias ou mais (spec 013, RF-18). Quem
 * publica confirma uma vez, e a data fica gravada no animal. `especie` e o nome
 * lido do banco. Devolve o que gravar junto com a publicacao, ou o erro.
 */
export function confirmarIdadeMinima(
  especie: string,
  confirmadaEm: Date | null,
  confirmada: boolean | undefined,
): { data: { idadeMinimaConfirmadaEm?: Date } } | { error: string; code: string } {
  if (confirmadaEm || !isCanonicalSpeciesName(especie)) return { data: {} };
  return confirmada
    ? { data: { idadeMinimaConfirmadaEm: new Date() } }
    : {
        error: "Confirme que o animal tem 90 dias ou mais para publicar o anúncio",
        code: MIN_AGE_CONFIRMATION_REQUIRED,
      };
}

export const newAnimalCannotPublishMessage =
  "Cadastre o animal, envie as fotos e depois publique o anúncio";

export function countAnimalPhotos(animalId: string): Promise<number> {
  return prisma.fotoAnimal.count({ where: { animalId } });
}

/**
 * A regra vale na *transicao* que torna o animal publico, nao em toda escrita de
 * um animal ja publicado: ir para DISPONIVEL, ou sair de EM_CUIDADOS direto para
 * EM_PROCESSO_ADOCAO, que tambem abre pelo link. Animais anunciados antes desta regra continuam editaveis; o que
 * fica bloqueado e publicar de novo sem atender ao minimo.
 */
export function isPublishTransition(
  currentStatus: StatusAnimal,
  nextStatus: StatusAnimal,
): boolean {
  return (
    (nextStatus === StatusAnimal.DISPONIVEL &&
      currentStatus !== StatusAnimal.DISPONIVEL) ||
    (nextStatus === StatusAnimal.EM_PROCESSO_ADOCAO &&
      currentStatus === StatusAnimal.EM_CUIDADOS)
  );
}
