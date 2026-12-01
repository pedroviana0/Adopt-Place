// Opcoes do filtro de raca da vitrine. A raca pode ser escolhida sem escolher
// a especie antes: sem especie, aparecem as racas de todas, agrupadas por
// especie (SRD existe nas duas). O numero entre parenteses e quantos animais
// disponiveis a raca tem agora.

export interface RacaDoCatalogo {
  id: string;
  nome: string;
  especieId: string;
  disponiveis?: number;
}

export interface EspecieDoCatalogo {
  id: string;
  nome: string;
  racas: RacaDoCatalogo[];
}

export interface GrupoDeRacas {
  especie: string;
  racas: { id: string; rotulo: string }[];
}

export function opcoesDeRaca(
  especies: EspecieDoCatalogo[],
  especieId: string | undefined,
): GrupoDeRacas[] {
  return especies
    .filter((especie) => !especieId || especie.id === especieId)
    .filter((especie) => especie.racas.length > 0)
    .map((especie) => ({
      especie: especie.nome,
      racas: especie.racas.map((raca) => ({
        id: raca.id,
        rotulo: raca.disponiveis === undefined ? raca.nome : `${raca.nome} (${raca.disponiveis})`,
      })),
    }));
}

export function especieDaRaca(especies: EspecieDoCatalogo[], racaId: string): string | undefined {
  return especies.find((especie) => especie.racas.some((raca) => raca.id === racaId))?.id;
}
