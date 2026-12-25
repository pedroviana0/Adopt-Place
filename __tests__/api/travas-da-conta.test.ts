import { StatusAnimal, TipoPerfil } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { mockContaEmDia } from "@/__tests__/apoio/conta";
import { PATCH as editarAnimal } from "@/app/api/animais/gerenciados/[id]/route";
import { POST as pedirAdocao } from "@/app/api/solicitacoes/route";
import { updateAnimal, updateAnimalStatus } from "@/lib/actions/animais";
import { createAdoptionRequest } from "@/lib/actions/solicitacoes";
import { getServerSession } from "@/lib/auth";
import { aceitesAtuais } from "@/lib/legal";
import { prisma } from "@/lib/prisma";
import type { AnimalInput } from "@/lib/schemas/animal";

const animalId = "cm00000000000000000014001";
const perfilId = "cm00000000000000000014002";

const animal = (status: StatusAnimal): AnimalInput => ({
  nome: "Luna",
  especieId: "cm00000000000000000014003",
  porte: "M",
  sexo: "F",
  cor: "Caramelo",
  castrado: true,
  descricao: "Docil e brincalhona",
  status,
});

function entrarComo(tipoPerfil: TipoPerfil) {
  const adotante = tipoPerfil === TipoPerfil.ADOTANTE;
  vi.mocked(getServerSession).mockResolvedValue({
    user: {
      id: "user-1",
      tipoPerfil,
      ativo: true,
      adotanteId: adotante ? perfilId : null,
      organizacaoId: adotante ? null : perfilId,
    },
  } as never);
  vi.mocked(prisma.usuario.findUnique).mockResolvedValue({
    ativo: true,
    tipoPerfil,
    adotante: adotante ? { id: perfilId } : null,
    organizacao: adotante ? null : { id: perfilId },
    acolhedor: null,
  } as never);
}

const patch = (status: StatusAnimal) =>
  editarAnimal(
    new Request("http://localhost", { method: "PATCH", body: JSON.stringify(animal(status)) }),
    { params: Promise.resolve({ id: animalId }) },
  );
const animalEsta = (status: StatusAnimal) =>
  vi.mocked(prisma.animal.findUnique).mockResolvedValue({
    organizacaoId: perfilId,
    acolhedorId: null,
    status,
  } as never);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(prisma.fotoAnimal.count).mockResolvedValue(2);
  vi.mocked(prisma.especie.findUnique).mockResolvedValue({ id: "e", nome: "Cachorro" } as never);
  vi.mocked(prisma.adotante.findUnique).mockResolvedValue({ triagemConcluida: true } as never);
});

describe.each([
  ["EMAIL_NOT_CONFIRMED", { emailConfirmadoEm: null }],
  ["TERMS_PENDING", { aceites: [] }],
  ["TERMS_PENDING", { aceites: aceitesAtuais().map((a) => ({ ...a, versao: "antiga" })) }],
])("conta com %s (caso %#)", (code, conta) => {
  beforeEach(() => mockContaEmDia(conta));

  it("nao publica animal, pela rota nem pelas actions", async () => {
    entrarComo(TipoPerfil.ORGANIZACAO);
    animalEsta(StatusAnimal.EM_CUIDADOS);
    const resposta = await patch(StatusAnimal.DISPONIVEL);
    expect(resposta.status).toBe(403);
    expect((await resposta.json()).error).toEqual({ code, message: expect.any(String) });
    expect(await updateAnimal(animalId, animal(StatusAnimal.DISPONIVEL))).toMatchObject({ code });
    expect(await updateAnimalStatus(animalId, StatusAnimal.DISPONIVEL)).toMatchObject({ code });
    expect(prisma.animal.update).not.toHaveBeenCalled();
  });

  it("continua editando animal sem publicar, inclusive o ja anunciado", async () => {
    entrarComo(TipoPerfil.ORGANIZACAO);
    animalEsta(StatusAnimal.EM_CUIDADOS);
    expect((await patch(StatusAnimal.EM_CUIDADOS)).status).toBe(200);
    animalEsta(StatusAnimal.DISPONIVEL);
    expect((await patch(StatusAnimal.DISPONIVEL)).status).toBe(200);
  });

  it("nao pede adocao, pela rota nem pela action", async () => {
    entrarComo(TipoPerfil.ADOTANTE);
    animalEsta(StatusAnimal.DISPONIVEL);
    const resposta = await pedirAdocao(
      new Request("http://localhost", { method: "POST", body: JSON.stringify({ animalId, orientacaoConfirmada: true }) }),
    );
    expect(resposta.status).toBe(403);
    expect((await resposta.json()).error.code).toBe(code);
    expect(await createAdoptionRequest({ animalId, orientacaoConfirmada: true })).toMatchObject({ code });
    expect(prisma.solicitacaoAdocao.create).not.toHaveBeenCalled();
  });
});
