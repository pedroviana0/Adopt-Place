import { Porte, Sexo, SituacaoLT, StatusAnimal } from "@prisma/client";
import { z } from "zod";

import {
  idSchema,
  optionalTextSchema,
  requiredTextSchema,
} from "@/lib/schemas/common";

export const animalStatusSchema = z.nativeEnum(StatusAnimal, {
  required_error: "Campo obrigatório.",
});

export const animalInputSchema = z
  .object({
    nome: requiredTextSchema.max(80, "O nome deve ter no máximo 80 caracteres."),
    especieId: idSchema,
    racaId: idSchema.optional().nullable(),
    porte: z.nativeEnum(Porte, { required_error: "Campo obrigatório." }),
    sexo: z.nativeEnum(Sexo, { required_error: "Campo obrigatório." }),
    cor: requiredTextSchema.max(80, "A cor deve ter no máximo 80 caracteres."),
    idadeEstimada: optionalTextSchema.pipe(z.string().max(50, "A idade estimada deve ter no máximo 50 caracteres.").optional()),
    castrado: z.boolean().default(false),
    descricao: optionalTextSchema.pipe(z.string().max(2000, "A descrição deve ter no máximo 2.000 caracteres.").optional()),
    status: animalStatusSchema,
    // Opcionais (spec 009, RF-013a): ausente no update mantem o valor atual.
    // As regras que dependem do dono e do estado atual ficam em
    // resolveFosterState, nao no schema.
    situacaoLT: z.nativeEnum(SituacaoLT).optional(),
    larTemporarioId: idSchema.nullable().optional(),
    // So conta ao publicar, e uma vez por animal (spec 013, RF-18).
    idadeMinimaConfirmada: z.boolean().optional(),
  })
  .strict("Revise os campos informados");

export const animalSchema = animalInputSchema;
export type AnimalInput = z.infer<typeof animalInputSchema>;
