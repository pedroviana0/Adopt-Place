import {
  PrismaClient,
  TipoPerfil,
  Porte,
  Sexo,
  SituacaoLT,
  StatusAnimal,
  StatusCuidadoPlanejado,
  TipoCuidadoPlanejado,
  TipoRegistroSaude,
  PrecisaoCoordenada,
  Prisma,
} from "@prisma/client";
import { randomBytes } from "node:crypto";

import bcrypt from "bcryptjs";

import { aceitesAtuais } from "../lib/legal";
import { normalizarNomeMunicipio } from "../lib/municipios";
import { ANIMAIS_DEMO, SENINHA, type AnimalDemo } from "./demo-animais";
import { createDemoBanca } from "./demo-banca";
import { exigirBancoDemo, lerAutorizacaoDoSeed, SeedRecusadoError } from "./demo-guard";
import { descreverBanco } from "./endereco-do-banco";
import { seedMunicipios } from "./seed-municipios";

const prisma = new PrismaClient();

async function clearTestData(): Promise<void> {
  await prisma.$transaction([
    prisma.mensagemAdocao.deleteMany(),
    prisma.conversaParticipante.deleteMany(),
    prisma.conversaAdocao.deleteMany(),
    prisma.documentoSaude.deleteMany(),
    prisma.cuidadoPlanejado.deleteMany(),
    prisma.favorito.deleteMany(),
    prisma.solicitacaoAdocao.deleteMany(),
    prisma.animalRelacionado.deleteMany(),
    prisma.registroSaude.deleteMany(),
    prisma.fotoAnimal.deleteMany(),
    prisma.animal.deleteMany(),
    prisma.larTemporario.deleteMany(),
    prisma.raca.deleteMany(),
    prisma.especie.deleteMany(),
    prisma.vacinaCatalogo.deleteMany(),
    prisma.doencaCatalogo.deleteMany(),
    prisma.account.deleteMany(),
    prisma.session.deleteMany(),
    prisma.verificationToken.deleteMany(),
    prisma.tentativaLogin.deleteMany(),
    prisma.tokenConta.deleteMany(),
    prisma.aceiteLegal.deleteMany(),
    prisma.adotante.deleteMany(),
    prisma.organizacao.deleteMany(),
    prisma.acolhedorIndependente.deleteMany(),
    prisma.usuario.deleteMany(),
  ]);
}

// Responsaveis espalhados por cidades diferentes: sem isso todos os animais
// ficam a mesma distancia e a ordenacao do Feels nao aparece na tela.
// Distancias a partir de Volta Redonda: 0, 8, 10, 36 e 60 km.
const CIDADES = {
  voltaRedonda: { codigoIbge: "3306305", cep: "27255000" },
  barraMansa: { codigoIbge: "3300407", cep: "27310000" },
  pinheiral: { codigoIbge: "3303955", cep: "27197000" },
  resende: { codigoIbge: "3304201", cep: "27511030" },
  angraDosReis: { codigoIbge: "3300100", cep: "23900570" },
} as const;

type ChaveCidade = keyof typeof CIDADES;

/**
 * Localizacao pronta a partir da tabela de municipios, sem chamar o provedor
 * de CEP: o seed precisa rodar offline e o provedor nunca foi fonte de
 * coordenada de qualquer forma.
 */
async function localizacaoDe(chave: ChaveCidade) {
  const { codigoIbge, cep } = CIDADES[chave];
  const municipio = await prisma.municipio.findUnique({ where: { codigoIbge } });

  if (!municipio) {
    throw new Error(
      `Municipio ${codigoIbge} ausente. Rode o seed de municipios antes.`,
    );
  }

  return {
    cep,
    cidade: municipio.nome,
    estado: municipio.uf,
    municipioId: municipio.codigoIbge,
    latitude: municipio.latitude,
    longitude: municipio.longitude,
    precisaoCoordenada: PrecisaoCoordenada.MUNICIPIO,
  };
}

/** Conta de demonstracao ja nasce com e-mail confirmado e aceite em dia. */
const contaPronta = () => ({
  ativo: true,
  emailConfirmadoEm: new Date(),
  aceites: { create: aceitesAtuais() },
});

async function createDemoUsers(senha: string): Promise<void> {
  const senhaHash = await bcrypt.hash(senha, 12);
  // A senha da demo e publica. A do administrador e sorteada e nao e exibida:
  // ninguem entra nessa conta. Para ter um administrador, use `admin:criar`.
  const senhaHashAdmin = await bcrypt.hash(randomBytes(32).toString("base64url"), 12);

  await prisma.usuario.create({
    data: {
      email: "admin.teste@example.com",
      senhaHash: senhaHashAdmin,
      tipoPerfil: TipoPerfil.ADMIN,
      ...contaPronta(),
    },
  });

  await prisma.usuario.create({
    data: {
      email: "organizacao.teste@example.com",
      senhaHash,
      tipoPerfil: TipoPerfil.ORGANIZACAO,
      ...contaPronta(),
      organizacao: {
        create: {
          razaoSocial: "Organização de Teste AdoptPlace",
          razaoSocialNormalizada: normalizarNomeMunicipio(
            "Organização de Teste AdoptPlace",
          ),
          descricao: "Proteção responsável e adoção consciente em Volta Redonda.",
          cnpj: "10000000000100",
          telefone: "(24) 90000-0001",
          endereco: "Rua Cem, 100",
          responsavelNome: "Responsavel de Teste",
          ...(await localizacaoDe("voltaRedonda")),
        },
      },
    },
  });

  await prisma.usuario.create({
    data: {
      email: "organizacao.resende@example.com",
      senhaHash,
      tipoPerfil: TipoPerfil.ORGANIZACAO,
      ...contaPronta(),
      organizacao: {
        create: {
          razaoSocial: "Abrigo Serra da Bocaina",
          razaoSocialNormalizada: normalizarNomeMunicipio(
            "Abrigo Serra da Bocaina",
          ),
          cnpj: "10000000000280",
          telefone: "(24) 90000-0005",
          endereco: "Avenida Albino Rodrigues Neves, 300",
          responsavelNome: "Coordenacao do Abrigo",
          descricao: "Abrigo regional dedicado ao cuidado e à adoção responsável.",
          ...(await localizacaoDe("resende")),
        },
      },
    },
  });

  await prisma.usuario.create({
    data: {
      email: "acolhedor.teste@example.com",
      senhaHash,
      tipoPerfil: TipoPerfil.ACOLHEDOR,
      ...contaPronta(),
      acolhedor: {
        create: {
          nomeCompleto: "Acolhedor de Teste",
          cpf: "10000000000",
          telefone: "(24) 90000-0002",
          endereco: "Rua Vinte e Um, 45",
          descricao: "Acolhimento familiar temporário para cães e gatos.",
          ...(await localizacaoDe("barraMansa")),
        },
      },
    },
  });

  await prisma.usuario.create({
    data: {
      email: "acolhedor.angra@example.com",
      senhaHash,
      tipoPerfil: TipoPerfil.ACOLHEDOR,
      ...contaPronta(),
      acolhedor: {
        create: {
          nomeCompleto: "Acolhedora da Ilha",
          cpf: "40000000000",
          telefone: "(24) 90000-0006",
          endereco: "Estrada do Contorno, 88",
          descricao: "Lar temporário independente na Costa Verde.",
          ...(await localizacaoDe("angraDosReis")),
        },
      },
    },
  });

  await prisma.usuario.create({
    data: {
      email: "adotante.aprovado@example.com",
      senhaHash,
      tipoPerfil: TipoPerfil.ADOTANTE,
      ...contaPronta(),
      adotante: {
        create: {
          nomeCompleto: "Adotante Aprovado de Teste",
          cpf: "20000000000",
          telefone: "(24) 90000-0003",
          endereco: "Rua Trinta e Tres, 12",
          triagemConcluida: true,
          ...(await localizacaoDe("voltaRedonda")),
        },
      },
    },
  });

  await prisma.usuario.create({
    data: {
      email: "adotante.pendente@example.com",
      senhaHash,
      tipoPerfil: TipoPerfil.ADOTANTE,
      ...contaPronta(),
      adotante: {
        create: {
          nomeCompleto: "Adotante Pendente de Teste",
          cpf: "30000000000",
          telefone: "(24) 90000-0004",
          endereco: "Rua Sete, 7",
          triagemConcluida: false,
          ...(await localizacaoDe("pinheiral")),
        },
      },
    },
  });
}

const DESCRICOES = [
  "Dócil e cheio de energia, adora companhia.",
  "Carinhoso e tranquilo, ideal para apartamento.",
  "Companheiro e obediente, já socializado.",
  "Curioso e brincalhão, cheio de personalidade.",
  "Calmo e caseiro, perfeito para dias tranquilos.",
  "Filhote esperto e afetuoso, aprende rápido.",
  "Sociável com outros animais e com crianças.",
  "Resgatado com muito cuidado, pronto para um lar.",
];

// Spec 009: dois lares temporarios ficticios da organizacao de teste,
// localizada pelo e-mail (nao pela ordem de CNPJ, que pode mudar).
type LaresDemo = { organizacaoId: string; ids: string[] } | null;

async function createDemoLaresTemporarios(): Promise<LaresDemo> {
  const organizacao = await prisma.organizacao.findFirst({
    where: { usuario: { email: "organizacao.teste@example.com" } },
    select: { id: true },
  });
  if (!organizacao) return null;

  const lares = await Promise.all(
    [
      {
        nomeTutor: "Maria Aparecida Souza",
        telefone: "24999990001",
        endereco: "Rua Trinta e Três, 120, Vila Santa Cecília",
        cidade: "Volta Redonda",
        observacoes: "Prefere gatos. Tem quintal telado.",
      },
      {
        nomeTutor: "João Batista Lima",
        telefone: "24999990002",
        endereco: "Avenida Joaquim Leite, 45, Centro",
        cidade: "Barra Mansa",
        observacoes: null,
      },
    ].map((dados) =>
      prisma.larTemporario.create({
        data: { ...dados, organizacaoId: organizacao.id },
        select: { id: true },
      }),
    ),
  );
  return { organizacaoId: organizacao.id, ids: lares.map((lar) => lar.id) };
}

async function createDemoAnimals(lares: LaresDemo): Promise<void> {
  // Distribuir entre responsaveis de cidades diferentes e o que faz a
  // ordenacao por distancia aparecer: com todos na mesma cidade, todo cartao
  // mostraria a mesma distancia.
  const [organizacoes, acolhedores] = await Promise.all([
    prisma.organizacao.findMany({ orderBy: { cnpj: "asc" }, select: { id: true } }),
    prisma.acolhedorIndependente.findMany({ orderBy: { cpf: "asc" }, select: { id: true } }),
  ]);

  const responsaveis = [
    ...organizacoes.map((o) => ({ organizacaoId: o.id, acolhedorId: null })),
    ...acolhedores.map((a) => ({ organizacaoId: null, acolhedorId: a.id })),
  ];

  if (responsaveis.length === 0) return;

  const cachorro = await prisma.especie.create({ data: { nome: "Cachorro" } });
  const gato = await prisma.especie.create({ data: { nome: "Gato" } });
  const especieIds = { Cachorro: cachorro.id, Gato: gato.id };

  // So as racas usadas pelos animais de demonstracao; o restante do catalogo
  // canonico entra pelo ensureAnimalCatalog na primeira consulta da API.
  const racaIds = new Map<string, string>();
  for (const animal of [...ANIMAIS_DEMO, SENINHA]) {
    const chave = `${animal.especie}|${animal.raca}`;
    if (racaIds.has(chave)) continue;
    const raca = await prisma.raca.create({
      data: { especieId: especieIds[animal.especie], nome: animal.raca },
      select: { id: true },
    });
    racaIds.set(chave, raca.id);
  }
  const dadosDoAnimal = (animal: AnimalDemo) => ({
    nome: animal.nome,
    especieId: especieIds[animal.especie],
    racaId: racaIds.get(`${animal.especie}|${animal.raca}`) ?? null,
    porte: Porte[animal.porte],
    sexo: Sexo[animal.sexo],
    cor: animal.cor,
    idadeEstimada: animal.idadeEstimada,
    // Duas fotos do mesmo individuo: um animal anunciado precisa do minimo
    // da regra de publicacao, senao o proprio dado de teste viola o produto.
    fotos: {
      create: animal.fotos.map((foto, ordem) => ({
        urlFoto: foto.url,
        principal: ordem === 0,
        ordem,
      })),
    },
  });

  // Spec 009: situacao de LT em ciclo de periodo 3, que nao se alinha com
  // especie (2), sexo (4) nem responsavel (16). Os EM_LT da organizacao de
  // teste rodam entre LT1, LT2 e "sem registro", para os tres badges e o card
  // "Em LT sem registro" terem dado.
  const SITUACOES_LT = [SituacaoLT.NAO_SE_APLICA, SituacaoLT.PROCURANDO, SituacaoLT.EM_LT];
  const vinculos = [...(lares?.ids ?? []), null];
  let proximoVinculo = 0;

  for (const [i, animal] of ANIMAIS_DEMO.entries()) {
    // Tres eixos independentes, por periodos que nao se alinham: especie troca
    // a cada 1, sexo a cada 2 (ambos ja na ordem de ANIMAIS_DEMO), responsavel
    // a cada 4. Assim cada responsavel recebe as quatro combinacoes.
    const responsavel = responsaveis[(i >> 2) % responsaveis.length];

    // Acolhedor nao tem LT (D6).
    const situacaoLT = responsavel.organizacaoId
      ? SITUACOES_LT[i % SITUACOES_LT.length]
      : SituacaoLT.NAO_SE_APLICA;
    let larTemporarioId: string | null = null;
    if (
      situacaoLT === SituacaoLT.EM_LT &&
      responsavel.organizacaoId === lares?.organizacaoId
    ) {
      larTemporarioId = vinculos[proximoVinculo % vinculos.length];
      proximoVinculo += 1;
    }

    await prisma.animal.create({
      data: {
        ...dadosDoAnimal(animal),
        situacaoLT,
        larTemporarioId,
        castrado: i % 4 !== 0,
        descricao: DESCRICOES[i % DESCRICOES.length],
        status: StatusAnimal.DISPONIVEL,
        ...responsavel,
      },
    });
  }

  if (lares) await createSeninha(lares.organizacaoId, dadosDoAnimal(SENINHA));
}

// Caso que originou a spec 009: anunciada (DISPONIVEL), em tratamento com
// antibiotico e procurando LT. Na vitrine aparece como qualquer disponivel; no
// painel, com os badges "Em tratamento" e "Procurando LT" (CA-01).
async function createSeninha(
  organizacaoId: string,
  dados: Prisma.AnimalUncheckedCreateInput,
): Promise<void> {
  const hoje = new Date();
  const proximaDose = new Date(hoje);
  proximaDose.setDate(proximaDose.getDate() + 2);

  const seninha = await prisma.animal.create({
    data: {
      ...dados,
      castrado: true,
      descricao:
        "Está terminando um antibiótico, que pode continuar em casa. Já pode ser adotada.",
      status: StatusAnimal.DISPONIVEL,
      situacaoLT: SituacaoLT.PROCURANDO,
      organizacaoId,
    },
    select: { id: true },
  });

  // Mesmo formato que o registro de saude gera pela interface: o cuidado
  // pendente nasce do registro com proxima dose.
  const registro = await prisma.registroSaude.create({
    data: {
      animalId: seninha.id,
      tipo: TipoRegistroSaude.MEDICAMENTO_TRATAMENTO,
      dataRegistro: hoje,
      dataProxima: proximaDose,
      responsavelRegistro: "Sistema",
      medicamentoTratamento: "Antibiótico (amoxicilina)",
    },
    select: { id: true },
  });
  await prisma.cuidadoPlanejado.create({
    data: {
      animalId: seninha.id,
      tipo: TipoCuidadoPlanejado.MEDICAMENTO_TRATAMENTO,
      status: StatusCuidadoPlanejado.PENDENTE,
      dataHoraPlanejada: proximaDose,
      titulo: "Antibiótico (amoxicilina)",
      origemRegistroSaudeId: registro.id,
    },
  });
}

async function main(): Promise<void> {
  // Tudo que pode recusar o seed vem antes da primeira escrita.
  const senha = lerAutorizacaoDoSeed(process.env);
  console.log(`Banco: ${descreverBanco(process.env.DATABASE_URL)}`);
  await exigirBancoDemo(prisma);

  // Municipios sao dado de referencia: ficam fora do clearTestData e sao
  // populados antes das contas, que apontam para eles.
  await seedMunicipios(prisma);
  await clearTestData();
  await createDemoUsers(senha);
  const lares = await createDemoLaresTemporarios();
  await createDemoAnimals(lares);
  // Estado que o roteiro da banca final precisa (saude, vinculos, triagem,
  // adocoes antigas). Rodar o seed de novo reinicia a demo depois de um ensaio.
  await createDemoBanca(prisma);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error instanceof SeedRecusadoError ? error.message : error);
    await prisma.$disconnect();
    process.exit(1);
  });
