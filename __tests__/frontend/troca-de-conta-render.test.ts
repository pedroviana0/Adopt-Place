import { createElement } from "../../frontend/node_modules/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationBell } from "../../frontend/src/components/app/NotificationBell";
import { devePedirAceite } from "../../frontend/src/lib/data/conta";
import { getSessao, logout, revalidarSessao } from "../../frontend/src/lib/data/sessao";
import { montar, navegadorMinimo } from "../../frontend/src/lib/montar-de-teste";
import { vigiarSessao } from "../../frontend/src/lib/vigiar-sessao";
import { Route as Animal } from "../../frontend/src/routes/animais.$animalId";
import { Route as Login } from "../../frontend/src/routes/login";
import { Route as Adotante } from "../../frontend/src/routes/adotantes.$adotanteId";

// Página pública já aberta nesta aba, e a saída ou a troca de conta feita em outra.
describe("conta trocada em outra aba, com a página montada", () => {
  let conta: string | null;
  let aceitePendente = false;
  let limpar: () => Promise<void> | void = () => {};
  let outraAba: BroadcastChannel;

  const resposta = (url: string) => {
    if (url === "/api/session") {
      if (!conta) return { status: 401, corpo: {} };
      const user = { id: conta, email: `${conta}@example.com`, tipoPerfil: "ADOTANTE", ativo: true, aceitePendente };
      return { status: 200, corpo: { user, expires: "x" } };
    }
    if (url.startsWith("/api/auth/")) {
      return { status: 200, corpo: { csrfToken: "x", url: "http://localhost/" } };
    }
    if (url.startsWith("/api/perfis/adotante/")) {
      const base = { id: "x", nome: "Pessoa", municipio: "Volta Redonda", uf: "RJ" };
      if (conta !== "a") return { status: 200, corpo: { profile: { ...base, access: "PUBLIC" } } };
      const enderecoAnalise = { endereco: "Rua de Teste, 1", cep: null, cidade: "Volta Redonda", estado: "RJ" };
      return {
        status: 200,
        corpo: { profile: { ...base, access: "RESTRICTED", acesso: "COMPLETO", triagemConcluida: true, triagem: {}, enderecoAnalise } },
      };
    }
    if (url === "/api/animais/x") {
      const vazios = { fotos: [], resumoSaude: [], tags: [], relacionados: [] };
      return { status: 200, corpo: { id: "x", nome: "Luke", porte: "P", sexo: "M", status: "DISPONIVEL", especie: "Cachorro", ...vazios } };
    }
    if (url === "/api/favoritos") {
      return { status: 200, corpo: { favorites: conta === "a" ? [{ animalId: "x" }] : [] } };
    }
    if (url === "/api/notificacoes") {
      return { status: 200, corpo: { notifications: [], unread: conta === "a" ? 7 : 0 } };
    }
    return { status: 404, corpo: {} };
  };

  beforeEach(async () => {
    conta = "a";
    aceitePendente = false;
    for (const [nome, valor] of Object.entries(navegadorMinimo())) vi.stubGlobal(nome, valor);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const { status, corpo } = resposta(url);
        return new Response(JSON.stringify(corpo), { status });
      }),
    );
    outraAba = new BroadcastChannel("sessao");
    await revalidarSessao();
  });
  afterEach(async () => {
    await limpar();
    outraAba.close();
    vi.unstubAllGlobals();
  });

  async function abrir(...args: Parameters<typeof montar>) {
    const tela = await montar(...args);
    const parar = vigiarSessao(tela.router, tela.client);
    limpar = () => {
      parar();
      return tela.desmontar();
    };
    return tela;
  }
  async function trocarEmOutraAba(nova: string | null) {
    conta = nova;
    outraAba.postMessage(null);
    await vi.waitFor(() => expect(getSessao()?.usuarioId ?? null).toBe(nova));
  }

  it.each([["saída", null], ["troca", "b"]])("perfil do adotante, %s: o restrito some", async (_n, nova) => {
    const usarParametros = vi.spyOn(Adotante, "useParams").mockReturnValue({ adotanteId: "x" } as never);
    const tela = await abrir(Adotante.options.component!, "/adotantes/$adotanteId", "/adotantes/x");
    await vi.waitFor(() => expect(tela.texto()).toContain("Rua de Teste, 1"));
    await trocarEmOutraAba(nova);
    await vi.waitFor(() => expect(tela.texto()).toContain("Só o básico é público"));
    expect(tela.texto()).not.toContain("Rua de Teste, 1");
    usarParametros.mockRestore();
  });

  it.each([["saída", null], ["troca", "b"]])("detalhe do animal, %s: o favorito da conta anterior some", async (_n, nova) => {
    const usarParametros = vi.spyOn(Animal, "useParams").mockReturnValue({ animalId: "x" } as never);
    const tela = await abrir(Animal.options.component!, "/animais/$animalId", "/animais/x");
    await vi.waitFor(() => expect(tela.texto()).toContain("Favoritado"));
    await trocarEmOutraAba(nova);
    await vi.waitFor(() => expect(tela.texto()).toContain("Favoritar"));
    expect(tela.texto()).not.toContain("Favoritado");
    usarParametros.mockRestore();
  });

  it.each([[true, "/aceite"], [false, "/dashboard"]])(
    "sair e entrar com a mesma conta, aceite pendente %s: o login leva a %s",
    async (pendente, destino) => {
      const usarBusca = vi.spyOn(Login, "useSearch").mockReturnValue({ next: "/dashboard" } as never);
      const tela = await abrir(Login.options.component!, "/login", "/login?next=/dashboard");
      await vi.waitFor(() => expect(tela.texto()).toContain("Entrar na sua conta"));
      if (pendente) {
        aceitePendente = true;
        await revalidarSessao();
        expect(devePedirAceite(getSessao()!)).toBe(false);
      }
      await logout();
      await tela.enviar({ email: "a@example.com", senha: "ficticia-1" });
      await vi.waitFor(() => expect(tela.router.latestLocation.pathname).toBe(destino));
      usarBusca.mockRestore();
    },
  );

  it("sino: a contagem da conta anterior some", async () => {
    const tela = await abrir(() => createElement(NotificationBell), "/", "/");
    await vi.waitFor(() => expect(tela.texto()).toContain("7"));
    await trocarEmOutraAba("b");
    await vi.waitFor(() => expect(tela.texto()).not.toContain("7"));
  });
});
