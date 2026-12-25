// React, router e query do próprio frontend: ver a nota em dashboard-render.test.ts.
import { createElement } from "../../frontend/node_modules/react";
import { renderToString } from "../../frontend/node_modules/react-dom/server";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "../../frontend/node_modules/@tanstack/react-router/dist/esm/index.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  indisponivel: true,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: null as any,
}));

// O desenho no servidor nunca vê a falha, que só existe no navegador: aqui ela é ligada à mão.
vi.mock("../../frontend/src/lib/data/hooks", () => ({
  useSessao: () => null,
  useSessaoIndisponivel: () => estado.indisponivel,
}));
// O formulário da tela, com o registro que ela faz de cada campo.
vi.mock("../../frontend/node_modules/react-hook-form/dist/index.esm.mjs", async (importar) => {
  const original = await importar<{ useForm: (o: unknown) => unknown }>();
  return { ...original, useForm: (o: unknown) => (estado.form = original.useForm(o)) };
});

import { FaixaConta } from "../../frontend/src/components/app/conta/FaixaConta";
import { logout } from "../../frontend/src/lib/data/sessao";
import { irAoAceite, irAoLoginSemSessao } from "../../frontend/src/lib/ir-ao-login";
import { Route as Layout } from "../../frontend/src/routes/_authenticated";
import { Route as Organizacao } from "../../frontend/src/routes/cadastro.organizacao";

// Mesmo desenho das rotas do site. `/login` e o início demoram, como em rede lenta.
function site(url: string) {
  const lento = () => new Promise<void>((pronto) => setTimeout(pronto, 300));
  const raiz = createRootRoute({
    component: () => [
      createElement(FaixaConta, { key: "aviso" }),
      createElement(Outlet, { key: "tela" }),
    ],
  });
  const area = createRoute({
    id: "_authenticated",
    getParentRoute: () => raiz,
    component: Layout.options.component,
  });
  const painel = createRoute({ path: "/dashboard", getParentRoute: () => area });
  const aceite = createRoute({ path: "/aceite", getParentRoute: () => area });
  const inicio = createRoute({ path: "/", getParentRoute: () => raiz, loader: lento });
  const login = createRoute({ path: "/login", getParentRoute: () => raiz, loader: lento });
  return createRouter({
    routeTree: raiz.addChildren([area.addChildren([painel, aceite]), inicio, login]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
}

const desenhar = async (url: string) => {
  const router = site(url);
  await router.load();
  return renderToString(createElement(RouterProvider, { router } as never));
};

beforeEach(async () => {
  estado.indisponivel = true;
  vi.stubGlobal("window", { location: { origin: "http://localhost" } });
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
  await logout();
});
afterEach(() => vi.unstubAllGlobals());

describe("página da área logada sem sessão", () => {
  it("vai ao login e guarda o endereço com os parâmetros", async () => {
    const router = site("/dashboard?status=ADOTADO");
    await router.load();
    await irAoLoginSemSessao(router);
    expect(router.latestLocation.pathname).toBe("/login");
    expect(router.latestLocation.search).toEqual({ next: "/dashboard?status=ADOTADO" });
  });

  it("rede lenta: o layout remonta a caminho do login e não troca o destino", async () => {
    const router = site("/dashboard");
    await router.load();
    const primeira = irAoLoginSemSessao(router);
    await vi.waitFor(() => expect(router.latestLocation.pathname).toBe("/login"), { interval: 5 });
    // O login ainda carrega: é neste intervalo que o layout remonta.
    expect(router.state.matches.some((m) => m.routeId === "/_authenticated")).toBe(true);
    await Promise.all([primeira, irAoLoginSemSessao(router)]);
    expect(router.latestLocation.search).toEqual({ next: "/dashboard" });
  });

  it("rede lenta: quem saiu da conta segue para o início", async () => {
    const router = site("/dashboard");
    await router.load();
    const saida = router.navigate({ to: "/" });
    await vi.waitFor(() => expect(router.latestLocation.pathname).toBe("/"), { interval: 5 });
    await Promise.all([saida, irAoLoginSemSessao(router)]);
    expect(router.latestLocation.pathname).toBe("/");
  });

  it("layout já desmontado não navega", async () => {
    const router = site("/dashboard");
    await router.load();
    await irAoLoginSemSessao(router, () => false);
    expect(router.latestLocation.pathname).toBe("/dashboard");
  });
});

describe("aceite dos termos novos", () => {
  it("guarda o endereço, e não puxa de volta quem está saindo da área logada", async () => {
    const router = site("/dashboard?status=ADOTADO");
    await router.load();
    const saida = router.navigate({ to: "/" });
    await vi.waitFor(() => expect(router.latestLocation.pathname).toBe("/"), { interval: 5 });
    await Promise.all([saida, irAoAceite(router)]);
    expect(router.latestLocation.pathname).toBe("/");

    await router.navigate({ to: "/dashboard", search: { status: "ADOTADO" } });
    await irAoAceite(router);
    expect(router.latestLocation.pathname).toBe("/aceite");
    expect(router.latestLocation.search).toEqual({ next: "/dashboard?status=ADOTADO" });
  });
});

describe("falha ao ler a sessão", () => {
  it("página pública mostra a faixa, numa região que é anunciada", async () => {
    const html = await desenhar("/");
    expect(html).toMatch(/role="status">.*Conta sem resposta.*Tentar de novo/s);
    estado.indisponivel = false;
    const semFalha = await desenhar("/");
    expect(semFalha).toContain('role="status"');
    expect(semFalha).not.toContain("Conta sem resposta");
  });

  it("área logada mostra o próprio erro, sem a faixa", async () => {
    const html = await desenhar("/dashboard");
    expect(html).toContain("Sem resposta do servidor");
    expect(html).toContain("Tentar novamente");
    expect(html).not.toContain("Conta sem resposta");
  });
});

describe("capacidade máxima no cadastro da organização", () => {
  const erroCom = async (valor: string) => {
    estado.form.setValue("capacidadeMaxima", valor);
    await estado.form.trigger("capacidadeMaxima");
    return estado.form.getFieldState("capacidadeMaxima").error?.message;
  };

  it("em branco passa; texto e número negativo explicam o erro", async () => {
    const raiz = createRootRoute({ component: Organizacao.options.component });
    const router = createRouter({ routeTree: raiz, history: createMemoryHistory() });
    await router.load();
    const { QueryClient, QueryClientProvider } = await import(
      "../../frontend/node_modules/@tanstack/react-query/build/modern/index.js"
    );
    const html = renderToString(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() } as never,
        createElement(RouterProvider, { router } as never),
      ),
    );
    // type="number" devolve vazio para texto inválido, e o erro passaria por "em branco".
    expect(html).toMatch(/<input(?![^>]*type="number")[^>]*id="capacidadeMaxima"/);
    expect(await erroCom("")).toBeUndefined();
    expect(await erroCom("12")).toBeUndefined();
    expect(await erroCom("abc")).toBe("Informe um número inteiro.");
    expect(await erroCom("-1")).toBe("Informe zero ou mais.");
  });
});
