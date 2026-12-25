import { afterEach, describe, expect, it, vi } from "vitest";

import { caminhoInterno, destinoDoLogin } from "../../frontend/src/lib/caminho-interno";
import {
  adiarAceite,
  confirmarEmail,
  devePedirAceite,
  fetchVersoesLegais,
  pedirNovaSenha,
  perfilDaConta,
  redefinirSenha,
  reenviarConfirmacao,
  registrarAceite,
  travaDoErro,
  trocarSenha,
} from "../../frontend/src/lib/data/conta";
import {
  ensureSessaoLoaded,
  getSessao,
  login,
  logout,
  refreshSessao,
  revalidarSessao,
  sessaoIndisponivel,
} from "../../frontend/src/lib/data/sessao";
import {
  atualizarPerfil,
  cadastrarAdotante,
  cadastrarOrganizacao,
  contaFoiCriada,
} from "../../frontend/src/lib/data/usuarios";
import {
  ACEITES_VAZIOS,
  cadastroAcolhedorSchema,
  cadastroAdotanteSchema,
  cadastroOrganizacaoSchema,
  informarCnpjSchema,
  redefinirSenhaSchema,
  trocarEmailSchema,
  trocarSenhaSchema,
} from "../../frontend/src/lib/schemas/cadastro";
import { mascaraCnpj, mascaraCpf } from "../../frontend/src/lib/documento-pessoal";
import { lerToken } from "../../frontend/src/lib/token-do-link";

// Spec 013, fatia A: contratos A2 a A6, com respostas simuladas.

type Pedido = { url: string; method?: string; corpo: unknown };
let pedidos: Pedido[] = [];

function responder(status: number, corpo: unknown = {}) {
  pedidos = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const texto = typeof init?.body === "string" ? init.body : undefined;
      pedidos.push({
        url,
        method: init?.method,
        corpo: texto?.startsWith("{") ? JSON.parse(texto) : texto,
      });
      return new Response(JSON.stringify(corpo), { status });
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

const VERSOES = { termos: "t1", privacidade: "p1" };
const TOKEN = "token-ficticio";
const MARCADAS = { aceitaTermos: true, cientePrivacidade: true, maiorDeIdade: true };
const ONG = {
  email: "ong@example.com",
  senha: "ficticia-1",
  razaoSocial: "Patas de Teste",
  telefone: "(24) 99999-1234",
  endereco: "Rua de Teste, 1",
  cep: "27200-000",
  responsavelNome: "Pessoa de Teste",
  ...MARCADAS,
};
const PESSOA = {
  email: "p@example.com",
  senha: "ficticia-1",
  nomeCompleto: "Pessoa de Teste",
  cpf: "529.982.247-25",
  telefone: "(24) 99999-1234",
  endereco: "Rua de Teste, 1",
  cep: "27200-000",
};

describe("rotas da conta", () => {
  it.each([
    ["/api/legal/versoes", "GET", undefined, () => fetchVersoesLegais()],
    [
      "/api/legal/aceites",
      "POST",
      { versaoTermos: "t1", versaoPrivacidade: "p1", ...MARCADAS },
      () => registrarAceite(VERSOES),
    ],
    ["/api/conta/confirmar-email", "POST", { token: TOKEN }, () => confirmarEmail(TOKEN)],
    ["/api/conta/reenviar-confirmacao", "POST", undefined, () => reenviarConfirmacao()],
    ["/api/conta/esqueci-senha", "POST", { email: "a@b.co" }, () => pedirNovaSenha("a@b.co")],
    [
      "/api/conta/redefinir-senha",
      "POST",
      { token: TOKEN, password: "nova-senha" },
      () => redefinirSenha(TOKEN, "nova-senha"),
    ],
    [
      "/api/conta/trocar-senha",
      "POST",
      { senhaAtual: "a", novaSenha: "nova-senha" },
      () => trocarSenha("a", "nova-senha"),
    ],
  ])("%s", async (url, method, corpo, chamar) => {
    responder(200);
    await chamar();
    // A igualdade da URL também garante que o token não vai na query.
    expect(pedidos).toEqual([{ url, method, corpo }]);
  });

  it("reconhece só as duas travas do contrato A6", async () => {
    for (const [codigo, esperado] of [
      ["EMAIL_NOT_CONFIRMED", "EMAIL_NOT_CONFIRMED"],
      ["TERMS_PENDING", "TERMS_PENDING"],
      ["SCREENING_REQUIRED", null],
    ]) {
      responder(403, { error: { code: codigo, message: "x" } });
      const erro = await reenviarConfirmacao().catch((e: unknown) => e);
      expect(travaDoErro(erro)).toBe(esperado);
    }
    expect(travaDoErro(new Error("rede"))).toBeNull();
  });
});

describe("cadastro", () => {
  it.each([
    ["adotante", cadastroAdotanteSchema, PESSOA],
    ["acolhedor", cadastroAcolhedorSchema, PESSOA],
    ["organização", cadastroOrganizacaoSchema, { ...ONG, semCnpj: false, cnpj: "04.252.011/0001-10" }],
  ])("%s: exige cada uma das três marcações", (_perfil, schema, dados) => {
    expect(schema.safeParse({ ...dados, ...MARCADAS }).success).toBe(true);
    for (const campo of Object.keys(ACEITES_VAZIOS)) {
      const r = schema.safeParse({ ...dados, ...MARCADAS, [campo]: false });
      expect(r.error?.issues.map((i) => i.path[0])).toEqual([campo]);
    }
  });

  it("nenhuma marcação começa feita", () => {
    expect(Object.values(ACEITES_VAZIOS)).toEqual([false, false, false]);
  });

  it("ONG com CNPJ não envia CPF nem Instagram", () => {
    const r = cadastroOrganizacaoSchema.parse({
      ...ONG,
      semCnpj: false,
      cnpj: "04.252.011/0001-10",
      responsavelCpf: "529.982.247-25",
      instagram: "@ong",
    });
    expect(r).toMatchObject({ semCnpj: false, cnpj: "04252011000110" });
    expect(r).not.toHaveProperty("responsavelCpf");
    expect(r).not.toHaveProperty("instagram");
  });

  it("ONG sem CNPJ envia CPF e Instagram, e não o CNPJ", async () => {
    const dados = cadastroOrganizacaoSchema.parse({
      ...ONG,
      semCnpj: true,
      cnpj: "04.252.011/0001-10",
      responsavelCpf: "529.982.247-25",
      instagram: " @ong ",
    });
    responder(201);
    await cadastrarOrganizacao(dados, VERSOES).catch(() => undefined);
    const { senha, ...resto } = dados;
    expect(pedidos[0]).toEqual({
      url: "/api/cadastro/organizacao",
      method: "POST",
      corpo: { ...resto, password: senha, versaoTermos: "t1", versaoPrivacidade: "p1" },
    });
    expect(pedidos[0].corpo).toMatchObject({
      semCnpj: true,
      responsavelCpf: "52998224725",
      instagram: "@ong",
    });
    expect(pedidos[0].corpo).not.toHaveProperty("cnpj");
  });

  it("ONG sem CNPJ: mostra juntos os erros dos dois campos e dos demais", () => {
    const r = cadastroOrganizacaoSchema.safeParse({ ...ONG, semCnpj: true, email: "x" });
    expect(r.error?.issues.map((i) => i.path[0]).sort()).toEqual([
      "email",
      "instagram",
      "responsavelCpf",
    ]);
  });

  it("adotante envia os aceites e as versões", async () => {
    responder(201);
    const dados = cadastroAdotanteSchema.parse({ ...PESSOA, ...MARCADAS });
    await cadastrarAdotante(dados, VERSOES).catch(() => undefined);
    expect(pedidos[0].corpo).toMatchObject({
      ...MARCADAS,
      versaoTermos: "t1",
      versaoPrivacidade: "p1",
    });
  });
});

describe("senha nova", () => {
  it("as duas digitações precisam ser iguais", () => {
    const iguais = { novaSenha: "ficticia-1", repetirSenha: "ficticia-1" };
    expect(redefinirSenhaSchema.safeParse(iguais).success).toBe(true);
    expect(trocarSenhaSchema.safeParse({ ...iguais, senhaAtual: "a" }).success).toBe(true);
    const r = redefinirSenhaSchema.safeParse({ ...iguais, repetirSenha: "outra" });
    expect(r.error?.issues[0].path).toEqual(["repetirSenha"]);
  });
});

describe("perfil (contrato A5b)", () => {
  it("troca de e-mail exige a senha atual e envia só os dois campos", async () => {
    const dados = trocarEmailSchema.parse({ email: " Novo@Example.com ", senhaAtual: "a" });
    responder(200, { profile: {} });
    await atualizarPerfil(dados);
    expect(pedidos).toEqual([
      { url: "/api/perfil", method: "PATCH", corpo: { email: "novo@example.com", senhaAtual: "a" } },
    ]);
    expect(trocarEmailSchema.safeParse({ email: "a@b.co", senhaAtual: "" }).success).toBe(false);
  });

  it("confere o CNPJ antes de pedir a confirmação", () => {
    expect(informarCnpjSchema.parse({ cnpj: "04.252.011/0001-10" }).cnpj).toBe("04252011000110");
    expect(informarCnpjSchema.safeParse({ cnpj: "04.252.011/0001-11" }).success).toBe(false);
    expect(mascaraCnpj("04252011000110")).toBe("04.252.011/0001-10");
    expect(mascaraCpf("52998224725")).toBe("529.982.247-25");
  });

  it("leva cada perfil à sua tela, e o administrador a nenhuma", () => {
    expect(["ADOTANTE", "ORGANIZACAO", "ACOLHEDOR", "ADMIN"].map(perfilDaConta)).toEqual([
      "/meu-perfil",
      "/dashboard/perfil",
      "/dashboard/perfil",
      null,
    ]);
  });
});

describe("token e destino", () => {
  it("lê o token depois do #", () => {
    expect(lerToken("#token=abc-_1")).toBe("abc-_1");
    for (const vazio of ["", "#", "#token=", "#outro=abc"]) expect(lerToken(vazio)).toBeNull();
  });

  it("só aceita destino deste site", () => {
    expect(caminhoInterno("/animais/a1")).toBe("/animais/a1");
    for (const externo of ["https://x.co", "//x.co", "/\\x.co", "/\t/x.co", "x", undefined, 1]) {
      expect(caminhoInterno(externo)).toBe("/");
    }
  });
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

describe("sessão", () => {
  const sessao = (extra: object) => ({
    user: { id: "u1", email: "a@b.co", tipoPerfil: "ADOTANTE", ativo: true, ...extra },
    expires: "x",
  });

  it("traz e-mail confirmado e aceite pendente", async () => {
    responder(200, sessao({ emailConfirmado: false, aceitePendente: true }));
    vi.stubGlobal("window", {});
    expect(await refreshSessao()).toMatchObject({ emailConfirmado: false, aceitePendente: true });
  });

  it("sem os campos novos, não acusa pendência", async () => {
    responder(200, sessao({}));
    vi.stubGlobal("window", {});
    expect(await refreshSessao()).toMatchObject({ emailConfirmado: true, aceitePendente: false });
  });

  it("revalidar com falha não derruba a sessão", async () => {
    responder(200, sessao({}));
    vi.stubGlobal("window", {});
    await refreshSessao();
    responder(500);
    await revalidarSessao();
    expect(getSessao()?.usuarioId).toBe("u1");
  });

  // Uma resposta por rota, para simular o login passando e a leitura da sessão falhando.
  function rotas(status: number, corpo: unknown = {}) {
    vi.stubGlobal("window", { location: { origin: "http://localhost" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url !== "/api/session") {
          return new Response(JSON.stringify({ csrfToken: "x", url: "http://localhost/" }));
        }
        if (status === 0) throw new TypeError("rede");
        return new Response(typeof corpo === "string" ? corpo : JSON.stringify(corpo), { status });
      }),
    );
  }

  it("resposta 200 que não é JSON também é falha, e não 'sem sessão'", async () => {
    rotas(200, "<html>manutenção</html>");
    await logout();
    await expect(login("a@b.co", "x")).rejects.toThrow("Tente de novo");
    expect(sessaoIndisponivel()).toBe(true);
  });

  it("entrar com outra conta e falhar não deixa a anterior na tela", async () => {
    rotas(200, sessao({}));
    await login("a@b.co", "x");
    expect(getSessao()?.usuarioId).toBe("u1");
    rotas(500);
    await expect(login("b@b.co", "x")).rejects.toThrow("Tente de novo");
    expect(getSessao()).toBeNull();
    expect(sessaoIndisponivel()).toBe(true);
  });

  it("conta criada sem conseguir entrar diz isso, e não 'tente de novo'", async () => {
    rotas(500);
    const erro = await cadastrarOrganizacao(
      { email: "o@b.co", senha: "x" } as never,
      { termos: "1", privacidade: "1" } as never,
    ).catch((e: unknown) => e);
    expect(contaFoiCriada(erro)).toBe(true);
    expect((erro as Error).message).toContain("Sua conta foi criada");
  });

  it.each([500, 502, 0])("falha %s não vira 'sem sessão' e aceita nova tentativa", async (status) => {
    rotas(status);
    // Um login que não conseguiu ler a conta deixa a leitura em aberto.
    await logout();
    await expect(login("a@b.co", "x")).rejects.toThrow("Tente de novo");
    await expect(ensureSessaoLoaded()).rejects.toThrow("Tente de novo");
    expect(sessaoIndisponivel()).toBe(true);
    rotas(200, sessao({}));
    expect((await ensureSessaoLoaded())?.usuarioId).toBe("u1");
    expect(sessaoIndisponivel()).toBe(false);
  });

  it("só o 403 diz que a conta está desativada", async () => {
    rotas(403);
    await expect(login("a@b.co", "x")).rejects.toMatchObject({ code: "ACCOUNT_DISABLED" });
    rotas(401);
    await expect(login("a@b.co", "x")).rejects.toThrow("Tente de novo");
    expect(getSessao()).toBeNull();
    expect(sessaoIndisponivel()).toBe(false);
  });

  it("pede o aceite uma vez por acesso, e de novo para outra conta", () => {
    const pendente = (usuarioId: string) => ({ usuarioId, aceitePendente: true });
    expect(devePedirAceite(pendente("u1"))).toBe(true);
    adiarAceite("u1");
    expect(devePedirAceite(pendente("u1"))).toBe(false);
    expect(devePedirAceite(pendente("u2"))).toBe(true);
    expect(devePedirAceite({ usuarioId: "u2", aceitePendente: false })).toBe(false);
  });
});
