import { describe, expect, it } from "vitest";

import type { FavoritoDTO } from "../../frontend/src/lib/data/favoritos";
import {
  filtroVazio,
  filtrarFavoritos,
  filtroAtivo,
  opcoesDosFavoritos,
} from "../../frontend/src/lib/favoritos-filtro";

function favorito(
  animalId: string,
  animal: Partial<FavoritoDTO["animal"]>,
): FavoritoDTO {
  return {
    animalId,
    criadoEm: "2026-12-01T12:00:00.000Z",
    animal: {
      id: animalId,
      nome: "Sem nome",
      status: "DISPONIVEL",
      idadeEstimada: null,
      especie: "Cachorro",
      raca: null,
      porte: "M",
      sexo: "M",
      castrado: false,
      fotoPrincipal: null,
      responsavel: null,
      responsavelId: null,
      responsavelTipo: null,
      cidade: null,
      tags: [],
      ...animal,
    },
  };
}

const lista: FavoritoDTO[] = [
  favorito("1", { nome: "Thor", especie: "Cachorro", porte: "G", sexo: "M", raca: "Labrador Retriever", cidade: "Volta Redonda" }),
  favorito("2", { nome: "Amélie", especie: "Gato", porte: "P", sexo: "F", raca: "Sem raça definida (SRD)", cidade: "Barra Mansa" }),
  favorito("3", { nome: "Bela", especie: "Cachorro", porte: "G", sexo: "F", raca: "Pastor Alemão", cidade: "Resende" }),
  favorito("4", { nome: "Nino", especie: "Gato", porte: "M", sexo: "M", raca: "Bengal", cidade: "Volta Redonda" }),
];

const ids = (itens: FavoritoDTO[]) => itens.map((item) => item.animalId);

describe("filtro dos favoritos", () => {
  it("sem filtro devolve tudo, na mesma ordem", () => {
    expect(ids(filtrarFavoritos(lista, filtroVazio()))).toEqual(["1", "2", "3", "4"]);
    expect(filtroAtivo(filtroVazio())).toBe(false);
  });

  it("filtra pela raca", () => {
    expect(ids(filtrarFavoritos(lista, { raca: "Pastor Alemão" }))).toEqual(["3"]);
  });

  it("filtra pela cidade", () => {
    expect(ids(filtrarFavoritos(lista, { cidade: "Volta Redonda" }))).toEqual(["1", "4"]);
  });

  it("filtra pelo porte", () => {
    expect(ids(filtrarFavoritos(lista, { porte: "G" }))).toEqual(["1", "3"]);
  });

  it("combina porte, raca e cidade", () => {
    const filtro = { porte: "G", cidade: "Resende" };
    expect(ids(filtrarFavoritos(lista, filtro))).toEqual(["3"]);
    expect(filtroAtivo(filtro)).toBe(true);
    expect(ids(filtrarFavoritos(lista, { ...filtro, raca: "Labrador Retriever" }))).toEqual([]);
  });

  it("monta as opcoes so com o que existe nos favoritos", () => {
    expect(opcoesDosFavoritos(lista)).toEqual({
      portes: ["P", "M", "G"],
      racas: ["Bengal", "Labrador Retriever", "Pastor Alemão", "Sem raça definida (SRD)"],
      cidades: ["Barra Mansa", "Resende", "Volta Redonda"],
    });
  });
});
