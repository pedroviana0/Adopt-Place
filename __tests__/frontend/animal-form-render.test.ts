import { createElement } from "../../frontend/node_modules/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { montar, navegadorMinimo } from "../../frontend/src/lib/montar-de-teste";

const especies = [
  { id: "e1", nome: "Cachorro", racas: [{ id: "r1", nome: "Poodle" }] },
  { id: "e2", nome: "Coelho", racas: [] },
  { id: "e3", nome: "Gato", racas: [{ id: "r3", nome: "Siamês" }] },
];
const animal = {
  id: "a1",
  nome: "Luke",
  porte: "P",
  sexo: "M",
  cor: "Branco",
  castrado: true,
  status: "EM_CUIDADOS",
  especie: especies[0],
  raca: especies[0].racas[0],
  fotos: [],
};

let gravacoes: unknown[];
let recusa: object | null;
let tela: Awaited<ReturnType<typeof montar>>;

beforeEach(async () => {
  gravacoes = [];
  recusa = null;
  for (const [nome, valor] of Object.entries(navegadorMinimo())) vi.stubGlobal(nome, valor);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "PATCH" && recusa) {
        return new Response(JSON.stringify({ error: recusa }), { status: 409 });
      }
      if (init?.method === "PATCH") gravacoes.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify(url.startsWith("/api/catalogos") ? { especies } : { animal }));
    }),
  );
  const { AnimalForm } = await import("../../frontend/src/components/app/AnimalForm");
  tela = await montar(
    () => createElement(AnimalForm, { mode: "edit", animal } as never),
    "/",
    "/",
  );
});
afterEach(async () => {
  await tela.desmontar();
  vi.unstubAllGlobals();
});

// O aviso do Select vem depois do desenho.
const pausa = () => new Promise((pronto) => setTimeout(pronto, 50));

it("trocar a espécie manda a raça vazia como null, que é o que o servidor aceita", async () => {
  await vi.waitFor(() => tela.escolher(0, "e2"));
  await vi.waitFor(() => expect(tela.texto()).toContain("Selecione a raça"));
  await pausa();
  await tela.enviar({});
  expect(gravacoes).toMatchObject([{ especieId: "e2", racaId: null }]);
});

it("voltar à espécie anterior não mostra a raça de antes: o que se vê é o que se grava", async () => {
  await vi.waitFor(() => tela.escolher(0, "e3"));
  await vi.waitFor(() => tela.escolher(1, "r3"));
  await vi.waitFor(() => expect(tela.textoDe("animal-breed")).toBe("Siamês"));
  await pausa();
  for (const especie of ["e1", "e3"]) {
    tela.escolher(0, especie);
    await pausa();
    expect(tela.textoDe("animal-breed")).toBe("Selecione a raça");
  }
  await tela.enviar({});
  expect(gravacoes).toMatchObject([{ especieId: "e3", racaId: null }]);

  // E a raça continua podendo ser escolhida.
  tela.escolher(1, "r3");
  await vi.waitFor(() => expect(tela.textoDe("animal-breed")).toBe("Siamês"));
  await tela.enviar({});
  expect(gravacoes[1]).toMatchObject({ especieId: "e3", racaId: "r3" });
});

it("com pedido aprovado, explica no campo, leva aos pedidos e mantém o que foi digitado", async () => {
  await vi.waitFor(() => tela.escolher(0, "e1"));
  recusa = { code: "ADOPTION_IN_PROGRESS", message: "Conclua ou desfaça pelo pedido." };
  await tela.enviar({ "animal-color": "Caramelo" });
  await vi.waitFor(() => expect(tela.texto()).toContain("Conclua ou desfaça pelo pedido."));
  await vi.waitFor(() => expect(tela.foco()).toBe("animal-status"));
  expect(tela.texto()).toContain("Ver os pedidos de adoção (abre em outra aba)");

  recusa = null;
  await tela.enviar({});
  expect(gravacoes).toMatchObject([{ cor: "Caramelo" }]);
  await vi.waitFor(() => expect(tela.texto()).not.toContain("Conclua ou desfaça pelo pedido."));
});
