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

  it("busca pelo nome sem diferenciar acento nem maiuscula", () => {
    expect(ids(filtrarFavoritos(lista, { ...filtroVazio(), busca: "  AMELIE " }))).toEqual(["2"]);
  });

  it("busca tambem pela raca e pela cidade", () => {
    expect(ids(filtrarFavoritos(lista, { ...filtroVazio(), busca: "pastor alemao" }))).toEqual(["3"]);
    expect(ids(filtrarFavoritos(lista, { ...filtroVazio(), busca: "volta" }))).toEqual(["1", "4"]);
  });

  it("filtra por especie, porte e sexo combinados", () => {
    const filtro = { ...filtroVazio(), especie: "Cachorro", porte: "G", sexo: "F" };
    expect(ids(filtrarFavoritos(lista, filtro))).toEqual(["3"]);
    expect(filtroAtivo(filtro)).toBe(true);
  });

  it("monta as opcoes so com o que existe nos favoritos", () => {
    expect(opcoesDosFavoritos(lista)).toEqual({
      especies: ["Cachorro", "Gato"],
      portes: ["P", "M", "G"],
      sexos: ["M", "F"],
    });
  });
});
