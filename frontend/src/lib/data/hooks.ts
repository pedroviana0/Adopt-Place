import { useSyncExternalStore } from "react";
import { subscribeSessao, getSessao, sessaoConhecida, sessaoIndisponivel } from "./sessao";

export function useSessao() {
  return useSyncExternalStore(
    // Referência fixa: função nova a cada render refaria a inscrição.
    subscribeSessao,
    getSessao,
    () => null
  );
}

/** Para página pública com conteúdo que muda conforme a conta: antes disso, não consulta. */
export function useSessaoConhecida() {
  return useSyncExternalStore(subscribeSessao, sessaoConhecida, () => false);
}

/** A leitura da sessão falhou: não dá para tratar a pessoa como deslogada. */
export function useSessaoIndisponivel() {
  return useSyncExternalStore(subscribeSessao, sessaoIndisponivel, () => false);
}
