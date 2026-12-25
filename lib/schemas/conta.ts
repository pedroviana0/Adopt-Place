import { z } from "zod";

import { emailSchema, passwordSchema } from "@/lib/schemas/common";

const tokenSchema = z.string().min(1).max(200);
// A senha atual pode ser anterior as regras de hoje: aqui so limita o tamanho.
export const senhaAtualSchema = z.string().min(1).max(200);

export const confirmarEmailSchema = z.object({ token: tokenSchema }).strict();
export const esqueciSenhaSchema = z.object({ email: emailSchema });
export const redefinirSenhaSchema = z
  .object({ token: tokenSchema, password: passwordSchema })
  .strict();
export const trocarSenhaSchema = z
  .object({ senhaAtual: senhaAtualSchema, novaSenha: passwordSchema })
  .strict();
