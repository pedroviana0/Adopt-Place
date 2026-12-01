import { describe, expect, it } from "vitest";

import { especieDaRaca, opcoesDeRaca } from "../../frontend/src/lib/opcoes-raca";

const especies = [
  {
    id: "e1",
    nome: "Cachorro",
    racas: [
      { id: "r1", nome: "Golden Retriever", especieId: "e1", disponiveis: 2 },
      { id: "r2", nome: "Sem raça definida (SRD)", especieId: "e1", disponiveis: 9 },
    ],
  },
  {
    id: "e2",
    nome: "Gato",
    racas: [
      { id: "r3", nome: "Bengal", especieId: "e2", disponiveis: 1 },
      { id: "r4", nome: "Sem raça definida (SRD)", especieId: "e2" },
    ],
  },
];

describe("opcoes de raca da vitrine", () => {
  it("sem especie escolhida, lista as racas de todas as especies, agrupadas", () => {
    expect(opcoesDeRaca(especies, undefined)).toEqual([
      {
        especie: "Cachorro",
        racas: [
          { id: "r1", rotulo: "Golden Retriever (2)" },
          { id: "r2", rotulo: "Sem raça definida (SRD) (9)" },
        ],
      },
      {
        especie: "Gato",
        racas: [
          { id: "r3", rotulo: "Bengal (1)" },
          { id: "r4", rotulo: "Sem raça definida (SRD)" },
        ],
      },
    ]);
  });

  it("com especie escolhida, lista so as racas dela", () => {
    expect(opcoesDeRaca(especies, "e2").map((grupo) => grupo.especie)).toEqual(["Gato"]);
  });

  it("descobre a especie da raca escolhida, para o filtro ficar coerente", () => {
    expect(especieDaRaca(especies, "r3")).toBe("e2");
    expect(especieDaRaca(especies, "nao-existe")).toBeUndefined();
  });
});
