import { createElement } from "../../frontend/node_modules/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getSessao, revalidarSessao } from "../../frontend/src/lib/data/sessao";
import { montar, navegadorMinimo } from "../../frontend/src/lib/montar-de-teste";
import { vigiarSessao } from "../../frontend/src/lib/vigiar-sessao";

const especies = [{ id: "e1", nome: "Cachorro", racas: [] }];
const animal = {
  id: "a1",
  nome: "Luke",
  porte: "P",
  sexo: "M",
  cor: "Branco",
  castrado: true,
  status: "EM_CUIDADOS",
  especie: especies[0],
  raca: null,
  fotos: [],
};

describe("aviso de pendência com o formulário aberto", () => {
  let user: Record<string, unknown>;
  let recusa: string | null;
  let sessaoFora: boolean;
  let gravacoes: unknown[];
  let limpar = async () => {};

  beforeEach(() => {
    user = { id: "a", email: "a@example.com", tipoPerfil: "ORGANIZACAO", ativo: true };
    recusa = null;
    sessaoFora = false;
    gravacoes = [];
    for (const [nome, valor] of Object.entries(navegadorMinimo())) vi.stubGlobal(nome, valor);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/session") {
          return new Response(JSON.stringify({ user, expires: "x" }), { status: sessaoFora ? 500 : 200 });
        }
        if (init?.method === "PATCH") {
          if (recusa) {
            const error = { code: recusa, message: "Pendência na conta." };
            return new Response(JSON.stringify({ error }), { status: 403 });
          }
          gravacoes.push(JSON.parse(String(init.body)));
        }
        return new Response(JSON.stringify(url.startsWith("/api/catalogos") ? { especies } : { animal }));
      }),
    );
  });
  afterEach(async () => {
    await limpar();
    vi.unstubAllGlobals();
  });

  /** O servidor recusa por uma pendência que a sessão desta aba ainda não conhecia. */
  async function recusar(codigo: string, falta: object, semResposta = false) {
    await revalidarSessao();
    user = { ...user, ...falta };
    sessaoFora = semResposta;
    const { AnimalForm } = await import("../../frontend/src/components/app/AnimalForm");
    const tela = await montar(
      () => createElement(AnimalForm, { mode: "edit", animal } as never),
      "/",
      "/",
    );
    const parar = vigiarSessao(tela.router, tela.client);
    limpar = async () => {
      parar();
      await tela.desmontar();
    };
    await vi.waitFor(() => expect(tela.texto()).toContain("Cachorro"));
    recusa = codigo;
    await tela.enviar({ "animal-color": "Caramelo" });
    return tela;
  }
  const voltarParaAAba = () => document.dispatchEvent(new Event("visibilitychange"));
  const pausa = () => new Promise((pronto) => setTimeout(pronto, 50));

  it.each([
    ["TERMS_PENDING", { aceitePendente: true }, "aceite os termos atuais", "Aceite registrado."],
    ["EMAIL_NOT_CONFIRMED", { emailConfirmado: false }, "confirme seu e-mail", "E-mail confirmado."],
  ])("%s: sai ao voltar com a pendência resolvida, e o digitado fica", async (codigo, falta, pede, pronto) => {
    const semPendencia = user;
    const tela = await recusar(codigo, falta);
    await vi.waitFor(() => expect(tela.texto()).toContain(pede));
    await pausa();
    voltarParaAAba();
    await pausa();
    expect(tela.texto()).toContain(pede);

    user = semPendencia;
    recusa = null;
    voltarParaAAba();
    await vi.waitFor(() => expect(tela.texto()).toContain(pronto));
    expect(tela.texto()).not.toContain(pede);
    await tela.enviar({});
    expect(gravacoes).toMatchObject([{ nome: "Luke", cor: "Caramelo" }]);
  });

  it.each([
    ["TERMS_PENDING", { aceitePendente: false }, "Aceite registrado.", "confirme seu e-mail"],
    ["EMAIL_NOT_CONFIRMED", { emailConfirmado: true }, "E-mail confirmado.", "aceite os termos atuais"],
  ])("%s com as duas pendências: resolvida uma, diz qual falta", async (codigo, resolve, feito, falta) => {
    const tela = await recusar(codigo, { aceitePendente: true, emailConfirmado: false });
    await pausa();
    user = { ...user, ...resolve };
    voltarParaAAba();
    await vi.waitFor(() => expect(tela.texto()).toContain(feito));
    expect(tela.texto()).toContain(falta);
    expect(tela.texto()).not.toContain("Agora você já pode");

    user = { ...user, aceitePendente: false, emailConfirmado: true };
    voltarParaAAba();
    await vi.waitFor(() => expect(tela.texto()).toContain("Agora você já pode anunciar o animal"));
    expect(tela.texto()).not.toContain(falta);
  });

  it("sem resposta sobre a conta desde a recusa, o aviso aparece e fica", async () => {
    const tela = await recusar("TERMS_PENDING", { aceitePendente: true }, true);
    await pausa();
    voltarParaAAba();
    await pausa();
    expect(getSessao()).not.toBeNull();
    expect(tela.texto()).toContain("aceite os termos atuais");
  });
});
