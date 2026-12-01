import { describe, expect, it } from "vitest";

import { isCanonicalBreedForSpecies } from "@/lib/animal-catalog";
import { ANIMAIS_DEMO, SENINHA, type AnimalDemo } from "@/prisma/demo-animais";

// Banco de imagens da demonstracao (banca 02/12/2026): cada animal tem duas
// fotos do MESMO individuo, com a raca e a cor batendo com o que o cadastro
// diz, e nenhuma foto se repete entre animais.
const todos: AnimalDemo[] = [...ANIMAIS_DEMO, SENINHA];

describe("animais de demonstracao do seed", () => {
  it("tem 36 animais mais a Seninha", () => {
    expect(ANIMAIS_DEMO).toHaveLength(36);
    expect(SENINHA.nome).toBe("Seninha");
    expect(SENINHA.especie).toBe("Gato");
  });

  it("mantem os eixos do seed: especie alterna a cada 1, sexo a cada 2", () => {
    ANIMAIS_DEMO.forEach((animal, i) => {
      expect(animal.especie, `animal ${i}`).toBe(i % 2 === 0 ? "Cachorro" : "Gato");
      expect(animal.sexo, `animal ${i}`).toBe((i >> 1) % 2 === 0 ? "M" : "F");
    });
  });

  it("nao repete nome dentro da mesma especie", () => {
    for (const especie of ["Cachorro", "Gato"] as const) {
      const nomes = todos.filter((a) => a.especie === especie).map((a) => a.nome);
      expect(new Set(nomes).size).toBe(nomes.length);
    }
  });

  it("usa so racas do catalogo canonico da especie", () => {
    for (const animal of todos) {
      expect(isCanonicalBreedForSpecies(animal.especie, animal.raca), animal.nome).toBe(true);
    }
  });

  it("usa um individuo diferente por animal, com duas fotos dele", () => {
    const individuos = todos.map((a) => a.individuo);
    expect(new Set(individuos).size).toBe(todos.length);
    for (const animal of todos) {
      expect(animal.fotos, animal.nome).toHaveLength(2);
    }
  });

  it("nao repete nenhuma foto entre animais", () => {
    const urls = todos.flatMap((a) => a.fotos.map((f) => f.url));
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("serve fotos em https de host conhecido, com autor e licenca", () => {
    for (const animal of todos) {
      for (const foto of animal.fotos) {
        expect(foto.url, animal.nome).toMatch(/^https:\/\/(upload|thumb)\.wikimedia\.org\//);
        expect(foto.autor.trim(), animal.nome).not.toBe("");
        expect(foto.licenca.trim(), animal.nome).not.toBe("");
        expect(foto.pagina, animal.nome).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      }
    }
  });

  it("tem porte coerente: gato nunca e grande", () => {
    for (const animal of todos) {
      expect(["P", "M", "G"]).toContain(animal.porte);
      if (animal.especie === "Gato") expect(animal.porte, animal.nome).not.toBe("G");
    }
  });

  it("mantem a Seninha tricolor, como no caso da spec 009", () => {
    expect(SENINHA.cor).toBe("Tricolor");
    expect(SENINHA.sexo).toBe("F");
  });
});
