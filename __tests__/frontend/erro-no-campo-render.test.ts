import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { revalidarSessao } from "../../frontend/src/lib/data/sessao";
import { montar, navegadorMinimo } from "../../frontend/src/lib/montar-de-teste";

const cuidado = {
  id: "c1",
  animalId: "a1",
  tipo: "CONTROLE_PARASITAS",
  status: "PENDENTE",
  dataHoraPlanejada: "2026-12-20T12:00:00.000Z",
  titulo: "Vermífugo",
  observacoes: null,
  localProfissional: null,
  origemRegistroSaudeId: null,
  animal: { id: "a1", nome: "Luke" },
  situacao: "ATRASADO",
  animalHref: "/dashboard/animais/a1",
};
const vazio = { overdue: [], today: [], next7Days: [], next30Days: [] };

describe("documentos e saúde: o erro aparece no campo, que recebe o foco", () => {
  let envios: string[];
  let tela: Awaited<ReturnType<typeof montar>>;

  beforeEach(async () => {
    envios = [];
    for (const [nome, valor] of Object.entries(navegadorMinimo())) vi.stubGlobal(nome, valor);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method && init.method !== "GET") envios.push(url);
        const user = { id: "a", email: "a@example.com", tipoPerfil: "ORGANIZACAO", ativo: true };
        const corpo = {
          user,
          expires: "x",
          animals: [{ id: "a1", nome: "Luke" }],
          documents: [],
          items: [cuidado],
          overview: { groups: vazio, animalsWithoutHistory: [], positiveTests: [] },
        };
        return new Response(JSON.stringify(corpo));
      }),
    );
    await revalidarSessao();
  });
  afterEach(async () => {
    expect(envios).toEqual([]);
    await tela.desmontar();
    vi.unstubAllGlobals();
  });

  const conferir = async (campo: string, texto: string) => {
    await vi.waitFor(() => expect(tela.texto()).toContain(texto));
    await vi.waitFor(() => expect(tela.foco()).toBe(campo));
  };

  it("documentos: animal, tipo e arquivo, na ordem da tela", async () => {
    const { Route } = await import("../../frontend/src/routes/_authenticated.dashboard.documentos.index");
    tela = await montar(Route.options.component!, "/", "/");
    await vi.waitFor(() => expect(tela.texto()).toContain("Enviar documento"));
    await tela.enviar({});
    await conferir("document-animal", "Selecione o animal.");
    await vi.waitFor(() => tela.escolher(0, "a1"));
    await vi.waitFor(() => expect(tela.texto()).not.toContain("Selecione o animal."));
    await tela.enviar({});
    await conferir("document-type", "Selecione o tipo de documento.");
    tela.escolher(1, "LAUDO");
    await vi.waitFor(() => expect(tela.texto()).not.toContain("Selecione o tipo de documento."));
    await tela.enviar({});
    await conferir("doc-file", "Selecione o arquivo.");
  });

  it("saúde: nova consulta e conclusão de cuidado", async () => {
    const { Route } = await import("../../frontend/src/routes/_authenticated.dashboard.saude.index");
    tela = await montar(Route.options.component!, "/", "/");
    await vi.waitFor(() => tela.tocar("Registrar consulta futura"));
    await vi.waitFor(() => expect(tela.texto()).toContain("Nova consulta"));
    await tela.enviar({});
    await conferir("c-animal", "Selecione o animal.");
    tela.tocar("Cancelar");
    await vi.waitFor(() => expect(tela.texto()).not.toContain("Nova consulta"));

    tela.tocar("Concluir");
    await vi.waitFor(() => expect(tela.texto()).toContain("Concluir e registrar"));
    await tela.enviar({});
    await conferir("c-nome-c1", "Preencha: medicamento.");
  });
});
