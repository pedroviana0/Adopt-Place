import { afterEach, describe, expect, it, vi } from "vitest";

import { AvisosDaConta } from "../../frontend/src/components/app/conta/FaixaConta";
import { AvisoTrava } from "../../frontend/src/components/app/conta/AvisoTrava";
import { erroDoCnpj } from "../../frontend/src/components/app/conta/InformarCnpj";
import { erroDaTrocaDeEmail, TrocarEmail } from "../../frontend/src/components/app/conta/TrocarEmail";
import { TrocarSenha } from "../../frontend/src/components/app/conta/TrocarSenha";
import { resultadoDoReenvio } from "../../frontend/src/components/app/conta/ReenviarConfirmacao";
import { renderComponente } from "../../frontend/src/lib/render-de-teste";
import { Rodape } from "../../frontend/src/components/app/Rodape";
import { Route as Acolhedor } from "../../frontend/src/routes/cadastro.acolhedor";
import { Route as Adotante } from "../../frontend/src/routes/cadastro.adotante";
import { Route as Organizacao } from "../../frontend/src/routes/cadastro.organizacao";
import {
  Confirmado,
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
const tela = (rota: any) => renderComponente(rota.options.component, {});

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
    const html = await renderComponente(Confirmar, { token: "token-ficticio" });
    expect(html).toMatch(/<button[^>]*>Confirmar meu e-mail/);
    expect(html).not.toContain("token-ficticio");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("link vencido, sem sessão, leva ao login", async () => {
    const html = await renderComponente(LinkDeConfirmacaoInvalido, {});
    expect(html).toContain("Este link não vale mais");
    expect(html).toMatch(/href="\/login\?next=/);
  });

  it("e-mail confirmado: só diz que está pronto a quem não deve o aceite", async () => {
    const ver = (sessao: { aceitePendente: boolean } | null) =>
      renderComponente(Confirmado, { sessao });
    const devendo = await ver({ aceitePendente: true });
    expect(devendo).toContain("falta aceitar os termos atuais");
    expect(devendo).toContain('href="/aceite"');
    expect(await ver({ aceitePendente: false })).toContain("Pronto.");
    expect(await ver(null)).toContain('href="/login"');
    // O título recebe o foco quando o resultado aparece.
    expect(devendo).toMatch(/<h1[^>]*tabindex="-1"/i);
  });

  it("a dica do campo é lida junto com ele", async () => {
    const html = await renderComponente(TrocarSenha, {});
    expect(html).toMatch(/<input[^>]*aria-describedby="novaSenha-dica"/);
    expect(html).toMatch(/id="novaSenha-dica"[^>]*>Pelo menos 8/);
  });

  it("esqueci a senha: a resposta não diz se a conta existe", async () => {
    const t = texto(await renderComponente(PedidoEnviado, { onOutro: () => undefined }));
    expect(t).toContain("Se houver uma conta com o e-mail informado");
  });

  it("reenvio: explica limite, já confirmado e falha", () => {
    const erro = (code?: string) => Object.assign(new Error("x"), { code });
    expect(resultadoDoReenvio(erro("TOO_MANY_REQUESTS"))).toMatchObject({ tipo: "erro" });
    expect(resultadoDoReenvio(erro("TOO_MANY_REQUESTS")).texto).toContain("daqui a uma hora");
    expect(resultadoDoReenvio(erro("ALREADY_CONFIRMED")).tipo).toBe("sucesso");
    expect(resultadoDoReenvio(erro()).texto).toContain("Tente de novo");
    const semEnvio = resultadoDoReenvio(erro("EMAIL_UNAVAILABLE"));
    expect(semEnvio.tipo).toBe("erro");
    expect(semEnvio.texto).toContain("Sua conta continua criada");
  });
});

describe("perfil", () => {
  const erro = (code?: string, fieldErrors?: object) =>
    Object.assign(new Error("x"), { code, fieldErrors });

  it("troca de e-mail avisa que o novo endereço precisa ser confirmado", async () => {
    const t = texto(await renderComponente(TrocarEmail, { emailAtual: "a@example.com" }));
    expect(t).toContain("a@example.com");
    expect(t).toContain("precisar confirmar o novo endereço");
    expect(t).toContain("Senha atual");
  });

  it("põe cada recusa da troca de e-mail no campo certo", () => {
    expect(erroDaTrocaDeEmail(erro("WRONG_PASSWORD")).campo).toBe("senhaAtual");
    expect(erroDaTrocaDeEmail(erro("EMAIL_ALREADY_EXISTS")).campo).toBe("email");
    expect(erroDaTrocaDeEmail(erro("TOO_MANY_REQUESTS")).message).toContain("Muitas tentativas");
    expect(erroDaTrocaDeEmail(erro()).campo).toBe("root");
  });

  it("explica o CNPJ recusado", () => {
    expect(erroDoCnpj(erro("CNPJ_ALREADY_EXISTS"))).toContain("outra organização");
    expect(erroDoCnpj(erro("X", { cnpj: ["Já informado."] }))).toBe("Já informado.");
    expect(erroDoCnpj(erro())).toContain("Tente de novo");
  });
});

describe("pendências da conta", () => {
  const EM_OUTRA_ABA = /<a (?=[^>]*target="_blank")[^>]*href="\/aceite\?outraAba=true"/;
  const sessao = { email: "a@example.com", emailConfirmado: true, aceitePendente: false };

  it("a faixa mostra uma pendência por vez, o aceite primeiro", async () => {
    const email = await renderComponente(AvisosDaConta, {
      sessao: { ...sessao, emailConfirmado: false },
    });
    expect(email).toContain("Confirme seu e-mail");
    expect(email).toContain("Reenviar e-mail");
    expect(email).not.toContain("Ler e aceitar");
    const aceite = await renderComponente(AvisosDaConta, {
      sessao: { ...sessao, emailConfirmado: false, aceitePendente: true },
    });
    expect(aceite).toMatch(EM_OUTRA_ABA);
    expect(aceite).not.toContain("Confirme seu e-mail");
  });

  it("a trava oferece o caminho de cada caso", async () => {
    const base = { acao: "anunciar o animal" };
    const email = await renderComponente(AvisoTrava, { ...base, trava: "EMAIL_NOT_CONFIRMED" });
    expect(texto(email)).toContain("Para anunciar o animal, confirme seu e-mail.");
    expect(email).toContain("Reenviar e-mail");
    const termos = await renderComponente(AvisoTrava, { ...base, trava: "TERMS_PENDING" });
    expect(termos).toMatch(EM_OUTRA_ABA);
    expect(texto(termos)).toContain("(abre em outra aba)");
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
    const html = await renderComponente(Rodape, {});
    for (const url of ["/quem-somos", "/termos", "/privacidade"]) {
      expect(html).toContain(`href="${url}"`);
    }
  });
});
