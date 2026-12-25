import { afterEach, describe, expect, it, vi } from "vitest";

import { adopterScreeningSchema } from "@/lib/schemas/adotante";
import { salvarTriagem } from "../../frontend/src/lib/data/usuarios";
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
  afterEach(() => vi.unstubAllGlobals());

  it("o servidor aceita as duas opcionais sem resposta e recusa as demais", async () => {
    const enviado = async (extra: object) => {
      const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
      vi.stubGlobal("fetch", fetch);
      await salvarTriagem({ ...completa, ...extra } as Parameters<typeof salvarTriagem>[0]);
      return adopterScreeningSchema.safeParse(JSON.parse(String(fetch.mock.calls[0][1].body)));
    };
    expect((await enviado({ janelasTeladas: null, murosSeguros: null })).success).toBe(true);
    const recusada = await enviado({ temCriancas: null });
    expect(Object.keys(recusada.error?.flatten().fieldErrors ?? {})).toEqual(["temCriancas"]);
  });

  it("sem tipo de moradia, pede a escolha em vez de responder pela pessoa", () => {
    expect(triagemSchema.safeParse(completa).success).toBe(true);
    const vazia = triagemSchema.safeParse({ ...completa, tipoMoradia: "" });
    expect(vazia.error?.flatten().fieldErrors).toEqual({
      tipoMoradia: ["Escolha o tipo de moradia."],
    });
  });
});
