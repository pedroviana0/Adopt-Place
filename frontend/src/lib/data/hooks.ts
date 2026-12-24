import { useSyncExternalStore } from "react";
import { subscribeSessao, getSessao, sessaoIndisponivel } from "./sessao";

export function useSessao() {
  return useSyncExternalStore(
    // Referência fixa: função nova a cada render refaria a inscrição.
    subscribeSessao,
    getSessao,
    () => null
  );
}

/** A leitura da sessão falhou: não dá para tratar a pessoa como deslogada. */
export function useSessaoIndisponivel() {
  return useSyncExternalStore(subscribeSessao, sessaoIndisponivel, () => false);
}
