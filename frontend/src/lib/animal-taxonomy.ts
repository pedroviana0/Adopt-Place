import type { PublicCatalog } from "./data/catalogos";

type SpeciesOption = PublicCatalog["especies"][number];
type BreedOption = SpeciesOption["racas"][number];

export function getBreedsForSpecies(species: SpeciesOption[], speciesId: string): BreedOption[] {
  return species.find((option) => option.id === speciesId)?.racas ?? [];
}

export function validateAnimalTaxonomy(
  species: SpeciesOption[],
  speciesId: string,
  breedId: string | null | undefined,
): string | null {
  const selectedSpecies = species.find((option) => option.id === speciesId);
  if (!selectedSpecies) return "Selecione uma espécie válida.";
  if (breedId && !selectedSpecies.racas.some((breed) => breed.id === breedId)) {
    return "A raça selecionada não pertence à espécie informada.";
  }
  return null;
}

export function changeAnimalSpecies(
  _selection: { especieId: string; racaId?: string | null },
  especieId: string,
): { especieId: string; racaId: null } {
  return { especieId, racaId: null };
}

// Mesmos nomes canônicos que o servidor compara (spec 013, RF-18).
const ESPECIES_COM_IDADE_MINIMA = ["Cachorro", "Gato"];

/** Cão e gato só são anunciados com 90 dias ou mais. */
export function pedeIdadeMinima(species: SpeciesOption[], speciesId: string): boolean {
  const nome = species.find((option) => option.id === speciesId)?.nome;
  return nome !== undefined && ESPECIES_COM_IDADE_MINIMA.includes(nome);
}
