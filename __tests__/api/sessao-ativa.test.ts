import { StatusAnimal, TipoPerfil } from "@prisma/client";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Quem ja estava logado perde o acesso quando a conta e desativada ou deixa de
 * existir. Aqui `lib/auth` e o de verdade: so o NextAuth, que le o cookie, e
 * simulado, sempre com o que foi gravado no login (conta ativa).
 */
const { lerCookie, rotaDoNextAuth } = vi.hoisted(() => ({
  lerCookie: vi.fn(),
  rotaDoNextAuth: vi.fn(),
}));

vi.unmock("@/lib/auth");
vi.mock("next-auth", () => ({
  default: () => ({
    auth: lerCookie,
    signIn: vi.fn(),
    signOut: vi.fn(),
    handlers: { GET: rotaDoNextAuth, POST: rotaDoNextAuth },
  }),
  AuthError: class extends Error {},
}));

import { GET as authGet, POST as authPost } from "@/app/api/auth/[...nextauth]/route";
import { DELETE as deleteAnimalRoute } from "@/app/api/animais/gerenciados/[id]/route";
import { GET as listAnimals } from "@/app/api/animais/gerenciados/route";
import { DELETE as deleteFavorite } from "@/app/api/favoritos/[animalId]/route";
import { GET as listFavorites } from "@/app/api/favoritos/route";
import { DELETE as deleteDocument } from "@/app/api/saude/documentos/[id]/route";
import { GET as openDocument } from "@/app/api/saude/documentos/[id]/arquivo/route";
import { GET as readSession } from "@/app/api/session/route";
import { GET as listRequests, POST as createRequest } from "@/app/api/solicitacoes/route";
import { deleteAnimal } from "@/lib/actions/animais";
import { toggleFavorite } from "@/lib/actions/favoritos";
import { requireCompletedScreening } from "@/lib/actions/request-guards";
import { createAdoptionRequest } from "@/lib/actions/solicitacoes";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getHealthOverview } from "@/lib/queries/health-dashboard";
import { getConversationList } from "@/lib/queries/mensagens";
import { authorizeProfileImageUpload } from "@/lib/upload-router";

const animalId = "cm00000000000000000013001";
const perfilId = "cm00000000000000000013002";

type Conta = { ativo: boolean } | null;

/** Cookie emitido com a conta ativa; `conta` e o que o banco diz agora. */
function entrarComo(tipoPerfil: TipoPerfil, conta: Conta) {
  const perfil = (tipo: TipoPerfil) => (tipoPerfil === tipo ? { id: perfilId } : null);
  lerCookie.mockResolvedValue({
    expires: "2099-01-01T00:00:00.000Z",
    user: {
      id: "user-1",
      email: "pessoa@example.com",
      tipoPerfil,
      ativo: true,
      adotanteId: perfil(TipoPerfil.ADOTANTE)?.id ?? null,
      organizacaoId: perfil(TipoPerfil.ORGANIZACAO)?.id ?? null,
      acolhedorId: perfil(TipoPerfil.ACOLHEDOR)?.id ?? null,
    },
  });
  vi.mocked(prisma.usuario.findUnique).mockResolvedValue(
    (conta && {
      id: "user-1",
      email: "pessoa@example.com",
      tipoPerfil,
      ativo: conta.ativo,
      adotante: perfil(TipoPerfil.ADOTANTE),
      organizacao: perfil(TipoPerfil.ORGANIZACAO),
      acolhedor: perfil(TipoPerfil.ACOLHEDOR),
    }) as never,
  );
}

const comId = (id: string) => ({ params: Promise.resolve({ id, animalId: id }) });
const pedido = (caminho: string, corpo?: unknown) =>
  new NextRequest(`http://localhost${caminho}`, {
    method: corpo ? "POST" : "GET",
    ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });

const nadaFoiTocado = () => {
  for (const modelo of [
    prisma.favorito,
    prisma.solicitacaoAdocao,
    prisma.animal,
    prisma.documentoSaude,
    prisma.conversaParticipante,
    prisma.adotante,
  ]) {
    for (const operacao of Object.values(modelo)) expect(operacao).not.toHaveBeenCalled();
  }
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("getServerSession", () => {
  it("usa o valor atual da conta, numa consulta por chave primaria", async () => {
    entrarComo(TipoPerfil.ADOTANTE, { ativo: true });
    expect((await getServerSession())?.user).toMatchObject({ id: "user-1", ativo: true });
    expect(prisma.usuario.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.usuario.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "user-1" } }),
    );

    entrarComo(TipoPerfil.ADOTANTE, { ativo: false });
    expect((await getServerSession())?.user.ativo).toBe(false);
  });

  it("o perfil vem do banco, e nao do cookie", async () => {
    entrarComo(TipoPerfil.ADMIN, { ativo: true });
    vi.mocked(prisma.usuario.findUnique).mockResolvedValue({
      ativo: true,
      tipoPerfil: TipoPerfil.ADOTANTE,
    } as never);
    expect((await getServerSession())?.user.tipoPerfil).toBe(TipoPerfil.ADOTANTE);
  });

  it("conta que nao existe mais fica sem sessao", async () => {
    entrarComo(TipoPerfil.ADOTANTE, null);
    expect(await getServerSession()).toBeNull();
  });

  it("sem cookie, nem consulta o banco", async () => {
    lerCookie.mockResolvedValue(null);
    expect(await getServerSession()).toBeNull();
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });

  it("falha do banco nega o acesso", async () => {
    entrarComo(TipoPerfil.ADOTANTE, { ativo: true });
    vi.mocked(prisma.usuario.findUnique).mockRejectedValue(new Error("banco fora"));
    await expect(getServerSession()).rejects.toThrow();
    await expect(toggleFavorite(animalId)).rejects.toThrow();
    nadaFoiTocado();
  });
});

describe("/api/auth/session", () => {
  it("nao devolve sessao de conta desativada", async () => {
    entrarComo(TipoPerfil.ADOTANTE, { ativo: false });
    for (const responder of [authGet, authPost]) {
      expect(await (await responder(pedido("/api/auth/session"))).json()).toBeNull();
    }
    expect(rotaDoNextAuth).not.toHaveBeenCalled();
  });

  it("devolve a sessao da conta ativa e deixa as outras rotas com o NextAuth", async () => {
    entrarComo(TipoPerfil.ADOTANTE, { ativo: true });
    const sessao = await (await authGet(pedido("/api/auth/session"))).json();
    expect(sessao.user.id).toBe("user-1");

    rotaDoNextAuth.mockResolvedValue(new Response("csrf"));
    expect(await (await authGet(pedido("/api/auth/csrf"))).text()).toBe("csrf");
  });
});

describe.each([
  ["desativada", { ativo: false }],
  ["inexistente", null],
] as [string, Conta][])("conta %s, com sessao ja aberta", (_nome, conta) => {
  const status = conta ? 403 : 401;

  it("adotante: favoritos e solicitacoes, leitura e escrita", async () => {
    entrarComo(TipoPerfil.ADOTANTE, conta);
    const respostas = [
      await readSession(),
      await listFavorites(),
      await deleteFavorite(pedido("/"), comId(animalId)),
      await listRequests(),
      await createRequest(pedido("/api/solicitacoes", { animalId })),
    ];
    expect(respostas.map((r) => r.status)).toEqual(respostas.map(() => status));

    expect(await toggleFavorite(animalId)).toHaveProperty("error");
    expect(await createAdoptionRequest(animalId)).toHaveProperty("error");
    await expect(requireCompletedScreening(perfilId)).rejects.toThrow();
    await expect(getConversationList()).rejects.toThrow();
    nadaFoiTocado();
  });

  it("responsavel: animais, documento de saude e upload", async () => {
    entrarComo(TipoPerfil.ORGANIZACAO, conta);
    const respostas = [
      await listAnimals(pedido("/api/animais/gerenciados")),
      await deleteAnimalRoute(pedido("/"), comId(animalId)),
      await openDocument(pedido("/"), comId(animalId)),
      await deleteDocument(pedido("/"), comId(animalId)),
    ];
    expect(respostas.map((r) => r.status)).toEqual(respostas.map(() => status));

    expect(await deleteAnimal(animalId)).toHaveProperty("error");
    await expect(getHealthOverview()).rejects.toThrow();
    await expect(
      authorizeProfileImageUpload({}, [{ name: "foto.png", type: "image/png", size: 10 }]),
    ).rejects.toThrow();
    nadaFoiTocado();
  });
});

it("conta ativa continua entrando", async () => {
  entrarComo(TipoPerfil.ADOTANTE, { ativo: true });
  vi.mocked(prisma.adotante.findUnique).mockResolvedValue({ triagemConcluida: true } as never);
  vi.mocked(prisma.animal.findUnique).mockResolvedValue({ status: StatusAnimal.ADOTADO } as never);
  expect(await toggleFavorite(animalId)).toEqual({ favorited: true });
  expect(await createAdoptionRequest(animalId)).toEqual({
    error: "Animal indisponível para adoção",
  });

  entrarComo(TipoPerfil.ORGANIZACAO, { ativo: true });
  await expect(
    authorizeProfileImageUpload({}, [{ name: "foto.png", type: "image/png", size: 10 }]),
  ).resolves.toMatchObject({ responsavelId: perfilId });
});
