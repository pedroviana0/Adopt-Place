// Apoio dos testes de tela em __tests__/frontend; o site não importa este arquivo.
// Fica aqui, e não junto dos testes, para importar React, router e query pelo nome
// público e receber as mesmas cópias que as telas usam.
import { createElement, type ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
  type AnyRoute,
  type AnyRouter,
} from "@tanstack/react-router";

async function desenhar(router: AnyRouter, client: QueryClient) {
  await router.load();
  return renderToString(
    createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })),
  );
}

/** Desenha um componente solto, com router e query em volta. */
export function renderComponente<P extends object>(component: ComponentType<P>, props: P) {
  const raiz = createRootRoute({ component: () => createElement(component, props) });
  return desenhar(
    createRouter({ routeTree: raiz, history: createMemoryHistory() }),
    new QueryClient(),
  );
}

/** Desenha a tela de uma rota, com a consulta dela já respondida. */
export async function renderRota(
  rota: AnyRoute,
  path: string,
  url: string,
  queryKey: (string | null)[],
  queryFn: () => Promise<unknown>,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, staleTime: Infinity } },
  });
  await client.prefetchQuery({ queryKey, queryFn });
  const raiz = createRootRoute();
  // `id` é o caminho aqui, porque a rota não passou pelo gerador.
  const tela = rota.update({ id: path, path, getParentRoute: () => raiz } as never);
  return desenhar(
    createRouter({
      routeTree: raiz.addChildren([tela]),
      history: createMemoryHistory({ initialEntries: [url] }),
    }),
    client,
  );
}
