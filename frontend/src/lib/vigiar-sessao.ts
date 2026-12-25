import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";
import { getSessao, ligarVigia, revalidarSessao, subscribeSessao } from "./data/sessao";
import { irAoLoginSemSessao } from "./ir-ao-login";

/**
 * Mantém na tela só os dados de quem está na conta. Quando a pessoa muda, por qualquer
 * caminho, o que foi consultado para a anterior sai da memória; na mesma conta, nada sai.
 */
export function vigiarSessao(router: AnyRouter, queryClient: QueryClient): () => void {
  let usuario = getSessao()?.usuarioId ?? null;
  const parar = subscribeSessao(() => {
    const novo = getSessao()?.usuarioId ?? null;
    if (novo === usuario) return;
    if (usuario !== null) queryClient.clear();
    usuario = novo;
  });

  // O cookie é um só para o navegador inteiro: entrar ou sair em uma aba vale para todas.
  const canal = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("sessao");
  if (canal) canal.onmessage = () => void revalidarSessao();
  ligarVigia(
    () => canal?.postMessage(null),
    () => void irAoLoginSemSessao(router),
  );
  const aoVoltar = () => {
    if (document.visibilityState === "visible" && getSessao()) void revalidarSessao();
  };
  document.addEventListener("visibilitychange", aoVoltar);

  return () => {
    parar();
    canal?.close();
    ligarVigia(
      () => undefined,
      () => undefined,
    );
    document.removeEventListener("visibilitychange", aoVoltar);
  };
}
