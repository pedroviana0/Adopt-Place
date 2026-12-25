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
  sessao: null as { tipoPerfil: string } | null,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  forms: [] as any[],
}));

// O desenho no servidor nunca vê a falha, que só existe no navegador: aqui ela é ligada à mão.
vi.mock("../../frontend/src/lib/data/hooks", () => ({
  useSessao: () => estado.sessao,
  useSessaoIndisponivel: () => estado.indisponivel,
}));
// O formulário da tela, com o registro que ela faz de cada campo.
vi.mock("../../frontend/node_modules/react-hook-form/dist/index.esm.mjs", async (importar) => {
  const original = await importar<{ useForm: (o: unknown) => unknown }>();
  return {
    ...original,
    useForm: (o: unknown) => {
      const form = original.useForm(o);
      estado.forms.push(form);
      return form;
    },
  };
});

import { FaixaConta } from "../../frontend/src/components/app/conta/FaixaConta";
import { logout } from "../../frontend/src/lib/data/sessao";
import { irAoAceite, irAoLoginSemSessao } from "../../frontend/src/lib/ir-ao-login";
import { Route as Layout } from "../../frontend/src/routes/_authenticated";
import { Route as Perfil } from "../../frontend/src/routes/_authenticated.dashboard.perfil";
import { Route as Organizacao } from "../../frontend/src/routes/cadastro.organizacao";

// Mesmo desenho das rotas do site. `/login` e o início demoram, como em rede lenta.
// No Vitest não há `document`, e o roteador se acha no servidor, onde `navigate` não faz
// nada: os testes de navegação dizem que é o navegador.
function site(url: string, isServer = false) {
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
    isServer,
  });
}

const desenhar = async (url: string) => {
  const router = site(url, true);
  await router.load();
  return renderToString(createElement(RouterProvider, { router } as never));
};

beforeEach(async () => {
  estado.indisponivel = true;
  estado.sessao = null;
  estado.forms = [];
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

describe("capacidade de animais", () => {
  const INTEIRO = "Informe um número inteiro.";

  it.each([
    ["cadastro da organização", Organizacao, "capacidadeMaxima", null, undefined],
    ["perfil da organização", Perfil, "capacidadeMaxima", "ORGANIZACAO", null],
    ["perfil do acolhedor", Perfil, "capacidadeAtual", "ACOLHEDOR", 0],
  ])("%s: só dígitos, sem cortar nem trocar o número", async (_nome, rota, campo, perfil, vazio) => {
    const { QueryClient, QueryClientProvider } = await import(
      "../../frontend/node_modules/@tanstack/react-query/build/modern/index.js"
    );
    const client = new QueryClient();
    if (perfil) {
      estado.sessao = { tipoPerfil: perfil };
      client.setQueryData(["perfil"], { tipoPerfil: perfil, email: "o@example.com" });
    }
    const raiz = createRootRoute({ component: rota.options.component });
    const router = createRouter({ routeTree: raiz, history: createMemoryHistory() });
    await router.load();
    const html = renderToString(
      createElement(
        QueryClientProvider,
        { client } as never,
        createElement(RouterProvider, { router } as never),
      ),
    );
    // type="number" devolve vazio para texto inválido, e o erro passaria por "em branco";
    // maxLength cortaria "10.000" sem avisar.
    const input = html.match(new RegExp(`<input[^>]*id="${campo}"[^>]*>`))?.[0];
    expect(input).toContain('inputMode="numeric"');
    expect(input).not.toMatch(/type="number"|maxlength/i);

    const form = estado.forms.find((f) => f.control._fields[campo]);
    // A conversão é a que a tela registrou no campo.
    const digitar = async (value: string) => {
      form.setValue(campo, value);
      await form.trigger(campo);
      return [form.control._fields[campo]._f.setValueAs(value), form.getFieldState(campo).error?.message];
    };
    expect(await digitar("")).toEqual([vazio, undefined]);
    expect(await digitar("12")).toEqual([12, undefined]);
    expect(await digitar("10000")).toEqual([10000, undefined]);
    expect((await digitar("10001"))[1]).toBe("Informe no máximo 10.000.");
    for (const invalido of ["1.000", "10.000", "1,5", "1e3", "-1", "abc"]) {
      expect((await digitar(invalido))[1], invalido).toBe(INTEIRO);
    }
  });
});
