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

const PREENCHIDOS = { ...TEXTOS, numAdultosCasa: 2 };

const CONFIRMACAO = "Confirma que suas respostas são verdadeiras?";
/** Opcionais no servidor: podem ficar sem resposta. */
const OPCIONAIS = ["janelasTeladas", "murosSeguros"];
const COMUNS = {
  podeArcarCustosVet: true,
  adocaoParaPresente: false,
  moradiaPropria: false,
  temCriancas: false,
  alergicosNaCasa: false,
  cienteLongevidade: true,
  permiteVisitaProtetor: false,
  teveAnimaisAntes: false,
  temOutrosAnimais: false,
};
const RESPOSTAS = { ...COMUNS, todosConcordamAdocao: true, cienteNaoRepassar: true };
/** Duas colunas têm outra grafia no servidor. */
const NO_SERVIDOR = { ...COMUNS, todosConordamAdocao: true, ciendeNaoRepassar: true };
const SALVA = {
  triagemConcluida: true,
  ...TEXTOS,
  ...NO_SERVIDOR,
  tipoMoradia: "SITIO_FAZENDA",
  numAdultosCasa: 3,
  condominioPermiteAnimal: "Sim, até dois",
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

  const errosDeResposta = () => tela.texto().split("Escolha Sim ou Não.").length - 1;
  const responder = async (respostas: Record<string, boolean>) => {
    for (const [campo, sim] of Object.entries(respostas)) {
      await tela.tocar(`${campo}-${sim ? "s" : "n"}`);
      await vi.waitFor(() => expect(tela.marcado(`${campo}-${sim ? "s" : "n"}`)).toBe(true));
    }
  };

  it("primeira triagem: nada vem marcado, e o envio pede as respostas sem gravar", async () => {
    await abrir();
    for (const campo of [...Object.keys(RESPOSTAS), ...OPCIONAIS]) {
      expect([campo, tela.marcado(`${campo}-s`), tela.marcado(`${campo}-n`)]).toEqual([campo, false, false]);
    }
    await tela.enviar(PREENCHIDOS);
    await vi.waitFor(() => expect(tela.texto()).toContain("Escolha o tipo de moradia."));
    await vi.waitFor(() => expect(tela.foco()).toBe("tipoMoradia"));
    expect(errosDeResposta()).toBe(Object.keys(RESPOSTAS).length);
    expect(tela.texto()).not.toContain(CONFIRMACAO);
    expect(gravacoes).toEqual([]);
  });

  it("número de adultos começa vazio e é exigido", async () => {
    await abrir();
    tela.escolher(0, "CASA");
    await responder(RESPOSTAS);
    await tela.enviar(TEXTOS);
    await vi.waitFor(() => expect(tela.texto()).toContain("Informe a quantidade de adultos."));
    await vi.waitFor(() => expect(tela.foco()).toBe("numAdultosCasa"));
    expect(tela.texto()).not.toContain(CONFIRMACAO);
  });

  it("parcial: o foco vai à primeira sem resposta, e responder tira o erro dela", async () => {
    await abrir();
    tela.escolher(0, "CASA");
    const { temCriancas: _c, temOutrosAnimais: _o, ...parte } = RESPOSTAS;
    await responder(parte);
    await tela.enviar(PREENCHIDOS);
    await vi.waitFor(() => expect(tela.foco()).toBe("temCriancas"));
    expect(errosDeResposta()).toBe(2);
    await responder({ temCriancas: false });
    await vi.waitFor(() => expect(errosDeResposta()).toBe(1));
    expect(gravacoes).toEqual([]);
  });

  it("o detalhe só é exigido quando a pergunta dele aparece, junto com as outras faltas", async () => {
    await abrir();
    tela.escolher(0, "CASA");
    const { alergicosNaCasa: _a, ...parte } = RESPOSTAS;
    await responder({ ...parte, temCriancas: true });
    await tela.enviar(PREENCHIDOS);
    await vi.waitFor(() => expect(tela.foco()).toBe("criancasFaixaEtaria"));
    expect(errosDeResposta()).toBe(1);
    await responder({ temCriancas: false, alergicosNaCasa: false });
    await tela.enviar({});
    await vi.waitFor(() => expect(tela.texto()).toContain(CONFIRMACAO));
  });

  it("completa: grava o que foi respondido, e as opcionais seguem sem resposta", async () => {
    await abrir();
    tela.escolher(0, "CASA");
    await responder(RESPOSTAS);
    await tela.enviar(PREENCHIDOS);
    await vi.waitFor(() => expect(tela.texto()).toContain(CONFIRMACAO));
    await tela.tocar("Confirmo e desejo enviar");
    expect(gravacoes).toMatchObject([
      { ...PREENCHIDOS, ...NO_SERVIDOR, tipoMoradia: "CASA", janelasTeladas: null, murosSeguros: null },
    ]);
  });

  it("salva: Não gravado continua Não, sem resposta aparece sem marcar", async () => {
    salva = { ...SALVA, murosSeguros: false, janelasTeladas: null, temOutrosAnimais: null };
    await abrir();
    await vi.waitFor(() => expect(tela.marcado("murosSeguros-n")).toBe(true));
    expect(tela.marcado("moradiaPropria-n")).toBe(true);
    expect(tela.marcado("todosConcordamAdocao-s")).toBe(true);
    for (const campo of ["janelasTeladas", "temOutrosAnimais"]) {
      expect([tela.marcado(`${campo}-s`), tela.marcado(`${campo}-n`)]).toEqual([false, false]);
    }
    await tela.enviar({});
    await vi.waitFor(() => expect(tela.foco()).toBe("temOutrosAnimais"));
    expect(gravacoes).toEqual([]);
  });

  it("salva e reenviada sem mudança grava as mesmas respostas", async () => {
    salva = { ...SALVA, murosSeguros: false, janelasTeladas: null };
    await abrir();
    await vi.waitFor(() => expect(tela.marcado("murosSeguros-n")).toBe(true));
    await tela.enviar({});
    await vi.waitFor(() => expect(tela.texto()).toContain(CONFIRMACAO));
    await tela.tocar("Confirmo e desejo enviar");
    const { triagemConcluida: _t, ...respostas } = salva as Record<string, unknown>;
    expect(gravacoes).toMatchObject([respostas]);
  });
});
