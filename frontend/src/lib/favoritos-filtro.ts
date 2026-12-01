import type { FavoritoDTO } from "./data/favoritos";

// Busca e filtros da tela "Meus favoritos". Roda no navegador sobre a lista
// ja carregada: quem curtiu muitos animais no Feels acha um deles sem nova
// ida ao servidor.

export interface FiltroFavoritos {
  busca: string;
  especie?: string;
  porte?: string;
  sexo?: string;
}

export function filtroVazio(): FiltroFavoritos {
  return { busca: "" };
}

export function filtroAtivo(filtro: FiltroFavoritos): boolean {
  return Boolean(filtro.busca.trim() || filtro.especie || filtro.porte || filtro.sexo);
}

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function filtrarFavoritos(itens: FavoritoDTO[], filtro: FiltroFavoritos): FavoritoDTO[] {
  const termo = normalizar(filtro.busca);
  return itens.filter(({ animal }) => {
    if (filtro.especie && animal.especie !== filtro.especie) return false;
    if (filtro.porte && animal.porte !== filtro.porte) return false;
    if (filtro.sexo && animal.sexo !== filtro.sexo) return false;
    if (!termo) return true;
    return [animal.nome, animal.raca, animal.cidade, animal.responsavel].some(
      (campo) => campo && normalizar(campo).includes(termo),
    );
  });
}

const ORDEM_PORTE = ["P", "M", "G"];
const ORDEM_SEXO = ["M", "F"];

// So oferece no filtro o que existe nos favoritos, para nenhuma opcao
// devolver lista vazia.
export function opcoesDosFavoritos(itens: FavoritoDTO[]) {
  const presentes = (campo: "especie" | "porte" | "sexo") =>
    new Set(itens.map(({ animal }) => animal[campo]).filter((v): v is string => Boolean(v)));
  const portes = presentes("porte");
  const sexos = presentes("sexo");
  return {
    especies: [...presentes("especie")].sort((a, b) => a.localeCompare(b, "pt-BR")),
    portes: ORDEM_PORTE.filter((p) => portes.has(p)),
    sexos: ORDEM_SEXO.filter((s) => sexos.has(s)),
  };
}
