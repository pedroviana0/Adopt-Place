import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import { ANIMAIS_DEMO, SENINHA } from "@/prisma/demo-animais";
import {
  ANIMAL_DA_BANCA,
  HISTORICO_ORGANIZACAO,
  VINCULOS,
  createDemoBanca,
  historicoGenerico,
} from "@/prisma/demo-banca";

// O seed entrega os animais aos responsaveis em blocos de 4 (indice >> 2), e a
// Organizacao de Teste e o primeiro responsavel. A Seninha e sempre dela.
const daOrganizacao = new Set([
  ...ANIMAIS_DEMO.filter((_, i) => (i >> 2) % 4 === 0).map((a) => a.nome),
  SENINHA.nome,
]);

describe("trava de createDemoBanca", () => {
  it.each([
    ["sem a marca", null, 0],
    ["com cadastro fora do dominio ficticio", { demo: true }, 1],
  ])("recusa banco %s, antes de ler ou gravar qualquer dado", async (_caso, marca, reais) => {
    vi.stubEnv("DATABASE_URL", "postgresql://u:s@127.0.0.1:5432/teste");
    vi.stubEnv("SEED_APAGAR_CADASTROS", "");
    const usados: string[] = [];
    const conhecidos: Record<string, unknown> = {
      configuracaoAmbiente: { findUnique: async () => marca },
      usuario: { count: async () => reais },
    };
    const banco = new Proxy(conhecidos, {
      get(alvo, modelo: string) {
        usados.push(modelo);
        return alvo[modelo];
      },
    }) as unknown as PrismaClient;

    await expect(createDemoBanca(banco)).rejects.toThrow("Seed recusado");
    expect(usados.filter((modelo) => !(modelo in conhecidos))).toEqual([]);
    vi.unstubAllEnvs();
  });
});

describe("dados da banca no seed", () => {
  it("o animal da banca e os animais com historico a mao sao da Organizacao de Teste", () => {
    expect(daOrganizacao.has(ANIMAL_DA_BANCA)).toBe(true);
    for (const nome of Object.keys(HISTORICO_ORGANIZACAO)) {
      expect(daOrganizacao.has(nome), nome).toBe(true);
    }
    for (const [a, b] of VINCULOS) {
      expect(daOrganizacao.has(a), a).toBe(true);
      expect(daOrganizacao.has(b), b).toBe(true);
    }
  });

  it("deixa cuidados atrasados para varios ensaios (um por ensaio no P5)", () => {
    const atrasados = Object.values(HISTORICO_ORGANIZACAO)
      .flat()
      .filter((r) => r.proxima !== undefined && r.proxima < 0);
    expect(atrasados.length).toBeGreaterThanOrEqual(5);
  });

  it("tem um teste positivo para a Central de Saude mostrar", () => {
    const positivos = Object.values(HISTORICO_ORGANIZACAO)
      .flat()
      .filter((r) => r.tipo === "TESTE_DOENCA" && r.resultado === "POSITIVO");
    expect(positivos).toHaveLength(1);
  });

  it("o animal da banca tem vacina, vermifugo, teste e tratamento para a ficha (A2/P4)", () => {
    const tipos = new Set(HISTORICO_ORGANIZACAO[ANIMAL_DA_BANCA].map((r) => r.tipo));
    expect(tipos).toEqual(
      new Set(["VACINA", "CONTROLE_PARASITAS", "TESTE_DOENCA", "MEDICAMENTO_TRATAMENTO"]),
    );
  });

  it("varia as etiquetas da vitrine: nem todos vacinados, nem nenhum", () => {
    const vacinados = ANIMAIS_DEMO.filter((a, i) =>
      historicoGenerico(a, i).some((r) => r.tipo === "VACINA"),
    ).length;
    expect(vacinados).toBeGreaterThan(ANIMAIS_DEMO.length / 2);
    expect(vacinados).toBeLessThan(ANIMAIS_DEMO.length);
  });

  it("registro com proxima dose nunca vem antes da aplicacao", () => {
    const todos = [
      ...Object.values(HISTORICO_ORGANIZACAO).flat(),
      ...ANIMAIS_DEMO.flatMap((a, i) => historicoGenerico(a, i)),
    ];
    for (const r of todos) {
      if (r.proxima !== undefined) expect(r.proxima, r.nome).toBeGreaterThan(-r.ha);
    }
  });
});
