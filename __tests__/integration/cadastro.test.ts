import { randomUUID } from "node:crypto";

import { temBancoLocal } from "./apoio/schema-proprio";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as buscar } from "@/app/api/busca/organizacoes/route";
import { POST } from "@/app/api/cadastro/[tipo]/route";
import { GET as lerPerfil, PATCH as editarPerfil } from "@/app/api/perfil/route";
import { GET as perfilPublico } from "@/app/api/perfis/organizacao/[id]/route";
import { getServerSession } from "@/lib/auth";
import { authorizeCredentials } from "@/lib/auth-credentials";
import { depoisDaResposta } from "@/lib/depois-da-resposta";
import { VERSOES_LEGAIS } from "@/lib/legal";
import { descreverErro } from "@/lib/log-seguro";
import { prisma } from "@/lib/prisma";

vi.unmock("@/lib/prisma");
vi.setConfig({ testTimeout: 60_000 });

const CPF = "52998224725";
const CNPJ = "04252011000110";

const enviar = (
  tipo: "organizacao" | "adotante",
  campos: Record<string, unknown>,
  headers: Record<string, string> = {},
) =>
  POST(
    new Request(`http://localhost/api/cadastro/${tipo}`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        email: `cadastro-${randomUUID()}@example.com`,
        password: "senha-de-teste",
        telefone: "24999999999",
        endereco: "Rua A",
        cep: "27255000",
        municipioId: "3306305",
        aceitaTermos: true,
        cientePrivacidade: true,
        maiorDeIdade: true,
        versaoTermos: VERSOES_LEGAIS.termos,
        versaoPrivacidade: VERSOES_LEGAIS.privacidade,
        ...campos,
      }),
    }),
    { params: Promise.resolve({ tipo }) },
  );
const ong = (campos: Record<string, unknown> = {}, headers?: Record<string, string>) =>
  enviar(
    "organizacao",
    {
    razaoSocial: "Patinhas Unidas",
    responsavelNome: "Ana Silva",
    semCnpj: true,
    responsavelCpf: CPF,
    instagram: "@patinhas",
    ...campos,
  },
    headers,
  );
const editar = (corpo: unknown) =>
  editarPerfil(
    new Request("http://localhost/api/perfil", { method: "PATCH", body: JSON.stringify(corpo) }),
  );

describe.skipIf(!temBancoLocal)("cadastro no Postgres", () => {
  beforeAll(async () => {
    await prisma.municipio.create({
      data: {
        codigoIbge: "3306305",
        nome: "Volta Redonda",
        nomeNormalizado: "volta redonda",
        uf: "RJ",
        latitude: -22.52,
        longitude: -44.1,
      },
    });
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    // Provedor de CEP fora do ar: nenhum teste usa a rede.
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sem rede")));
    await prisma.usuario.deleteMany();
  });
  afterAll(() => prisma.$disconnect());

  it("publicado sem envio configurado: a conta nasce, entra e so o log conta a falha", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      for (const APP_URL of ["", "https://teste.example.com"]) {
        vi.stubEnv("APP_URL", APP_URL);
        vi.stubEnv("RESEND_API_KEY", "");
        const email = `cadastro-${randomUUID()}@example.com`;
        await prisma.usuario.deleteMany();
        expect((await ong({ email })).status).toBe(201);
        const [[tarefa]] = vi.mocked(depoisDaResposta).mock.calls.splice(0);
        await tarefa().catch((erro) => console.error(descreverErro(erro)));
        expect(await authorizeCredentials({ email, password: "senha-de-teste" })).toMatchObject({
          email,
        });
      }
      const registrado = JSON.stringify(log.mock.calls);
      expect(registrado).toContain("SEM_APP_URL");
      expect(registrado).toContain("SEM_CONFIGURACAO");
      expect(registrado).not.toMatch(/@example|token|teste\.example/);
    } finally {
      log.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it("por IP: 10 cadastros por hora, so com LOGIN_IP_HEADER", async () => {
    const tentar = async () => (await ong({ cep: "1" }, { "x-ip": "203.0.113.7" })).status;
    const cadastrar = async () => (await ong({}, { "x-ip": "203.0.113.7" })).status;
    vi.stubEnv("LOGIN_IP_HEADER", "x-ip");
    try {
      // Formulario mal preenchido nao conta.
      expect(await tentar()).toBe(400);
      const status = await Promise.all(Array.from({ length: 12 }, cadastrar));
      expect(status.filter((s) => s === 429)).toHaveLength(2);
      expect(status.filter((s) => s === 201)).toHaveLength(1);
      const outro = await ong({}, { "x-ip": "203.0.113.8" });
      expect(outro.status).toBe(409);
      vi.stubEnv("LOGIN_IP_HEADER", "");
      expect(await cadastrar()).toBe(409);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("uma ONG por CPF, mesmo com cadastros simultaneos; adotante pode ter o mesmo CPF", async () => {
    const respostas = await Promise.all([ong(), ong(), ong()]);
    expect(respostas.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    for (const resposta of respostas.filter((r) => r.status === 409)) {
      expect((await resposta.json()).error).toMatchObject({
        code: "CPF_ALREADY_EXISTS",
        fieldErrors: { responsavelCpf: [expect.any(String)] },
      });
    }
    expect(await prisma.usuario.count()).toBe(1);
    expect(await prisma.aceiteLegal.count()).toBe(3);

    const adotante = await enviar("adotante", { nomeCompleto: "Ana Silva", cpf: CPF });
    expect(adotante.status).toBe(201);
  });

  it("falha ao gravar os aceites nao deixa conta para tras", async () => {
    await expect(
      prisma.usuario.create({
        data: {
          email: "metade@example.com",
          senhaHash: "x",
          tipoPerfil: "ADMIN",
          aceites: {
            create: [
              { documento: "TERMOS", versao: "1" },
              { documento: "TERMOS", versao: "1" },
            ],
          },
        },
      }),
    ).rejects.toThrow();
    expect(await prisma.usuario.count()).toBe(0);
  });

  it("CPF do responsavel aparece so para a propria conta, e o CNPJ entra uma vez", async () => {
    const { user } = await (await ong()).json();
    expect(JSON.stringify(user)).not.toContain(CPF);
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: user.id } } as never);

    const { profile } = await (await lerPerfil()).json();
    expect(profile).toMatchObject({ cnpj: null, responsavelCpf: CPF, instagram: "@patinhas" });

    const id = user.profileId;
    const publicas = await Promise.all([
      perfilPublico(new Request(`http://localhost/api/perfis/organizacao/${id}`), {
        params: Promise.resolve({ id }),
      }),
      buscar(new Request("http://localhost/api/busca/organizacoes?q=patinhas")),
    ]);
    for (const resposta of publicas) {
      expect(resposta.status).toBe(200);
      const texto = await resposta.text();
      expect(texto).toContain("Patinhas Unidas");
      expect(texto).not.toContain(CPF);
      expect(texto).not.toContain("responsavelCpf");
    }

    const status = await Promise.all([editar({ cnpj: CNPJ }), editar({ cnpj: "11222333000181" })]);
    expect(status.map((r) => r.status).sort()).toEqual([200, 400]);
    const salva = await prisma.organizacao.findUniqueOrThrow({ where: { id } });
    expect(salva.responsavelCpf).toBe(CPF);
    expect([CNPJ, "11222333000181"]).toContain(salva.cnpj);
    expect((await editar({ cnpj: CNPJ })).status).toBe(400);
  });

  it("CNPJ de outra organizacao da 409", async () => {
    expect(
      (await ong({ semCnpj: false, cnpj: CNPJ, responsavelCpf: undefined })).status,
    ).toBe(201);
    const { user } = await (await ong()).json();
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: user.id } } as never);
    const resposta = await editar({ cnpj: CNPJ });
    expect(resposta.status).toBe(409);
    expect((await resposta.json()).error.code).toBe("CNPJ_ALREADY_EXISTS");
  });
});
