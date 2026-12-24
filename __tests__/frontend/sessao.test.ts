import { afterEach, describe, expect, it, vi } from "vitest";

import { organizationRegistrationSchema } from "@/lib/schemas/perfil";
import {
  ensureSessaoLoaded,
  getSessao,
  login,
  logout,
  sessaoIndisponivel,
} from "../../frontend/src/lib/data/sessao";
import { cadastroOrganizacaoSchema } from "../../frontend/src/lib/schemas/cadastro";
import { numeroOpcional } from "../../frontend/src/lib/schemas/common";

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

  it("só o 403 diz que a conta está desativada", async () => {
    sessaoResponde(403);
    await expect(login("a@example.com", "x")).rejects.toThrow("Conta desativada");
    sessaoResponde(401);
    await expect(login("a@example.com", "x")).rejects.toThrow("Tente de novo");
    expect(getSessao()).toBeNull();
    expect(sessaoIndisponivel()).toBe(false);
  });
});

describe("cadastro de organização", () => {
  it("aceita capacidade em branco, na tela e no servidor", () => {
    expect(["", null, undefined].map(numeroOpcional)).toEqual([undefined, undefined, undefined]);
    expect([numeroOpcional("0"), numeroOpcional("12")]).toEqual([0, 12]);
    const { senha, ...dados } = cadastroOrganizacaoSchema.parse({
      email: "ong@example.com",
      senha: "ficticia-1",
      razaoSocial: "Patas de Teste",
      cnpj: "04.252.011/0001-10",
      telefone: "(24) 99999-1234",
      endereco: "Rua de Teste, 1",
      cep: "27200-000",
      responsavelNome: "Pessoa de Teste",
      capacidadeMaxima: numeroOpcional(""),
    });
    // O JSON do pedido deixa de fora o campo indefinido.
    const corpo = JSON.parse(JSON.stringify({ ...dados, password: senha }));
    expect(corpo).not.toHaveProperty("capacidadeMaxima");
    expect(organizationRegistrationSchema.safeParse(corpo).success).toBe(true);
  });
});
