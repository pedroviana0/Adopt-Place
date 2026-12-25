import { afterEach, describe, expect, it, vi } from "vitest";

import { organizationRegistrationSchema } from "@/lib/schemas/perfil";
import {
  contaDesativada,
  ensureSessaoLoaded,
  getSessao,
  login,
  logout,
  sessaoIndisponivel,
} from "../../frontend/src/lib/data/sessao";
import { destinoDoAceite, destinoDoLogin } from "../../frontend/src/lib/caminho-interno";
import { apiRequest } from "../../frontend/src/lib/data/api";
import { cadastrarOrganizacao, contaFoiCriada, fetchPerfil } from "../../frontend/src/lib/data/usuarios";
import { ACEITES_VAZIOS, cadastroOrganizacaoSchema } from "../../frontend/src/lib/schemas/cadastro";
import { numeroOpcional } from "../../frontend/src/lib/schemas/common";

const VERSOES = { termos: "2026-12-01", privacidade: "2026-12-01" };
const SESSAO = {
  user: { id: "u1", email: "a@example.com", tipoPerfil: "ADOTANTE", ativo: true },
  expires: "x",
};

afterEach(() => vi.unstubAllGlobals());

// O login sempre passa; o que muda é a leitura da sessão. Status 0 é falha de rede.
function sessaoResponde(status: number, corpo: unknown = {}) {
  vi.stubGlobal("window", { location: { origin: "http://localhost" } });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url !== "/api/session") {
        return new Response(JSON.stringify({ csrfToken: "x", url: "http://localhost/" }));
      }
      if (status === 0) throw new TypeError("rede");
      if (corpo === "html") return new Response("<html>manutenção</html>", { status });
      return new Response(JSON.stringify(corpo), { status });
    }),
  );
}

describe("leitura da sessão", () => {
  it.each([500, 502, 0])("falha %s não vira 'sem sessão' e aceita nova tentativa", async (status) => {
    sessaoResponde(status);
    await logout();
    await expect(login("a@example.com", "x")).rejects.toThrow("Tente de novo");
    await expect(ensureSessaoLoaded()).rejects.toThrow("Tente de novo");
    expect(sessaoIndisponivel()).toBe(true);
    sessaoResponde(200, SESSAO);
    expect((await ensureSessaoLoaded())?.usuarioId).toBe("u1");
    expect(sessaoIndisponivel()).toBe(false);
  });

  it("resposta 200 que não é JSON também é falha, e não 'sem sessão'", async () => {
    sessaoResponde(200, "html");
    await logout();
    await expect(login("a@example.com", "x")).rejects.toThrow("Tente de novo");
    expect(sessaoIndisponivel()).toBe(true);
  });

  it("entrar com outra conta e falhar não deixa a anterior na tela", async () => {
    sessaoResponde(200, SESSAO);
    await login("a@example.com", "x");
    expect(getSessao()?.usuarioId).toBe("u1");
    sessaoResponde(500);
    await expect(login("b@example.com", "x")).rejects.toThrow("Tente de novo");
    expect(getSessao()).toBeNull();
    expect(sessaoIndisponivel()).toBe(true);
  });

  it("só o 403 diz que a conta está desativada", async () => {
    sessaoResponde(403);
    await expect(login("a@example.com", "x")).rejects.toMatchObject({ code: "ACCOUNT_DISABLED" });
    sessaoResponde(401);
    await expect(login("a@example.com", "x")).rejects.toThrow("Tente de novo");
    expect(getSessao()).toBeNull();
    expect(sessaoIndisponivel()).toBe(false);
  });
});

describe("conta desativada", () => {
  const entrar = (code: string) => {
    vi.stubGlobal("window", { location: { origin: "http://localhost" } });
    const url = `http://localhost/login?error=CredentialsSignin&code=${code}`;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ csrfToken: "x", url }))));
    return login("a@example.com", "x").catch((erro: unknown) => erro);
  };

  it("vem do código do servidor, e o resto continua credencial inválida", async () => {
    expect(contaDesativada(await entrar("ACCOUNT_DISABLED"))).toBe(true);
    const outra = await entrar("credentials");
    expect(contaDesativada(outra)).toBe(false);
    expect((outra as Error).message).toBe("E-mail ou senha inválidos");
  });

  it("no meio do uso, não manda procurar um administrador", async () => {
    const error = { code: "INACTIVE_ACCOUNT", message: "Entre em contato com o administrador" };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error }), { status: 403 })));
    await expect(apiRequest("/api/x")).rejects.toThrow("Esta conta está desativada.");
    await expect(fetchPerfil()).rejects.toThrow("Esta conta está desativada.");
  });
});

describe("destino depois do aceite", () => {
  it.each([
    ["/dashboard?a=1", "/dashboard?a=1"],
    ["/aceite", "/"],
    ["/aceite/", "/"],
    ["/aceite?next=%2Fdashboard", "/dashboard"],
    ["/aceite?next=%2Faceite", "/"],
    ["//fora.example", "/"],
    ["/aceite?next=https%3A%2F%2Ffora.example", "/"],
    [undefined, "/"],
  ])("%j leva a %s", (next, destino) => expect(destinoDoAceite(next)).toBe(destino));
});

describe("destino depois do login", () => {
  it.each([
    "/dashboard",
    "/dashboard/animais?status=ADOTADO&tratamento=1",
    "/logins",
    "/animais/login",
  ])("aceita %s", (destino) => expect(destinoDoLogin(destino)).toBe(destino));

  it.each([
    undefined,
    7,
    "",
    "dashboard",
    "https://fora.example",
    "//fora.example",
    "/\\fora.example",
    "/a\\b",
    "/\t/fora.example",
    "/login",
    "/login/",
    "/LOGIN",
    "/%6Cogin",
    "/x/../login",
    "/login?next=/login",
    "/%",
  ])("recusa %j", (destino) => expect(destinoDoLogin(destino)).toBe("/"));
});

describe("cadastro de organização", () => {
  it("conta criada sem conseguir entrar diz isso, e não 'tente de novo'", async () => {
    sessaoResponde(500);
    const erro = await cadastrarOrganizacao({ email: "o@example.com", senha: "x" } as never, VERSOES).catch(
      (e: unknown) => e,
    );
    expect(contaFoiCriada(erro)).toBe(true);
    expect((erro as Error).message).toContain("Sua conta foi criada");
  });

  it("aceita capacidade em branco, na tela e no servidor", () => {
    expect(["", " ", null].map(numeroOpcional)).toEqual([undefined, undefined, undefined]);
    expect([numeroOpcional("0"), numeroOpcional("12")]).toEqual([0, 12]);
    const { senha, ...dados } = cadastroOrganizacaoSchema.parse({
      email: "ong@example.com",
      senha: "ficticia-1",
      razaoSocial: "Patas de Teste",
      semCnpj: false,
      cnpj: "04.252.011/0001-10",
      telefone: "(24) 99999-1234",
      endereco: "Rua de Teste, 1",
      cep: "27200-000",
      responsavelNome: "Pessoa de Teste",
      capacidadeMaxima: numeroOpcional(""),
      ...Object.fromEntries(Object.keys(ACEITES_VAZIOS).map((campo) => [campo, true])),
    });
    // O JSON do pedido deixa de fora o campo indefinido.
    const corpo = JSON.parse(JSON.stringify({ ...dados, versaoTermos: VERSOES.termos, versaoPrivacidade: VERSOES.privacidade, password: senha }));
    expect(corpo).not.toHaveProperty("capacidadeMaxima");
    expect(organizationRegistrationSchema.safeParse(corpo).success).toBe(true);
  });
});
