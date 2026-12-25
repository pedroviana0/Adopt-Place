import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { enviarEmail } from "@/lib/email/enviar";
import { emailDeAvisoDeTroca, emailDeConfirmacao, emailDeRedefinicao } from "@/lib/email/modelos";

const email = {
  para: "pessoa@example.com",
  assunto: "Assunto",
  texto: "http://localhost:8080/confirmar-email#token=segredo-do-link",
  html: "<p>segredo-do-link</p>",
};
const rede = vi.fn();
let pasta: string;
let log: ReturnType<typeof vi.spyOn>;

const registrado = () => JSON.stringify(log.mock.calls);

beforeEach(() => {
  pasta = mkdtempSync(path.join(tmpdir(), "caixa-"));
  vi.spyOn(process, "cwd").mockReturnValue(pasta);
  log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  rede.mockReset();
  vi.stubGlobal("fetch", rede);
  vi.stubEnv("RESEND_API_KEY", "chave-de-teste");
  vi.stubEnv("EMAIL_REMETENTE", "AdoptPlace <nao-responda@example.com>");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  rmSync(pasta, { recursive: true, force: true });
});

describe("enviarEmail", () => {
  it("fora de producao grava na caixa local e nunca usa a rede, mesmo com chave", async () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(await enviarEmail(email)).toBe(true);
    expect(rede).not.toHaveBeenCalled();
    const [arquivo] = readdirSync(path.join(pasta, ".caixa-local"));
    expect(readFileSync(path.join(pasta, ".caixa-local", arquivo), "utf8")).toContain(
      "#token=segredo-do-link",
    );
  });

  it("em producao entrega ao Resend, com prazo", async () => {
    vi.stubEnv("NODE_ENV", "production");
    rede.mockResolvedValue(new Response("{}", { status: 200 }));
    expect(await enviarEmail(email)).toBe(true);

    const [url, opcoes] = rede.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(opcoes.headers.Authorization).toBe("Bearer chave-de-teste");
    expect(opcoes.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(opcoes.body)).toEqual({
      from: "AdoptPlace <nao-responda@example.com>",
      to: ["pessoa@example.com"],
      subject: "Assunto",
      text: email.texto,
      html: email.html,
    });
    expect(readdirSync(pasta)).toEqual([]);
  });

  it.each(["RESEND_API_KEY", "EMAIL_REMETENTE"])("em producao sem %s falha e registra", async (nome) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv(nome, "");
    expect(await enviarEmail(email)).toBe(false);
    expect(rede).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(readdirSync(pasta)).toEqual([]);
  });

  it("recusa do provedor ou queda da rede nao lanca nem registra dado pessoal", async () => {
    vi.stubEnv("NODE_ENV", "production");
    rede.mockResolvedValueOnce(
      new Response('{"message":"pessoa@example.com invalido"}', { status: 422 }),
    );
    expect(await enviarEmail(email)).toBe(false);
    rede.mockRejectedValueOnce(new Error("falha ao enviar para pessoa@example.com"));
    expect(await enviarEmail(email)).toBe(false);

    expect(log).toHaveBeenCalledTimes(2);
    expect(registrado()).toContain("422");
    expect(registrado()).not.toMatch(/pessoa@|segredo-do-link|chave-de-teste/);
  });
});

describe("modelos", () => {
  it("levam o token depois do #, na base de APP_URL", () => {
    vi.stubEnv("APP_URL", "https://www.example.com/qualquer/");
    const confirmacao = emailDeConfirmacao("abc_-1");
    const redefinicao = emailDeRedefinicao("abc_-1");
    for (const corpo of [confirmacao.texto, confirmacao.html]) {
      expect(corpo).toContain("https://www.example.com/confirmar-email#token=abc_-1");
      expect(corpo).toContain("24 horas");
    }
    for (const corpo of [redefinicao.texto, redefinicao.html]) {
      expect(corpo).toContain("https://www.example.com/redefinir-senha#token=abc_-1");
      expect(corpo).toContain("1 hora");
    }
  });

  it("o aviso de troca so promete contato quando ha um canal", () => {
    vi.stubEnv("VITE_CONTATO_EMAIL", "contato@example.com");
    const com = emailDeAvisoDeTroca();
    for (const corpo of [com.texto, com.html]) expect(corpo).toContain("contato@example.com");
    for (const valor of ["", "<b>nao e e-mail</b>"]) {
      vi.stubEnv("VITE_CONTATO_EMAIL", valor);
      const sem = emailDeAvisoDeTroca();
      for (const corpo of [sem.texto, sem.html]) {
        expect(corpo).not.toMatch(/escreva|procure|equipe|nao e e-mail/);
        expect(corpo).toContain("troque-a");
      }
    }
  });

  it("em producao sem APP_URL nao monta link; fora dela usa o frontend local", () => {
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(emailDeConfirmacao("t").texto).toContain("http://localhost:8080/confirmar-email#");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => emailDeConfirmacao("t")).toThrow("APP_URL");
  });
});
