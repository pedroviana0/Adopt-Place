import { StatusAnimal, StatusSolicitacao } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { animalDeResponsavelAtivoWhere } from "@/lib/responsavel-ativo";

export async function getPublicMetrics() {
  const [availableAnimals, completedAdoptions, organizations, fosters] = await prisma.$transaction([
    prisma.animal.count({
      where: { status: StatusAnimal.DISPONIVEL, ...animalDeResponsavelAtivoWhere },
    }),
    prisma.solicitacaoAdocao.count({ where: { status: StatusSolicitacao.CONCLUIDA } }),
    prisma.organizacao.count({ where: { usuario: { ativo: true } } }),
    prisma.acolhedorIndependente.count({ where: { usuario: { ativo: true } } }),
  ]);

  return {
    availableAnimals,
    completedAdoptions,
    responsibleParties: organizations + fosters,
  };
}
