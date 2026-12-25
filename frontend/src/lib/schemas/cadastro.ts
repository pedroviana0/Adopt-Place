import { z } from "zod";
import { addressSchema, cnpjSchema, cpfSchema, emailSchema, passwordSchema, personNameSchema, phoneSchema } from "./common";

const cepSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .pipe(z.string().regex(/^\d{8}$/, "Informe um CEP com 8 dígitos"));

// Três marcações separadas (spec 013, RF-05). Nenhuma começa marcada, e só `true` passa.
const marcacao = (mensagem: string) =>
  z.boolean({ required_error: mensagem }).refine((valor) => valor, mensagem);

const aceites = {
  aceitaTermos: marcacao("Marque para aceitar os termos de uso."),
  cientePrivacidade: marcacao("Marque para dizer que está ciente da política de privacidade."),
  maiorDeIdade: marcacao("O AdoptPlace é para pessoas com 18 anos ou mais."),
};
export const aceitesSchema = z.object(aceites);
export type AceitesInput = z.infer<typeof aceitesSchema>;
export const ACEITES_VAZIOS: AceitesInput = {
  aceitaTermos: false,
  cientePrivacidade: false,
  maiorDeIdade: false,
};

export const cadastroAdotanteSchema = z.object({
  email: emailSchema,
  senha: passwordSchema,
  nomeCompleto: personNameSchema,
  cpf: cpfSchema,
  telefone: phoneSchema,
  endereco: addressSchema,
  // Cidade e UF vêm do CEP, resolvidas pelo servidor.
  cep: cepSchema,
  municipioId: z.string().optional(),
  instagram: z.string().trim().max(120, "O Instagram deve ter no máximo 120 caracteres.").optional().or(z.literal("")),
  ...aceites,
});
export type CadastroAdotanteInput = z.infer<typeof cadastroAdotanteSchema>;

const organizacaoBase = z.object({
  email: emailSchema,
  senha: passwordSchema,
  razaoSocial: z.string().trim().min(3, "Informe a razão social.").max(160, "A razão social deve ter no máximo 160 caracteres."),
  telefone: phoneSchema,
  endereco: addressSchema,
  cep: cepSchema,
  municipioId: z.string().optional(),
  responsavelNome: personNameSchema,
  capacidadeMaxima: z.number({ invalid_type_error: "Informe um número inteiro." }).finite().int("Informe um número inteiro.").min(0, "Informe zero ou mais.").max(10000, "Informe no máximo 10.000.").optional(),
  ...aceites,
});

// ONG sem CNPJ se identifica pelo CPF do responsável e pelo Instagram (RF-06). A
// união descarta o campo da outra opção, que o servidor recusaria.
export const cadastroOrganizacaoSchema = z.discriminatedUnion("semCnpj", [
  organizacaoBase.extend({ semCnpj: z.literal(false), cnpj: cnpjSchema }),
  organizacaoBase.extend({
    semCnpj: z.literal(true),
    responsavelCpf: cpfSchema,
    instagram: z
      .string({ required_error: "Informe o Instagram da organização." })
      .trim()
      .min(1, "Informe o Instagram da organização.")
      .max(120, "O Instagram deve ter no máximo 120 caracteres."),
  }),
]);
export type CadastroOrganizacaoInput = z.infer<typeof cadastroOrganizacaoSchema>;
/** Valores enquanto a pessoa preenche: os campos das duas opções convivem. */
export type CadastroOrganizacaoForm = z.input<typeof organizacaoBase> & {
  semCnpj: boolean;
  cnpj?: string;
  responsavelCpf?: string;
  instagram?: string;
};

export const cadastroAcolhedorSchema = z.object({
  email: emailSchema,
  senha: passwordSchema,
  nomeCompleto: personNameSchema,
  cpf: cpfSchema,
  telefone: phoneSchema,
  endereco: addressSchema,
  cep: cepSchema,
  municipioId: z.string().optional(),
  ...aceites,
});
export type CadastroAcolhedorInput = z.infer<typeof cadastroAcolhedorSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  senha: z.string().min(1, "Informe a senha.").max(128, "A senha deve ter no máximo 128 caracteres."),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const esqueciSenhaSchema = z.object({ email: emailSchema });
export type EsqueciSenhaInput = z.infer<typeof esqueciSenhaSchema>;

const SENHAS_DIFERENTES = "As senhas não são iguais.";

export const redefinirSenhaSchema = z
  .object({ novaSenha: passwordSchema, repetirSenha: z.string() })
  .refine((v) => v.novaSenha === v.repetirSenha, {
    path: ["repetirSenha"],
    message: SENHAS_DIFERENTES,
  });
export type RedefinirSenhaInput = z.infer<typeof redefinirSenhaSchema>;

const senhaAtual = z
  .string()
  .min(1, "Informe a senha atual.")
  .max(128, "A senha deve ter no máximo 128 caracteres.");

export const trocarEmailSchema = z.object({ email: emailSchema, senhaAtual });
export type TrocarEmailInput = z.infer<typeof trocarEmailSchema>;

export const informarCnpjSchema = z.object({ cnpj: cnpjSchema });
export type InformarCnpjInput = z.infer<typeof informarCnpjSchema>;

export const trocarSenhaSchema = z
  .object({
    senhaAtual,
    novaSenha: passwordSchema,
    repetirSenha: z.string(),
  })
  .refine((v) => v.novaSenha === v.repetirSenha, {
    path: ["repetirSenha"],
    message: SENHAS_DIFERENTES,
  });
export type TrocarSenhaInput = z.infer<typeof trocarSenhaSchema>;
