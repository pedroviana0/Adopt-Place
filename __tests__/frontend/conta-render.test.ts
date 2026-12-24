// React, router e query do próprio frontend: ver a nota em telas-render.test.ts.
import { createElement } from "../../frontend/node_modules/react";
import { renderToString } from "../../frontend/node_modules/react-dom/server";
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

import { AvisosDaConta } from "../../frontend/src/components/app/conta/FaixaConta";
import { AvisoTrava } from "../../frontend/src/components/app/conta/AvisoTrava";
import { resultadoDoReenvio } from "../../frontend/src/components/app/conta/ReenviarConfirmacao";
import { Rodape } from "../../frontend/src/components/app/Rodape";
import { Route as Acolhedor } from "../../frontend/src/routes/cadastro.acolhedor";
import { Route as Adotante } from "../../frontend/src/routes/cadastro.adotante";
import { Route as Organizacao } from "../../frontend/src/routes/cadastro.organizacao";
import {
  Confirmar,
  LinkInvalido as LinkDeConfirmacaoInvalido,
  Route as ConfirmarEmail,
} from "../../frontend/src/routes/confirmar-email";
import { PedidoEnviado } from "../../frontend/src/routes/esqueci-senha";
import { Route as Privacidade } from "../../frontend/src/routes/privacidade";
import { Route as QuemSomos } from "../../frontend/src/routes/quem-somos";
import { Route as Termos } from "../../frontend/src/routes/termos";

afterEach(() => vi.unstubAllGlobals());

// Texto que a pessoa lê, sem os marcadores que o React põe entre trechos.
const texto = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function render(component: any, props: object = {}) {
  const root = createRootRoute({ component: () => createElement(component, props) });
  const router = createRouter({ routeTree: root, history: createMemoryHistory() });
  await router.load();
  return renderToString(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(RouterProvider, { router }),
    ),
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tela = (rota: any) => render(rota.options.component);

describe("cadastro", () => {
  it.each([
    ["adotante", Adotante, 3],
    ["acolhedor", Acolhedor, 3],
    // A quarta é "Ainda não temos CNPJ".
    ["organização", Organizacao, 4],
  ])("%s: três marcações separadas, nenhuma marcada", async (_perfil, rota, caixas) => {
    const html = await tela(rota);
    for (const id of ["aceitaTermos", "cientePrivacidade", "maiorDeIdade"]) {
      expect(html).toMatch(new RegExp(`<button[^>]*role="checkbox"[^>]*id="${id}"`));
    }
    expect(html.match(/role="checkbox"/g)).toHaveLength(caixas);
    expect(html).not.toContain('aria-checked="true"');
    expect(html).toContain('href="/termos"');
    expect(html).toContain('href="/privacidade"');
  });

  it("organização começa pedindo CNPJ e oferece o caminho sem ele", async () => {
    const html = await tela(Organizacao);
    expect(html).toContain('id="cnpj"');
    expect(html).toContain("Ainda não temos CNPJ");
    expect(html).not.toContain('id="responsavelCpf"');
  });
});

describe("links do e-mail", () => {
  it("abrir a página não confirma nada: só mostra o botão", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await tela(ConfirmarEmail)).toContain("Lendo o link");
    const html = await render(Confirmar, { token: "token-ficticio" });
    expect(html).toMatch(/<button[^>]*>Confirmar meu e-mail/);
    expect(html).not.toContain("token-ficticio");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("link vencido, sem sessão, leva ao login", async () => {
    const html = await render(LinkDeConfirmacaoInvalido);
    expect(html).toContain("Este link não vale mais");
    expect(html).toMatch(/href="\/login\?next=/);
  });

  it("esqueci a senha: a resposta não diz se a conta existe", async () => {
    const t = texto(await render(PedidoEnviado, { onOutro: () => undefined }));
    expect(t).toContain("Se houver uma conta com o e-mail informado");
  });

  it("reenvio: explica limite, já confirmado e falha", () => {
    const erro = (code?: string) => Object.assign(new Error("x"), { code });
    expect(resultadoDoReenvio(erro("TOO_MANY_REQUESTS"))).toMatchObject({ tipo: "erro" });
    expect(resultadoDoReenvio(erro("TOO_MANY_REQUESTS")).texto).toContain("daqui a uma hora");
    expect(resultadoDoReenvio(erro("ALREADY_CONFIRMED")).tipo).toBe("sucesso");
    expect(resultadoDoReenvio(erro()).texto).toContain("Tente de novo");
  });
});

describe("pendências da conta", () => {
  const sessao = { email: "a@example.com", emailConfirmado: true, aceitePendente: false };

  it("a faixa mostra só o que falta", async () => {
    const email = await render(AvisosDaConta, {
      sessao: { ...sessao, emailConfirmado: false },
      path: "/vitrine",
    });
    expect(email).toContain("Confirme seu e-mail");
    expect(email).toContain("Reenviar e-mail");
    expect(email).not.toContain("Ler e aceitar");
    const aceite = await render(AvisosDaConta, {
      sessao: { ...sessao, aceitePendente: true },
      path: "/vitrine",
    });
    expect(aceite).toMatch(/href="\/aceite\?next=%2Fvitrine"/);
    expect(aceite).not.toContain("Confirme seu e-mail");
  });

  it("a trava oferece o caminho de cada caso", async () => {
    const base = { acao: "anunciar o animal", voltarPara: "/dashboard/animais/a1" };
    const email = await render(AvisoTrava, { ...base, trava: "EMAIL_NOT_CONFIRMED" });
    expect(texto(email)).toContain("Para anunciar o animal, confirme seu e-mail.");
    expect(email).toContain("Reenviar e-mail");
    const termos = await render(AvisoTrava, { ...base, trava: "TERMS_PENDING" });
    expect(termos).toMatch(/href="\/aceite\?next=%2Fdashboard%2Fanimais%2Fa1"/);
    expect(termos).not.toContain("Reenviar");
  });
});

describe("páginas institucionais", () => {
  it("termos e privacidade dizem que o texto está em preparação", async () => {
    expect(await tela(Termos)).toContain("está em preparação");
    expect(await tela(Privacidade)).toContain("está em preparação");
    expect(await tela(QuemSomos)).toContain("Quem somos");
  });

  it("o rodapé leva às três", async () => {
    const html = await render(Rodape);
    for (const url of ["/quem-somos", "/termos", "/privacidade"]) {
      expect(html).toContain(`href="${url}"`);
    }
  });
});
