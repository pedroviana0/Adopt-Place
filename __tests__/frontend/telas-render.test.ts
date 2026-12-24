// React, router e query do próprio frontend: ver a nota em dashboard-render.test.ts.
import { createElement } from "../../frontend/node_modules/react";
import { renderToString } from "../../frontend/node_modules/react-dom/server";
// A entrada ESM, a mesma que as telas usam: pela pasta viria a cópia CJS, com outro contexto.
import {
  QueryClient,
  QueryClientProvider,
} from "../../frontend/node_modules/@tanstack/react-query/build/modern/index.js";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "../../frontend/node_modules/@tanstack/react-router/dist/esm/index.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchPublicAnimal } from "../../frontend/src/lib/data/animais";
import { fetchSolicitacoesGerenciadas } from "../../frontend/src/lib/data/solicitacoes";
import { Route as AnimalRoute } from "../../frontend/src/routes/animais.$animalId";
import { Route as SolicitacoesRoute } from "../../frontend/src/routes/_authenticated.dashboard.solicitacoes.index";

const ANIMAL = {
  id: "a1",
  nome: "Luke",
  porte: "P",
  sexo: "M",
  cor: "Branco",
  idadeEstimada: "5 anos",
  castrado: true,
  descricao: null,
  status: "DISPONIVEL",
  criadoEm: "2026-12-01T12:00:00.000Z",
  especie: "Cachorro",
  raca: null,
  fotos: [],
  resumoSaude: [],
  responsavel: null,
  responsavelId: null,
  responsavelTipo: null,
  cidade: null,
  tags: [],
  relacionados: [],
};

afterEach(() => vi.unstubAllGlobals());

function responder(status: number, corpo: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(corpo), { status })),
  );
}

// Monta a tela da rota num router em memória, com a consulta já respondida.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function render(
  rota: any,
  path: string,
  url: string,
  queryKey: string[],
  queryFn: () => Promise<unknown>,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, staleTime: Infinity } },
  });
  await client.prefetchQuery({ queryKey, queryFn });
  const root = createRootRoute();
  const tela = rota.update({ id: path, path, getParentRoute: () => root });
  const router = createRouter({
    routeTree: root.addChildren([tela]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  await router.load();
  return renderToString(
    createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })),
  );
}

const animal = (status: number, corpo: unknown) => {
  responder(status, corpo);
  return render(AnimalRoute, "/animais/$animalId", "/animais/a1", ["animal", "a1"], () =>
    fetchPublicAnimal("a1"),
  );
};

describe("página pública do animal (spec 012, C2)", () => {
  it("disponível: oferece pedir e favoritar", async () => {
    const html = await animal(200, ANIMAL);
    expect(html).toContain("Solicitar adoção");
    expect(html).toContain("Favoritar");
    expect(html).not.toContain("Já foi adotado");
  });

  it("adotado: avisa, não oferece pedir nem favoritar e leva à vitrine", async () => {
    const html = await animal(200, { ...ANIMAL, status: "ADOTADO" });
    expect(html).toContain("Já foi adotado");
    expect(html).toMatch(/href="\/vitrine"[^>]*>Ver outros animais/);
    expect(html).not.toContain("Solicitar adoção");
    expect(html).not.toContain("Favoritar");
  });

  it("em processo de adoção: não oferece pedir", async () => {
    const html = await animal(200, { ...ANIMAL, status: "EM_PROCESSO_ADOCAO" });
    expect(html).toContain("Luke");
    expect(html).not.toContain("Solicitar adoção");
    expect(html).not.toContain("Já foi adotado");
  });

  it("404: diz que não encontrou e leva à vitrine", async () => {
    const html = await animal(404, { error: { code: "NOT_FOUND", message: "x" } });
    expect(html).toContain("Animal não encontrado");
    expect(html).toContain("não está anunciado no momento");
    expect(html).toContain('href="/vitrine"');
    expect(html).not.toContain("Tentar de novo");
  });

  it("500: oferece nova tentativa e não diz que o animal não existe", async () => {
    const html = await animal(500, {});
    expect(html).toContain("Não foi possível carregar este animal");
    expect(html).toMatch(/<button[^>]*>Tentar de novo/);
    expect(html).not.toContain("Animal não encontrado");
  });

  it("a descrição da página serve para qualquer status", async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { meta } = await (AnimalRoute.options as any).head();
    expect(JSON.stringify(meta)).not.toMatch(/disponível/i);
  });
});

describe("lista de solicitações do painel", () => {
  it("o nome do animal abre a ficha da gestão, não a página pública", async () => {
    responder(200, {
      requests: [
        {
          id: "s1",
          status: "EM_ANALISE",
          dataSolicitacao: "2026-12-01T12:00:00.000Z",
          dataAtualizacao: "2026-12-01T12:00:00.000Z",
          animal: { id: "a1", nome: "Luke" },
          adotante: { nomeCompleto: "Adotante de Teste" },
        },
      ],
    });
    const path = "/dashboard/solicitacoes";
    const html = await render(SolicitacoesRoute, path, path, ["solicitacoes-gerenciadas"], () =>
      fetchSolicitacoesGerenciadas(),
    );
    expect(html).toMatch(/href="\/dashboard\/animais\/a1"[^>]*>Luke/);
    expect(html).not.toContain('href="/animais/a1"');
  });
});
