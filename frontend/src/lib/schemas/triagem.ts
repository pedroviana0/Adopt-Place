import { z } from "zod";
import { TipoMoradia } from "../domain/enums";

const requiredText = (label: string, max = 500) => z.string().trim()
  .min(1, `${label} é obrigatório.`).max(max, `Use no máximo ${max} caracteres.`);
const optionalText = z.string().trim().max(500, "Use no máximo 500 caracteres.").optional();

// Sem resposta é diferente de "Não". Com `refine`, a falta de uma resposta não impede que os
// detalhes condicionais sejam conferidos no mesmo envio.
const respostaOpcional = z.boolean().nullish();
const simOuNao = respostaOpcional.refine((v): boolean => v != null, "Escolha Sim ou Não.");

export const triagemSchema = z.object({
  motivoAdocao: requiredText("O motivo da adoção").min(10, "Descreva o motivo da adoção com pelo menos 10 caracteres."),
  tipoAnimalDesejado: requiredText("O tipo de animal desejado", 120),
  podeArcarCustosVet: simOuNao,
  adocaoParaPresente: simOuNao,
  adocaoParaPresenteDetalhe: optionalText,
  tipoMoradia: z.enum([TipoMoradia.CASA, TipoMoradia.APARTAMENTO, TipoMoradia.SITIO_FAZENDA], {
    errorMap: () => ({ message: "Escolha o tipo de moradia." }),
  }),
  moradiaPropria: simOuNao,
  numAdultosCasa: z.number({ invalid_type_error: "Informe a quantidade de adultos." }).int("Informe um número inteiro.").min(1, "Informe ao menos 1 adulto.").max(30, "Informe no máximo 30 adultos."),
  temCriancas: simOuNao,
  criancasFaixaEtaria: optionalText,
  todosConcordamAdocao: simOuNao,
  condominioPermiteAnimal: optionalText,
  janelasTeladas: respostaOpcional,
  acessoRua: requiredText("A informação sobre acesso à rua"),
  murosSeguros: respostaOpcional,
  horasSozinho: requiredText("A informação sobre tempo sozinho"),
  responsavelViagem: requiredText("O responsável em viagens"),
  planoEmGravidez: optionalText,
  alergicosNaCasa: simOuNao,
  alergicosNaCasaDetalhe: optionalText,
  planoMudanca: requiredText("O plano em caso de mudança"),
  // Required by the backend contract (adopterScreeningSchema requiredTextSchema).
  historicoDevolucao: requiredText("O histórico de devolução"),
  historicoPercaDescuido: requiredText("O histórico de perda ou descuido"),
  cienteLongevidade: simOuNao,
  permiteVisitaProtetor: simOuNao,
  cienteNaoRepassar: simOuNao,
  teveAnimaisAntes: simOuNao,
  animaisAnterioresDescricao: optionalText,
  temOutrosAnimais: simOuNao,
  outrosAnimaisDescricao: optionalText,
}).superRefine((data, ctx) => {
  const required = (condition: boolean | null | undefined, key: keyof typeof data, message: string) => {
    if (condition && !data[key]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message });
  };
  required(data.adocaoParaPresente, "adocaoParaPresenteDetalhe", "Explique para quem será o presente.");
  required(data.temCriancas, "criancasFaixaEtaria", "Informe a faixa etária das crianças.");
  required(data.alergicosNaCasa, "alergicosNaCasaDetalhe", "Explique quem possui alergia e como será cuidado.");
  required(data.teveAnimaisAntes, "animaisAnterioresDescricao", "Conte brevemente sobre os animais anteriores.");
  required(data.temOutrosAnimais, "outrosAnimaisDescricao", "Descreva os outros animais da casa.");
});
export type TriagemInput = z.infer<typeof triagemSchema>;
