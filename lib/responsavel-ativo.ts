import type { Prisma } from "@prisma/client";

/**
 * Conta desativada, de ONG ou de acolhedor, sai de toda leitura publica
 * (spec 013, RF-10). O filtro fica na leitura, e nao em cada animal: reativar a
 * conta traz tudo de volta, sem regravar nada.
 *
 * Traz um OR proprio: combine dentro de AND quando a consulta ja tiver outro.
 */
export const animalDeResponsavelAtivoWhere = {
  OR: [
    { organizacao: { usuario: { ativo: true } } },
    { acolhedor: { usuario: { ativo: true } } },
  ],
} satisfies Prisma.AnimalWhereInput;
