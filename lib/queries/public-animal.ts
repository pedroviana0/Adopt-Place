import { type Prisma, StatusAnimal } from "@prisma/client";

import { publicHealthRecordWhere } from "@/lib/lar-temporario";
import { prisma } from "@/lib/prisma";
import { animalDeResponsavelAtivoWhere } from "@/lib/responsavel-ativo";

// EM_CUIDADOS significa "nao anunciado": para o publico, o animal nao existe
// (spec 012, contrato 3). Os demais status seguem visiveis, inclusive ADOTADO.
const publishedAnimalWhere = {
  status: { not: StatusAnimal.EM_CUIDADOS },
  ...animalDeResponsavelAtivoWhere,
} satisfies Prisma.AnimalWhereInput;

export async function getPublicAnimalById(id: string) {
  return prisma.animal.findUnique({
    where: { id, ...publishedAnimalWhere },
    select: {
      id: true,
      nome: true,
      porte: true,
      sexo: true,
      cor: true,
      idadeEstimada: true,
      castrado: true,
      descricao: true,
      status: true,
      criadoEm: true,
      especie: { select: { nome: true } },
      raca: { select: { nome: true } },
      fotos: {
        orderBy: [{ principal: "desc" }, { ordem: "asc" }],
        select: { id: true, urlFoto: true, principal: true },
      },
      // Public health SUMMARY only (Issue #26 decision): expose the category
      // (`tipo`, which drives the public tags) and the record date. Granular
      // clinical fields — nomeVacina, tipoMedicamento, frequencia, nomeDoenca,
      // resultado (disease test result), titulo, procedimento,
      // medicamentoTratamento, dataProxima — are NOT selected, so private
      // diagnoses/results never cross the public boundary.
      // Spec 009: registros de tratamento nao entram no resumo publico.
      registrosSaude: {
        where: publicHealthRecordWhere,
        orderBy: { dataRegistro: "desc" },
        select: {
          id: true,
          tipo: true,
          dataRegistro: true,
        },
      },
      organizacao: { select: { id: true, razaoSocial: true, cidade: true } },
      acolhedor: { select: { id: true, nomeCompleto: true, cidade: true } },
      relacionadosA: {
        where: { animalRelacionado: publishedAnimalWhere },
        select: {
          animalRelacionado: {
            select: {
              id: true,
              nome: true,
              porte: true,
              sexo: true,
              idadeEstimada: true,
              castrado: true,
              status: true,
              fotos: {
                orderBy: [{ principal: "desc" }, { ordem: "asc" }],
                take: 1,
                select: { urlFoto: true },
              },
              especie: { select: { nome: true } },
              raca: { select: { nome: true } },
              registrosSaude: { where: publicHealthRecordWhere, select: { tipo: true } },
              organizacao: { select: { id: true, razaoSocial: true, cidade: true } },
              acolhedor: { select: { id: true, nomeCompleto: true, cidade: true } },
            },
          },
        },
      },
    },
  });
}

export const getPublicAnimal = getPublicAnimalById;

export type PublicAnimal = NonNullable<Awaited<ReturnType<typeof getPublicAnimal>>>;
export type RelatedPublicAnimal = PublicAnimal["relacionadosA"][number]["animalRelacionado"];
