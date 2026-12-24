import { z } from "zod";

import {
  addressSchema,
  cnpjSchema,
  cpfSchema,
  emailSchema,
  passwordSchema,
  personNameSchema,
  phoneSchema,
  requiredTextSchema,
} from "@/lib/schemas/common";
import { senhaAtualSchema } from "@/lib/schemas/conta";
import { camposDeAceite } from "@/lib/schemas/legal";
import { cepSchema, municipioIdSchema } from "@/lib/schemas/localizacao";

const capacitySchema = z.number().finite().int("Informe um número inteiro.").min(0).max(10000, "Informe no máximo 10.000.");
const descriptionSchema = z
  .string()
  .trim()
  .max(500, "A descricao deve ter no maximo 500 caracteres.")
  .transform((value) => value || null)
  .nullable()
  .optional();

/**
 * Cidade e UF sairam da entrada: agora sao derivadas do CEP pelo servidor. O
 * que chega do navegador e o CEP e, so quando o provedor esta fora do ar, o
 * municipio escolhido na lista.
 */
const localizacaoDeEntrada = {
  cep: cepSchema,
  municipioId: municipioIdSchema.optional(),
};

const instagramSchema = z.string().trim()
  .min(1, "Informe o Instagram da organização.")
  .max(120, "O Instagram deve ter no máximo 120 caracteres.");

const organizationRegistrationBase = z.object({
  email: emailSchema,
  password: passwordSchema,
  razaoSocial: requiredTextSchema.min(3, "Informe a razão social.").max(160, "A razão social deve ter no máximo 160 caracteres."),
  telefone: phoneSchema,
  endereco: addressSchema,
  ...localizacaoDeEntrada,
  responsavelNome: personNameSchema,
  capacidadeMaxima: capacitySchema.optional(),
  ...camposDeAceite,
}).strict();

// `never` com mensagem, e nao campo ausente do schema: assim a recusa aponta
// para o campo no formulario.
const recusado = (mensagem: string) =>
  z.never({ errorMap: () => ({ message: mensagem }) }).optional();

/** Sem CNPJ, quem responde pela organizacao e uma pessoa: CPF e Instagram dela. */
export const organizationRegistrationSchema = z.preprocess(
  (corpo) =>
    corpo && typeof corpo === "object" && !("semCnpj" in corpo)
      ? { ...corpo, semCnpj: false }
      : corpo,
  z.discriminatedUnion("semCnpj", [
    organizationRegistrationBase.extend({
      semCnpj: z.literal(false),
      cnpj: cnpjSchema,
      responsavelCpf: recusado("Informe o CPF só quando a organização não tem CNPJ."),
      instagram: instagramSchema.optional(),
    }),
    organizationRegistrationBase.extend({
      semCnpj: z.literal(true),
      cnpj: recusado("Desmarque a opção sem CNPJ para informar o CNPJ."),
      responsavelCpf: cpfSchema,
      instagram: instagramSchema,
    }),
  ]),
);

export const fosterRegistrationSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  nomeCompleto: personNameSchema,
  cpf: cpfSchema,
  telefone: phoneSchema,
  endereco: addressSchema,
  ...localizacaoDeEntrada,
  ...camposDeAceite,
}).strict();

const nonEmptyPatch = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) =>
  schema
    .strict()
    .refine((value) => Object.keys(value).length > 0, "Informe ao menos um campo.");

export const adopterProfileUpdateSchema = nonEmptyPatch(
  z.object({
    email: emailSchema.optional(),
    // Exigida so quando o e-mail muda.
    senhaAtual: senhaAtualSchema.optional().catch(undefined),
    nomeCompleto: personNameSchema.optional(),
    telefone: phoneSchema.optional(),
    instagram: z.string().trim().max(120).nullable().optional(),
    endereco: addressSchema.optional(),
    cep: cepSchema.optional(),
    municipioId: municipioIdSchema.optional(),
  }),
);

export const organizationProfileUpdateSchema = nonEmptyPatch(
  z.object({
    email: emailSchema.optional(),
    // Exigida so quando o e-mail muda.
    senhaAtual: senhaAtualSchema.optional().catch(undefined),
    razaoSocial: requiredTextSchema.min(3).max(160).optional(),
    descricao: descriptionSchema,
    telefone: phoneSchema.optional(),
    endereco: addressSchema.optional(),
    cep: cepSchema.optional(),
    municipioId: municipioIdSchema.optional(),
    responsavelNome: personNameSchema.optional(),
    capacidadeMaxima: capacitySchema.nullable().optional(),
    // So entra uma vez, quando a organizacao ainda nao tem: a rota confere.
    cnpj: cnpjSchema.optional(),
    instagram: z.string().trim().max(120, "O Instagram deve ter no máximo 120 caracteres.")
      .transform((value) => value || null)
      .nullable()
      .optional(),
  }),
);

export const fosterProfileUpdateSchema = nonEmptyPatch(
  z.object({
    email: emailSchema.optional(),
    // Exigida so quando o e-mail muda.
    senhaAtual: senhaAtualSchema.optional().catch(undefined),
    nomeCompleto: personNameSchema.optional(),
    descricao: descriptionSchema,
    telefone: phoneSchema.optional(),
    endereco: addressSchema.optional(),
    cep: cepSchema.optional(),
    municipioId: municipioIdSchema.optional(),
    capacidadeAtual: capacitySchema.optional(),
  }),
);

export type OrganizationRegistrationInput = z.infer<
  typeof organizationRegistrationSchema
>;
export type FosterRegistrationInput = z.infer<typeof fosterRegistrationSchema>;
