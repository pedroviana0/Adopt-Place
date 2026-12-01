import type { FavoritoDTO } from "./data/favoritos";

// Filtros da tela "Meus favoritos". Quem curtiu muitos animais no Feels
// muitas vezes nao lembra o nome do animal, entao a tela filtra pelo que se
// lembra dele: porte, raca e cidade. Roda no navegador sobre a lista ja
// carregada, sem nova ida ao servidor.

const CAMPOS = ["porte", "raca", "cidade"] as const;
type Campo = (typeof CAMPOS)[number];

export type FiltroFavoritos = Partial<Record<Campo, string>>;

export function filtroVazio(): FiltroFavoritos {
  return {};
}

export function filtroAtivo(filtro: FiltroFavoritos): boolean {
  return CAMPOS.some((campo) => Boolean(filtro[campo]));
}

export function quantosFiltros(filtro: FiltroFavoritos): number {
  return CAMPOS.filter((campo) => Boolean(filtro[campo])).length;
}

export function filtrarFavoritos(itens: FavoritoDTO[], filtro: FiltroFavoritos): FavoritoDTO[] {
  return itens.filter(({ animal }) =>
    CAMPOS.every((campo) => !filtro[campo] || animal[campo] === filtro[campo]),
  );
}

const ORDEM_PORTE = ["P", "M", "G"];

// So oferece no filtro o que existe nos favoritos, para nenhuma opcao
// devolver lista vazia.
export function opcoesDosFavoritos(itens: FavoritoDTO[]) {
  const presentes = (campo: Campo) =>
    new Set(itens.map(({ animal }) => animal[campo]).filter((v): v is string => Boolean(v)));
  const emOrdemAlfabetica = (campo: Campo) =>
    [...presentes(campo)].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const portes = presentes("porte");
  return {
    portes: ORDEM_PORTE.filter((p) => portes.has(p)),
    racas: emOrdemAlfabetica("raca"),
    cidades: emOrdemAlfabetica("cidade"),
  };
}
