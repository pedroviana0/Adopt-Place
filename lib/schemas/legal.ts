import { z } from "zod";

const marcado = (mensagem: string) =>
  z.literal(true, { errorMap: () => ({ message: mensagem }) });
const versao = z.string().trim().min(1).max(60);

/** Tres marcacoes separadas, e a versao que a pessoa leu na tela. */
export const camposDeAceite = {
  aceitaTermos: marcado("Aceite os termos de uso para continuar."),
  cientePrivacidade: marcado("Confirme que leu a política de privacidade."),
  maiorDeIdade: marcado("O AdoptPlace é para maiores de 18 anos."),
  versaoTermos: versao,
  versaoPrivacidade: versao,
};

export const aceiteSchema = z.object(camposDeAceite).strict();
