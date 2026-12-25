import { createElement } from "../../frontend/node_modules/react";
import { afterEach, expect, it, vi } from "vitest";

import { montar, navegadorMinimo } from "../../frontend/src/lib/montar-de-teste";

const especies = [
  { id: "e1", nome: "Cachorro", racas: [{ id: "r1", nome: "Poodle" }] },
  { id: "e2", nome: "Coelho", racas: [] },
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

afterEach(() => vi.unstubAllGlobals());

it("trocar a espécie manda a raça vazia como null, que é o que o servidor aceita", async () => {
  const gravacoes: unknown[] = [];
  for (const [nome, valor] of Object.entries(navegadorMinimo())) vi.stubGlobal(nome, valor);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "PATCH") gravacoes.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify(url.startsWith("/api/catalogos") ? { especies } : { animal }));
    }),
  );
  const { AnimalForm } = await import("../../frontend/src/components/app/AnimalForm");
  const tela = await montar(
    () => createElement(AnimalForm, { mode: "edit", animal } as never),
    "/",
    "/",
  );
  await vi.waitFor(() => tela.escolher(0, "e2"));
  await vi.waitFor(() => expect(tela.texto()).toContain("Selecione a raça"));
  // O aviso do Select vem depois do desenho.
  await new Promise((pronto) => setTimeout(pronto, 50));
  await tela.enviar({});
  expect(gravacoes).toMatchObject([{ especieId: "e2", racaId: null }]);
  await tela.desmontar();
});
