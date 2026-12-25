import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";
import { adiarAceite, esquecerAdiamento } from "./data/conta";
import { trocarDonoDosPulados } from "./data/feels";
import { getSessao, ligarVigia, revalidarSessao, subscribeSessao } from "./data/sessao";
import { irAoLoginSemSessao } from "./ir-ao-login";

/**
 * Mantém na tela só os dados de quem está na conta. Quando a pessoa muda, por qualquer
 * caminho, o que foi consultado para a anterior sai da memória; na mesma conta, nada sai.
 */
export function vigiarSessao(router: AnyRouter, queryClient: QueryClient): () => void {
  let anterior = getSessao();
  if (anterior) trocarDonoDosPulados(anterior.usuarioId);
  const parar = subscribeSessao(() => {
    const antes = anterior;
    const agora = getSessao();
    anterior = agora;
    if (agora?.usuarioId === antes?.usuarioId) {
      // Termos novos no meio do uso: a faixa avisa, e a tela do aceite fica para o próximo
      // acesso, para não tomar o lugar de um formulário preenchido.
      if (agora?.aceitePendente && !antes?.aceitePendente) adiarAceite(agora.usuarioId);
      return;
    }
    if (antes) queryClient.clear();
    if (!agora) esquecerAdiamento();
    trocarDonoDosPulados(agora?.usuarioId ?? null);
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
