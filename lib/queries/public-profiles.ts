import { Prisma, StatusAnimal, TipoPerfil } from "@prisma/client";
import type { Session } from "next-auth";

import { acessoAoAdotante, type AcessoAdotante, lerAdotante } from "@/lib/acesso-adotante";
import { SHOWCASE_PAGE_SIZE } from "@/lib/queries/animal-showcase";
import { prisma } from "@/lib/prisma";
import type { PublicProfileCatalogFilters } from "@/lib/schemas/public-profiles";
import { getAnimalTags } from "@/lib/tags";
import type { AdopterProfileDTO } from "@/lib/schemas/public-profiles";
import { normalizarNomeMunicipio } from "@/lib/municipios";
import { formatPublicFosterName, primeiroNome } from "@/lib/public-profile-name";

const publicOrganizationSelect = {
  id: true,
  razaoSocial: true,
  descricao: true,
  fotoUrl: true,
  endereco: true,
  cidade: true,
  estado: true,
} satisfies Prisma.OrganizacaoSelect;

const publicCatalogAnimalSelect = {
  id: true,
  nome: true,
  porte: true,
  sexo: true,
  idadeEstimada: true,
  castrado: true,
  status: true,
  fotos: {
    orderBy: [{ principal: "desc" }, { ordem: "asc" }],
    take: 1,
    select: { urlFoto: true },
  },
  especie: { select: { nome: true } },
  raca: { select: { nome: true } },
  registrosSaude: { select: { tipo: true } },
} satisfies Prisma.AnimalSelect;

export async function getPublicOrganizationProfile(
  id: string,
  filters: PublicProfileCatalogFilters,
) {
  const organization = await prisma.organizacao.findFirst({
    where: { id, usuario: { ativo: true } },
    select: publicOrganizationSelect,
  });

  if (!organization) return null;

  const where: Prisma.AnimalWhereInput = {
    organizacaoId: id,
    status: StatusAnimal.DISPONIVEL,
    especieId: filters.especieId,
    racaId: filters.racaId,
    porte: filters.porte,
    sexo: filters.sexo,
  };
  const availableOwnerScope: Prisma.AnimalWhereInput = {
    organizacaoId: id,
    status: StatusAnimal.DISPONIVEL,
  };
  const skip = (filters.page - 1) * SHOWCASE_PAGE_SIZE;

  const [animals, total, especies, racas] = await prisma.$transaction([
    prisma.animal.findMany({
      where,
      orderBy: [{ criadoEm: "desc" }, { nome: "asc" }],
      skip,
      take: SHOWCASE_PAGE_SIZE,
      select: publicCatalogAnimalSelect,
    }),
    prisma.animal.count({ where }),
    prisma.especie.findMany({
      where: { animais: { some: availableOwnerScope } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true },
    }),
    prisma.raca.findMany({
      where: { animais: { some: availableOwnerScope } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, especieId: true },
    }),
  ]);

  return {
    profile: {
      id: organization.id,
      tipo: "ORGANIZACAO" as const,
      nome: organization.razaoSocial,
      descricao: organization.descricao,
      fotoUrl: organization.fotoUrl,
      municipio: organization.cidade,
      uf: organization.estado,
      endereco: organization.endereco,
    },
    catalog: {
      animals: animals.map((animal) => ({
        id: animal.id,
        nome: animal.nome,
        porte: animal.porte,
        sexo: animal.sexo,
        idadeEstimada: animal.idadeEstimada,
        castrado: animal.castrado,
        status: animal.status,
        fotoPrincipal: animal.fotos[0]?.urlFoto ?? null,
        especie: animal.especie?.nome ?? null,
        raca: animal.raca?.nome ?? null,
        cidade: organization.cidade,
        responsavel: organization.razaoSocial,
        responsavelId: organization.id,
        responsavelTipo: "ORGANIZACAO" as const,
        tags: getAnimalTags(animal),
      })),
      filterOptions: { especies, racas },
      pagination: {
        page: filters.page,
        perPage: SHOWCASE_PAGE_SIZE,
        total,
        totalPages: Math.max(1, Math.ceil(total / SHOWCASE_PAGE_SIZE)),
      },
    },
  };
}

const publicFosterSelect = {
  id: true,
  nomeCompleto: true,
  descricao: true,
  fotoUrl: true,
  cidade: true,
  estado: true,
} satisfies Prisma.AcolhedorIndependenteSelect;

export async function getPublicFosterProfile(
  id: string,
  filters: PublicProfileCatalogFilters,
) {
  const foster = await prisma.acolhedorIndependente.findFirst({
    where: { id, usuario: { ativo: true } },
    select: publicFosterSelect,
  });
  if (!foster) return null;

  const where: Prisma.AnimalWhereInput = {
    acolhedorId: id,
    status: StatusAnimal.DISPONIVEL,
    especieId: filters.especieId,
    racaId: filters.racaId,
    porte: filters.porte,
    sexo: filters.sexo,
  };
  const availableOwnerScope: Prisma.AnimalWhereInput = {
    acolhedorId: id,
    status: StatusAnimal.DISPONIVEL,
  };
  const skip = (filters.page - 1) * SHOWCASE_PAGE_SIZE;
  const [animals, total, especies, racas] = await prisma.$transaction([
    prisma.animal.findMany({
      where,
      orderBy: [{ criadoEm: "desc" }, { nome: "asc" }],
      skip,
      take: SHOWCASE_PAGE_SIZE,
      select: publicCatalogAnimalSelect,
    }),
    prisma.animal.count({ where }),
    prisma.especie.findMany({
      where: { animais: { some: availableOwnerScope } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true },
    }),
    prisma.raca.findMany({
      where: { animais: { some: availableOwnerScope } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, especieId: true },
    }),
  ]);
  const publicName = formatPublicFosterName(foster.nomeCompleto);

  return {
    profile: {
      id: foster.id,
      tipo: "ACOLHEDOR" as const,
      nome: publicName,
      descricao: foster.descricao,
      fotoUrl: foster.fotoUrl,
      municipio: foster.cidade,
      uf: foster.estado,
    },
    catalog: {
      animals: animals.map((animal) => ({
        id: animal.id,
        nome: animal.nome,
        porte: animal.porte,
        sexo: animal.sexo,
        idadeEstimada: animal.idadeEstimada,
        castrado: animal.castrado,
        status: animal.status,
        fotoPrincipal: animal.fotos[0]?.urlFoto ?? null,
        especie: animal.especie?.nome ?? null,
        raca: animal.raca?.nome ?? null,
        cidade: foster.cidade,
        responsavel: publicName,
        responsavelId: foster.id,
        responsavelTipo: "ACOLHEDOR" as const,
        tags: getAnimalTags(animal),
      })),
      filterOptions: { especies, racas },
      pagination: {
        page: filters.page,
        perPage: SHOWCASE_PAGE_SIZE,
        total,
        totalPages: Math.max(1, Math.ceil(total / SHOWCASE_PAGE_SIZE)),
      },
    },
  };
}

const adopterPublicSelect = {
  id: true,
  nomeCompleto: true,
  cidade: true,
  estado: true,
  triagemConcluida: true,
  usuario: { select: { ativo: true } },
} satisfies Prisma.AdotanteSelect;

/** Nivel de acesso de quem esta vendo, ou null para o perfil publico. */
async function acessoDeQuemVe(
  targetId: string,
  session: Session | null,
): Promise<AcessoAdotante | null> {
  if (!session?.user?.id) return null;
  const viewer = await prisma.usuario.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      ativo: true,
      tipoPerfil: true,
      adotante: { select: { id: true } },
      organizacao: { select: { id: true } },
      acolhedor: { select: { id: true } },
    },
  });
  if (!viewer?.ativo) return null;
  if (viewer.tipoPerfil === TipoPerfil.ADMIN) return "COMPLETO";
  if (viewer.tipoPerfil === TipoPerfil.ADOTANTE) {
    return viewer.adotante?.id === targetId ? "COMPLETO" : null;
  }

  const ownership =
    viewer.tipoPerfil === TipoPerfil.ORGANIZACAO && viewer.organizacao
      ? { organizacaoId: viewer.organizacao.id }
      : viewer.tipoPerfil === TipoPerfil.ACOLHEDOR && viewer.acolhedor
        ? { acolhedorId: viewer.acolhedor.id }
        : null;
  return ownership && acessoAoAdotante(targetId, ownership);
}

export async function getAdopterProfile(
  targetId: string,
  session: Session | null,
): Promise<AdopterProfileDTO | null> {
  const acesso = await acessoDeQuemVe(targetId, session);
  if (!acesso) {
    const adopter = await prisma.adotante.findUnique({
      where: { id: targetId },
      select: adopterPublicSelect,
    });
    if (!adopter?.usuario.ativo) return null;
    return {
      access: "PUBLIC",
      id: adopter.id,
      nome: primeiroNome(adopter.nomeCompleto),
      municipio: adopter.cidade,
      uf: adopter.estado,
      triagemConcluida: adopter.triagemConcluida,
    };
  }

  const adopter = await lerAdotante(targetId, acesso);
  if (!adopter?.ativo) return null;

  // O telefone nao faz parte do perfil em nenhum nivel (contrato B2).
  const { identidade, contato, triagem } = adopter;
  return {
    access: "RESTRICTED",
    acesso,
    id: identidade.id,
    nome: identidade.nomeCompleto,
    municipio: identidade.cidade,
    uf: identidade.estado,
    triagemConcluida: identidade.triagemConcluida,
    enderecoAnalise:
      contato.endereco === null
        ? null
        : {
            endereco: contato.endereco,
            cep: contato.cep,
            cidade: identidade.cidade,
            estado: identidade.estado,
          },
    triagem: acesso === "EXPIRADO" ? null : triagem,
  };
}

export async function searchPublicOrganizations(term: string) {
  const normalized = normalizarNomeMunicipio(term);
  const organizations = await prisma.organizacao.findMany({
    where: {
      usuario: { ativo: true },
      razaoSocialNormalizada: { contains: normalized },
    },
    orderBy: { razaoSocial: "asc" },
    take: 10,
    select: { id: true, razaoSocial: true, cidade: true, estado: true },
  });
  return organizations.map((organization) => ({
    id: organization.id,
    nome: organization.razaoSocial,
    municipio: organization.cidade,
    uf: organization.estado,
  }));
}
