import { z } from "zod";
import { idSchema } from "./common";

export const adoptionRequestSchema = z.object({
  animalId: idSchema,
  orientacaoConfirmada: z.literal(true, {
    errorMap: () => ({ message: "Leia e confirme a orientação antes de pedir a adoção." }),
  }),
}).strict();

export type AdoptionRequestInput = z.infer<typeof adoptionRequestSchema>;
