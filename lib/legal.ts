import { DocumentoLegal } from "@prisma/client";

/*
 * Versoes em vigor dos documentos legais (spec 013). Mudar uma delas pede novo
 * aceite de todo mundo no proximo acesso, entao mude so junto com o texto.
 */
export const VERSOES_LEGAIS = {
  termos: "2026-12-preparacao",
  privacidade: "2026-12-preparacao",
} as const;

// A declaracao de 18 anos nao tem texto que mude: vale uma vez por conta.
const VERSAO_MAIORIDADE = "1";

/** Os tres aceites das versoes em vigor, prontos para gravar. */
export function aceitesAtuais() {
  return [
    { documento: DocumentoLegal.TERMOS, versao: VERSOES_LEGAIS.termos },
    { documento: DocumentoLegal.PRIVACIDADE, versao: VERSOES_LEGAIS.privacidade },
    { documento: DocumentoLegal.MAIORIDADE, versao: VERSAO_MAIORIDADE },
  ];
}
