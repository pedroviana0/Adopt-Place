import { DocumentoLegal, TipoPerfil } from "@prisma/client";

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
export function aceitesAtuais(): Array<{ documento: DocumentoLegal; versao: string }> {
  return [
    { documento: DocumentoLegal.TERMOS, versao: VERSOES_LEGAIS.termos },
    { documento: DocumentoLegal.PRIVACIDADE, versao: VERSOES_LEGAIS.privacidade },
    { documento: DocumentoLegal.MAIORIDADE, versao: VERSAO_MAIORIDADE },
  ];
}

type VersoesAceitas = { versaoTermos: string; versaoPrivacidade: string };

/** A pessoa leu uma versao que nao e mais a atual: precisa ler a nova. */
export class LegalDesatualizadoError extends Error {
  readonly code = "TERMS_OUTDATED";

  constructor() {
    super("Os termos mudaram. Leia a versão atual e aceite de novo.");
    this.name = "LegalDesatualizadoError";
  }
}

export function exigirVersoesAtuais(lidas: VersoesAceitas): void {
  if (
    lidas.versaoTermos !== VERSOES_LEGAIS.termos ||
    lidas.versaoPrivacidade !== VERSOES_LEGAIS.privacidade
  ) {
    throw new LegalDesatualizadoError();
  }
}

/** Administrador nao passa pelo aceite: a conta e criada pela propria equipe. */
export function aceitePendente(
  tipoPerfil: TipoPerfil,
  aceites: ReadonlyArray<{ documento: DocumentoLegal; versao: string }>,
): boolean {
  if (tipoPerfil === TipoPerfil.ADMIN) return false;
  return aceitesAtuais().some(
    (atual) =>
      !aceites.some(
        (aceite) => aceite.documento === atual.documento && aceite.versao === atual.versao,
      ),
  );
}
