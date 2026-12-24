import { TipoPerfil } from "@prisma/client";
import { compare, getRounds, hashSync } from "bcryptjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  authorizeCredentials,
  INACTIVE_ACCOUNT_MESSAGE,
} from "@/lib/auth-credentials";
import { JANELA_MS, MAX_FALHAS, resetarReservaDeLogin } from "@/lib/login-rate-limit";
import { prisma } from "@/lib/prisma";

vi.mock("bcryptjs", async (importActual) => {
  const actual = await importActual<typeof import("bcryptjs")>();
  const real = (actual as unknown as { default: typeof actual }).default;
  return { ...real, compare: vi.fn(real.compare) };
});

type CredentialUser = {
  id: string;
  email: string;
  senhaHash: string;
  tipoPerfil: TipoPerfil;
  ativo: boolean;
  criadoEm: Date;
  adotante: { id: string } | null;
  organizacao: { id: string } | null;
  acolhedor: { id: string } | null;
};

const findUser = prisma.usuario.findUnique as unknown as {
  mockResolvedValue(value: CredentialUser | null): void;
};

const activeOrganization: CredentialUser = {
  id: "user-1",
  email: "org@example.com",
  senhaHash: hashSync("valid-password", 4),
  tipoPerfil: TipoPerfil.ORGANIZACAO,
  ativo: true,
  criadoEm: new Date("2026-01-01T00:00:00.000Z"),
  adotante: null,
  organizacao: { id: "org-1" },
  acolhedor: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  resetarReservaDeLogin();
  vi.stubEnv("NEXTAUTH_SECRET", "segredo-de-teste");
  // Aqui a tabela do limite esta fora do ar: estes testes cobrem a reserva em
  // memoria. A contagem no banco e testada em __tests__/integration.
  const erro = new Error("falha ao gravar org@example.com");
  vi.mocked(prisma.tentativaLogin.deleteMany).mockRejectedValue(erro);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("credentials authorization", () => {
  it("authenticates valid credentials and returns only session-safe identity fields", async () => {
    findUser.mockResolvedValue(activeOrganization);

    const result = await authorizeCredentials({
      email: " ORG@EXAMPLE.COM ",
      password: "valid-password",
    });

    expect(result).toEqual({
      id: "user-1",
      email: "org@example.com",
      tipoPerfil: TipoPerfil.ORGANIZACAO,
      ativo: true,
      adotanteId: null,
      organizacaoId: "org-1",
      acolhedorId: null,
    });
    expect(result).not.toHaveProperty("senhaHash");
    expect(result).not.toHaveProperty("criadoEm");
  });

  it("rejects invalid credentials without exposing whether the account exists", async () => {
    findUser.mockResolvedValue(activeOrganization);

    await expect(
      authorizeCredentials({
        email: "org@example.com",
        password: "wrong-password",
      }),
    ).resolves.toBeNull();
  });

  it("answers an inactive account with a wrong password like any invalid login", async () => {
    findUser.mockResolvedValue({ ...activeOrganization, ativo: false });

    // Sem a senha certa, a conta desativada nao pode confirmar que o e-mail existe.
    await expect(
      authorizeCredentials({ email: "org@example.com", password: "wrong-password" }),
    ).resolves.toBeNull();
  });

  it("locks an e-mail after repeated failures and unlocks after the window", async () => {
    findUser.mockResolvedValue(activeOrganization);
    const agora = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(agora);

    for (let i = 0; i < MAX_FALHAS; i++) {
      await authorizeCredentials({ email: "org@example.com", password: "wrong-password" });
    }

    // Travado: nem a senha certa entra, e a resposta e a mesma da senha errada.
    await expect(
      authorizeCredentials({ email: "org@example.com", password: "valid-password" }),
    ).resolves.toBeNull();

    vi.spyOn(Date, "now").mockReturnValue(agora + JANELA_MS + 1);
    await expect(
      authorizeCredentials({ email: "org@example.com", password: "valid-password" }),
    ).resolves.toMatchObject({ id: "user-1" });
  });

  it("resets the failure count after a successful login", async () => {
    findUser.mockResolvedValue(activeOrganization);
    for (let i = 0; i < MAX_FALHAS - 1; i++) {
      await authorizeCredentials({ email: "org@example.com", password: "wrong-password" });
    }
    await authorizeCredentials({ email: "org@example.com", password: "valid-password" });
    await authorizeCredentials({ email: "org@example.com", password: "wrong-password" });

    await expect(
      authorizeCredentials({ email: "org@example.com", password: "valid-password" }),
    ).resolves.toMatchObject({ id: "user-1" });
  });

  it("conta tambem o IP que vem no cabecalho configurado", async () => {
    findUser.mockResolvedValue(null);
    vi.mocked(prisma.tentativaLogin.deleteMany).mockResolvedValue({ count: 0 });
    vi.mocked(prisma.tentativaLogin.update).mockResolvedValue({ falhas: 1 } as never);
    const chaves = async (email: string, ip?: string) => {
      vi.mocked(prisma.tentativaLogin.update).mockClear();
      await authorizeCredentials(
        { email, password: "x" },
        { headers: new Headers(ip ? { "x-ip-de-teste": ip } : {}) },
      );
      return vi.mocked(prisma.tentativaLogin.update).mock.calls.map(([args]) => args.where.chave);
    };

    vi.stubEnv("LOGIN_IP_HEADER", "x-ip-de-teste");
    const [ipDaPrimeira, emailDaPrimeira] = await chaves("a@example.com", "203.0.113.9");
    const [ipDaSegunda, emailDaSegunda] = await chaves("b@example.com", "203.0.113.9");
    expect(ipDaSegunda).toBe(ipDaPrimeira);
    expect(emailDaSegunda).not.toBe(emailDaPrimeira);
    expect((await chaves("a@example.com", "203.0.113.10"))[0]).not.toBe(ipDaPrimeira);
    expect(await chaves("a@example.com")).toEqual([emailDaPrimeira]);
  });

  it("blocks an inactive account after the correct password", async () => {
    findUser.mockResolvedValue({
      ...activeOrganization,
      ativo: false,
    });

    await expect(
      authorizeCredentials({
        email: "org@example.com",
        password: "valid-password",
      }),
    ).rejects.toThrow(INACTIVE_ACCOUNT_MESSAGE);
  });

  it("keeps the password limit when the counting table is unavailable, without logging personal data", async () => {
    findUser.mockResolvedValue(activeOrganization);
    await authorizeCredentials({ email: "org@example.com", password: "wrong-password" });

    const logged = vi.mocked(console.error).mock.calls.flat().map(String).join(" ");
    expect(logged).toContain("Limite de login");
    expect(logged).not.toContain("org@example.com");
  });

  it("spends the same bcrypt cost as a real account when there is none or it is locked (SEC-02)", async () => {
    findUser.mockResolvedValue(null);
    for (let i = 0; i <= MAX_FALHAS; i++) {
      await authorizeCredentials({ email: "ninguem@example.com", password: "x" });
    }

    const hashes = vi.mocked(compare).mock.calls.map(([, hash]) => hash);
    expect(hashes).toHaveLength(MAX_FALHAS + 1);
    // 12 e o custo usado no cadastro (lib/actions/auth-register.ts).
    expect(hashes.map((hash) => getRounds(hash))).toEqual(hashes.map(() => 12));
  }, 20_000);

  it("rejects a non-existent account without revealing it (SEC-02)", async () => {
    findUser.mockResolvedValue(null);

    // Mesmo retorno (null) que uma senha errada de conta existente. A
    // implementacao ainda roda um bcrypt compare contra um hash descartavel,
    // para o tempo de resposta nao denunciar que o e-mail nao esta cadastrado.
    await expect(
      authorizeCredentials({
        email: "ninguem@example.com",
        password: "qualquer-senha",
      }),
    ).resolves.toBeNull();
  });
});
