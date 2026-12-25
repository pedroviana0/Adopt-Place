import type { AnyRouter } from "@tanstack/react-router";
import { ensureSessaoLoaded } from "./data/sessao";

const indoParaAreaLogada = (router: AnyRouter) =>
  router.matchRoutes(router.latestLocation).some((m) => m.routeId === "/_authenticated");

const destinoAtual = (router: AnyRouter) =>
  router.latestLocation.pathname + router.latestLocation.searchStr;

/**
 * Página da área logada aberta sem sessão: vai ao login e guarda o endereço.
 *
 * O layout remonta a cada troca de endereço, e continua na tela enquanto o destino
 * carrega. Por isso vale o endereço para onde o roteador está indo, e não o do layout: sem
 * isso, em rede lenta, quem já vai ao login ganharia `/login` como destino, e quem acabou
 * de sair da conta seria puxado de volta.
 */
export async function irAoLoginSemSessao(router: AnyRouter, ativo = () => true): Promise<void> {
  let sessao;
  try {
    sessao = await ensureSessaoLoaded();
  } catch {
    return; // Sem resposta não é "sem sessão": o layout mostra o erro.
  }
  if (sessao || !ativo() || !indoParaAreaLogada(router)) return;
  await router.navigate({
    to: "/login",
    search: { next: destinoAtual(router) },
    replace: true,
  });
}

/** Termos novos: pede o aceite, menos a quem já está saindo da área logada. */
export async function irAoAceite(router: AnyRouter): Promise<void> {
  if (!indoParaAreaLogada(router)) return;
  await router.navigate({
    to: "/aceite",
    search: { next: destinoAtual(router) },
    replace: true,
  });
}

/** O botão que tinha o foco sumiu: leva ao conteúdo, em vez de voltar ao início da página. */
export function focarConteudo(): void {
  document.getElementById("main-content")?.focus({ preventScroll: true });
}
