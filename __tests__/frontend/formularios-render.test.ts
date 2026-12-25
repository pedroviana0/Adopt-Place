import { readdirSync, readFileSync } from "node:fs";
import { QueryClient } from "../../frontend/node_modules/@tanstack/react-query/build/modern/index.js";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "../../frontend/node_modules/@tanstack/react-router/dist/esm/index.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "../../frontend/src/lib/data/api";
import {
  getSessao,
  login,
  logout,
  refreshSessao,
  revalidarSessao,
} from "../../frontend/src/lib/data/sessao";
import { fetchPerfil } from "../../frontend/src/lib/data/usuarios";
import { vigiarSessao } from "../../frontend/src/lib/vigiar-sessao";

describe("formulários", () => {
  it("todo formulário envia por POST, menos a busca pública", () => {
    const raiz = "frontend/src";
    const semPost = readdirSync(raiz, { recursive: true, encoding: "utf8" })
      .filter((nome) => nome.endsWith(".tsx"))
      .filter((nome) => {
        const abertos = readFileSync(`${raiz}/${nome}`, "utf8").match(/<form\b[^>]*/g) ?? [];
        return abertos.some((form) => !form.includes('method="post"'));
      })
      .map((nome) => nome.replace(/\\/g, "/"));
    expect(semPost).toEqual(["routes/busca.tsx"]);
  });
});

describe("dados de cada conta", () => {
  let conta: string | null = "a";
  let parar = () => {};
  let client: QueryClient;
  let router: ReturnType<typeof criarRouter>;
  let documento: EventTarget & { visibilityState: string };

  function criarRouter() {
    const raiz = createRootRoute();
    const area = createRoute({ id: "_authenticated", getParentRoute: () => raiz });
    const perfil = createRoute({ path: "/dashboard/perfil", getParentRoute: () => area });
    const inicio = createRoute({ path: "/", getParentRoute: () => raiz });
    const entrar = createRoute({ path: "/login", getParentRoute: () => raiz });
    return createRouter({
      routeTree: raiz.addChildren([area.addChildren([perfil]), inicio, entrar]),
      history: createMemoryHistory({ initialEntries: ["/dashboard/perfil"] }),
      isServer: false,
    });
  }

  beforeEach(async () => {
    conta = "a";
    documento = Object.assign(new EventTarget(), { visibilityState: "visible" });
    vi.stubGlobal("document", documento);
    // O roteador "do navegador" procura por self.
    vi.stubGlobal("self", globalThis);
    vi.stubGlobal("window", { location: { origin: "http://localhost" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.startsWith("/api/auth")) {
          return new Response(JSON.stringify({ csrfToken: "x", url: "http://localhost/" }));
        }
        if (!conta) return new Response("{}", { status: 401 });
        const user = { id: conta, email: `${conta}@example.com`, tipoPerfil: "ORGANIZACAO", ativo: true };
        return new Response(JSON.stringify({ user, expires: "x" }));
      }),
    );
    client = new QueryClient();
    router = criarRouter();
    await router.load();
    await refreshSessao();
    parar = vigiarSessao(router, client);
    client.setQueryData(["perfil"], "de A");
    client.setQueryData(["favoritos"], "de A");
  });
  afterEach(() => {
    parar();
    vi.unstubAllGlobals();
  });
  const guardados = () => client.getQueryCache().getAll().length;

  it("sair apaga o que foi consultado", async () => {
    await logout();
    expect(guardados()).toBe(0);
    // Quem saiu por vontade própria escolhe para onde ir.
    expect(router.latestLocation.pathname).toBe("/dashboard/perfil");
  });

  it("entrar com outra conta sem sair antes também apaga", async () => {
    conta = "b";
    await login("b@example.com", "x");
    expect(guardados()).toBe(0);
  });

  it("na mesma conta, nada é apagado", async () => {
    await revalidarSessao();
    documento.dispatchEvent(new Event("visibilitychange"));
    await login("a@example.com", "x");
    expect(guardados()).toBe(2);
  });

  it("falha do servidor ao reler não derruba a conta nem apaga", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    await revalidarSessao();
    expect(getSessao()?.usuarioId).toBe("a");
    expect(guardados()).toBe(2);
  });

  it.each([
    ["apiRequest", () => apiRequest("/api/favoritos")],
    ["fetchPerfil", () => fetchPerfil()],
  ])("401 em %s: apaga e leva ao login, com o endereço guardado", async (_nome, pedir) => {
    conta = null;
    await expect(pedir()).rejects.toThrow();
    await vi.waitFor(() => expect(router.latestLocation.pathname).toBe("/login"));
    expect(router.latestLocation.search).toEqual({ next: "/dashboard/perfil" });
    expect(getSessao()).toBeNull();
    expect(guardados()).toBe(0);
  });

  it("outra aba trocou de conta: esta passa para a nova e apaga a anterior", async () => {
    const outraAba = new BroadcastChannel("sessao");
    conta = "b";
    outraAba.postMessage(null);
    await vi.waitFor(() => expect(getSessao()?.usuarioId).toBe("b"));
    expect(guardados()).toBe(0);
    outraAba.close();
  });

  it("entrar e sair avisam as outras abas", async () => {
    const outraAba = new BroadcastChannel("sessao");
    const avisos = vi.fn();
    outraAba.onmessage = avisos;
    await login("a@example.com", "x");
    await logout();
    await vi.waitFor(() => expect(avisos).toHaveBeenCalledTimes(2));
    outraAba.close();
  });

  it("de volta à aba, confere a conta mesmo sem aviso", async () => {
    conta = "b";
    documento.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(getSessao()?.usuarioId).toBe("b"));
    expect(guardados()).toBe(0);
  });

  it("leitura antiga que chega atrasada não desfaz a saída", async () => {
    const normal = vi.mocked(fetch).getMockImplementation()!;
    const respostaDeA = await normal("/api/session");
    let entregar = () => {};
    vi.mocked(fetch).mockReturnValueOnce(
      new Promise((ok) => {
        entregar = () => ok(respostaDeA);
      }),
    );
    const atrasada = revalidarSessao();
    await logout();
    entregar();
    await atrasada;
    expect(getSessao()).toBeNull();
  });
});
