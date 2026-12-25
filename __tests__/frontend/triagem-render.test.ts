import { createElement, type ReactNode } from "../../frontend/node_modules/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// O diálogo de confirmação não é o assunto, e o DOM mínimo não o suporta.
vi.mock("../../frontend/src/components/ui/alert-dialog", () => {
  const parte = ({ children }: { children?: ReactNode }) => createElement("div", null, children);
  return {
    AlertDialog: ({ open, children }: { open: boolean; children?: ReactNode }) =>
      open ? createElement("div", null, children) : null,
    AlertDialogCancel: parte,
    AlertDialogContent: parte,
    AlertDialogDescription: parte,
    AlertDialogFooter: parte,
    AlertDialogHeader: parte,
    AlertDialogTitle: parte,
  };
});

import { revalidarSessao } from "../../frontend/src/lib/data/sessao";
import { montar, navegadorMinimo } from "../../frontend/src/lib/montar-de-teste";

const TEXTOS = {
  motivoAdocao: "Companhia para a família",
  tipoAnimalDesejado: "Gato adulto",
  acessoRua: "Sem acesso",
  horasSozinho: "4 horas",
  responsavelViagem: "Um parente",
  planoMudanca: "O animal vai junto",
  historicoDevolucao: "Nunca",
  historicoPercaDescuido: "Nunca",
};

describe("triagem montada", () => {
  let salva: object;
  let gravacoes: Record<string, unknown>[];
  let tela: Awaited<ReturnType<typeof montar>>;

  beforeEach(() => {
    gravacoes = [];
    salva = { triagemConcluida: false };
    for (const [nome, valor] of Object.entries(navegadorMinimo())) vi.stubGlobal(nome, valor);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === "PUT") gravacoes.push(JSON.parse(String(init.body)));
        const user = { id: "a", email: "a@example.com", tipoPerfil: "ADOTANTE", ativo: true };
        return new Response(
          JSON.stringify(url === "/api/session" ? { user, expires: "x" } : { screening: salva }),
        );
      }),
    );
  });
  afterEach(async () => {
    await tela.desmontar();
    vi.unstubAllGlobals();
  });
  async function abrir() {
    const { Route: Triagem } = await import("../../frontend/src/routes/_authenticated.triagem");
    await revalidarSessao();
    tela = await montar(Triagem.options.component!, "/triagem", "/triagem");
    await vi.waitFor(() => expect(tela.texto()).toContain("Tipo de moradia"));
  }

  it("sem moradia: mostra o erro, não grava e leva o foco ao campo", async () => {
    await abrir();
    await tela.enviar(TEXTOS);
    await vi.waitFor(() => expect(tela.texto()).toContain("Escolha o tipo de moradia."));
    await vi.waitFor(() => expect(tela.foco()).toBe("tipoMoradia"));
    expect(tela.texto()).not.toContain("Confirma que suas respostas são verdadeiras?");
    expect(gravacoes).toEqual([]);
  });

  it("com mais de um erro, o foco vai ao primeiro da tela", async () => {
    salva = { triagemConcluida: true, ...TEXTOS, tipoMoradia: "CASA", temCriancas: true, acessoRua: "" };
    await abrir();
    await tela.enviar({});
    await vi.waitFor(() => expect(tela.foco()).toBe("criancasFaixaEtaria"));
  });

  it("triagem salva reabre com a resposta e pode ser enviada de novo", async () => {
    salva = { triagemConcluida: true, ...TEXTOS, tipoMoradia: "SITIO_FAZENDA", numAdultosCasa: 2 };
    await abrir();
    await tela.enviar({ tipoAnimalDesejado: "Cachorro" });
    await vi.waitFor(() => expect(tela.texto()).toContain("Confirma que suas respostas são verdadeiras?"));
    await tela.tocar("Confirmo e desejo enviar");
    expect(gravacoes).toMatchObject([
      { ...TEXTOS, tipoMoradia: "SITIO_FAZENDA", tipoAnimalDesejado: "Cachorro" },
    ]);
  });
});
