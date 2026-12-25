import { PrecisaoCoordenada, TipoPerfil } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("bcryptjs", () => ({
  hash: vi.fn().mockResolvedValue("senha-hash"),
}));

vi.mock("@/lib/localizacao", () => ({
  camposDeLocalizacao: vi.fn(() => ({
    cep: "27200-000",
    cidade: "Volta Redonda",
    estado: "RJ",
    municipioId: "3306305",
    latitude: -22.52,
    longitude: -44.1,
    precisaoCoordenada: PrecisaoCoordenada.MUNICIPIO,
  })),
  resolverLocalizacaoOuFalhar: vi.fn().mockResolvedValue({
    cep: "27200-000",
    cidade: "Volta Redonda",
    estado: "RJ",
    municipioId: "3306305",
    latitude: -22.52,
    longitude: -44.1,
    precisaoCoordenada: PrecisaoCoordenada.MUNICIPIO,
    logradouro: null,
    bairro: null,
  }),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-ip": "203.0.113.7" }) }));
vi.mock("@/lib/login-rate-limit", async (original) => ({
  ...(await original<typeof import("@/lib/login-rate-limit")>()),
  podeCadastrar: vi.fn(),
}));

import { createOrganizationAccount, registerAdopter } from "@/lib/actions/auth-register";
import { VERSOES_LEGAIS } from "@/lib/legal";
import { podeCadastrar } from "@/lib/login-rate-limit";
import { prisma } from "@/lib/prisma";

const findUser = vi.mocked(prisma.usuario.findUnique);
const findOrganization = vi.mocked(prisma.organizacao.findUnique);
const createUser = vi.mocked(prisma.usuario.create);

beforeEach(() => {
  vi.clearAllMocks();
  findUser.mockResolvedValue(null);
  findOrganization.mockResolvedValue(null);
  createUser.mockResolvedValue({
    id: "user-1",
    email: "org@example.com",
    tipoPerfil: TipoPerfil.ORGANIZACAO,
    ativo: true,
    organizacao: { id: "org-1" },
  } as never);
});

describe("createOrganizationAccount", () => {
  it("grava a razao social normalizada pelo helper compartilhado", async () => {
    await createOrganizationAccount({
      email: "org@example.com",
      password: "SenhaSegura123!",
      razaoSocial: "  PROTEÇÃO   À VIDA  ",
      semCnpj: false,
      cnpj: "12345678000199",
      telefone: "24999999999",
      endereco: "Rua A",
      cep: "27200-000",
      responsavelNome: "Ana Responsavel",
      capacidadeMaxima: 20,
      aceitaTermos: true,
      cientePrivacidade: true,
      maiorDeIdade: true,
      versaoTermos: VERSOES_LEGAIS.termos,
      versaoPrivacidade: VERSOES_LEGAIS.privacidade,
    });

    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizacao: {
            create: expect.objectContaining({
              razaoSocial: "  PROTEÇÃO   À VIDA  ",
              razaoSocialNormalizada: "protecao a vida",
            }),
          },
        }),
      }),
    );
  });
});

it("registerAdopter respeita o limite de cadastros por IP", async () => {
  vi.stubEnv("LOGIN_IP_HEADER", "x-ip");
  vi.mocked(podeCadastrar).mockResolvedValue(false);
  const formulario = new FormData();
  for (const [campo, valor] of Object.entries({
    email: "ana@example.com",
    password: "SenhaSegura123!",
    nomeCompleto: "Ana Silva",
    cpf: "52998224725",
    telefone: "24999999999",
    endereco: "Rua A",
    cep: "27255000",
    aceitaTermos: "on",
    cientePrivacidade: "on",
    maiorDeIdade: "on",
    versaoTermos: VERSOES_LEGAIS.termos,
    versaoPrivacidade: VERSOES_LEGAIS.privacidade,
  })) {
    formulario.set(campo, valor);
  }
  const estado = await registerAdopter({ ok: false }, formulario);
  expect(JSON.stringify(estado)).toContain("Muitas tentativas");
  expect(podeCadastrar).toHaveBeenCalledWith("203.0.113.7");
  expect(createUser).not.toHaveBeenCalled();
  vi.unstubAllEnvs();
});
