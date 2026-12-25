import { describe, expect, it } from "vitest";

import { triagemSchema } from "../../frontend/src/lib/schemas/triagem";

const completa = {
  motivoAdocao: "Companhia para a família",
  tipoAnimalDesejado: "Gato adulto",
  podeArcarCustosVet: true,
  adocaoParaPresente: false,
  tipoMoradia: "CASA",
  moradiaPropria: false,
  numAdultosCasa: 2,
  temCriancas: false,
  todosConcordamAdocao: true,
  janelasTeladas: false,
  acessoRua: "Sem acesso",
  murosSeguros: false,
  horasSozinho: "4 horas",
  responsavelViagem: "Um parente",
  alergicosNaCasa: false,
  planoMudanca: "O animal vai junto",
  historicoDevolucao: "Nunca",
  historicoPercaDescuido: "Nunca",
  cienteLongevidade: true,
  permiteVisitaProtetor: true,
  cienteNaoRepassar: true,
  teveAnimaisAntes: false,
  temOutrosAnimais: false,
};

describe("triagem", () => {
  it("sem tipo de moradia, pede a escolha em vez de responder pela pessoa", () => {
    expect(triagemSchema.safeParse(completa).success).toBe(true);
    const vazia = triagemSchema.safeParse({ ...completa, tipoMoradia: "" });
    expect(vazia.error?.flatten().fieldErrors).toEqual({
      tipoMoradia: ["Escolha o tipo de moradia."],
    });
  });
});
