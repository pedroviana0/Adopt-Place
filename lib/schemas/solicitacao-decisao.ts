import { z } from "zod";

export const requestDecisionSchema = z.object({
  decision: z.enum(["APROVADA", "RECUSADA", "DESFAZER_APROVACAO"]),
  observacoes: z.string().max(1000, "Máximo de 1000 caracteres.").optional(),
}).strict();

export const adoptionCompletionSchema = z.object({
  documentoConferido: z.literal(true, {
    errorMap: () => ({ message: "Confirme que conferiu o documento com foto." }),
  }),
  contratoAssinado: z.literal(true, {
    errorMap: () => ({ message: "Confirme que o contrato foi assinado." }),
  }),
}).strict();

export type AdoptionCompletionInput = z.infer<typeof adoptionCompletionSchema>;

export type RequestDecisionInput = z.infer<typeof requestDecisionSchema>;
