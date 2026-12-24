import {
  Prisma,
  PrismaClient,
  ResultadoTeste,
  SituacaoLT,
  StatusAnimal,
  StatusCuidadoPlanejado,
  StatusSolicitacao,
  TipoCuidadoPlanejado,
  TipoDocumentoSaude,
  TipoMoradia,
  TipoRegistroSaude,
} from "@prisma/client";

import { ANIMAIS_DEMO, SENINHA, type AnimalDemo } from "./demo-animais";
import { exigirBancoDemo } from "./demo-guard";

/*
 * Estado que o roteiro da banca final (v3) precisa encontrar no sistema.
 * Roda depois de createDemoAnimals, no mesmo seed: `npx prisma db seed`
 * devolve o banco a este estado depois de cada ensaio.
 *
 * Passo do roteiro -> dado que este arquivo cria:
 * - A1 etiquetas Vacinado/Vermifugado/Testado nos cards -> registros de saude
 * - A1 contador de adocoes, P8 "Adocoes concluidas" -> duas adocoes antigas
 * - A2 Saude e Animais relacionados -> vinculos Thor/Cacau e Nino/Luna
 * - A5 e P2 triagem com respostas -> triagem do adotante.aprovado
 * - P1 e P5 cuidados atrasados (um por ensaio) -> seis cuidados vencidos
 * - P1 "em cuidados" e P5 "teste positivo" -> Otto
 * - P6 Documentos -> dois documentos
 */

export const ANIMAL_DA_BANCA = "Thor";

const DOCUMENTO_DEMO_URL =
  "https://ux0gojmwdz.ufs.sh/f/sCE8RBEw0cMXonhcLV7usHmFGSU3ZIi7VkD9ydpAB8QjM4gb";

type Registro = {
  tipo: TipoRegistroSaude;
  /** Dias atras em que foi aplicado. */
  ha: number;
  /** Dias ate a proxima dose a partir de hoje; negativo = atrasado. */
  proxima?: number;
  nome: string;
  frequencia?: string;
  resultado?: ResultadoTeste;
};

const vacinaPrincipal = (a: AnimalDemo) => (a.especie === "Cachorro" ? "V10" : "V4 (quádrupla felina)");
const VERMIFUGO = "Vermífugo oral (praziquantel + pirantel)";

/**
 * Historico generico, variado por indice para a vitrine nao ficar com todos
 * os cards iguais: a maioria vacinada e vermifugada, alguns testados.
 */
export function historicoGenerico(animal: AnimalDemo, i: number): Registro[] {
  const filhote = /meses/.test(animal.idadeEstimada);
  const registros: Registro[] = [];

  if (!filhote && i % 7 !== 6) {
    const ha = 40 + ((i * 13) % 200);
    registros.push({ tipo: "VACINA", ha, proxima: 365 - ha, nome: vacinaPrincipal(animal) });
    if (i % 3 !== 2) {
      registros.push({ tipo: "VACINA", ha: ha + 2, proxima: 363 - ha, nome: "Antirrábica" });
    }
  }
  if (i % 5 !== 4) {
    const ha = 20 + ((i * 7) % 50);
    registros.push({
      tipo: "CONTROLE_PARASITAS",
      ha,
      proxima: 90 - ha,
      nome: VERMIFUGO,
      frequencia: "A cada 3 meses",
    });
  }
  const testaGato = animal.especie === "Gato" && i % 3 === 0;
  const testaCao = animal.especie === "Cachorro" && i % 4 === 0;
  if (testaGato || testaCao) {
    registros.push({
      tipo: "TESTE_DOENCA",
      ha: 30 + (i % 20),
      nome: testaGato ? "FIV/FeLV" : "Leishmaniose",
      resultado: "NEGATIVO",
    });
  }
  return registros;
}

/**
 * Animais da Organizacao de Teste com historico escrito a mao, porque e neles
 * que a demo da gestao clica. Os seis `proxima` negativos sao os cuidados
 * atrasados do P1/P5: cada ensaio conclui um.
 */
export const HISTORICO_ORGANIZACAO: Record<string, Registro[]> = {
  Thor: [
    { tipo: "VACINA", ha: 120, proxima: 245, nome: "V10" },
    { tipo: "VACINA", ha: 118, proxima: 247, nome: "Antirrábica" },
    { tipo: "CONTROLE_PARASITAS", ha: 86, proxima: 4, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
    { tipo: "TESTE_DOENCA", ha: 125, nome: "Leishmaniose", resultado: "NEGATIVO" },
    { tipo: "TESTE_DOENCA", ha: 125, nome: "Cinomose", resultado: "NEGATIVO" },
    { tipo: "MEDICAMENTO_TRATAMENTO", ha: 110, nome: "Antibiótico (cefalexina) por 7 dias, para otite" },
  ],
  Cacau: [
    { tipo: "VACINA", ha: 200, proxima: 165, nome: "V10" },
    { tipo: "VACINA", ha: 198, proxima: 167, nome: "Antirrábica" },
    { tipo: "CONTROLE_PARASITAS", ha: 40, proxima: 50, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
  ],
  Bela: [
    { tipo: "VACINA", ha: 380, proxima: -15, nome: "V10" },
    { tipo: "CONTROLE_PARASITAS", ha: 30, proxima: 60, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
  ],
  Luna: [
    { tipo: "VACINA", ha: 370, proxima: -5, nome: "V4 (quádrupla felina)" },
    { tipo: "CONTROLE_PARASITAS", ha: 25, proxima: 65, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
    { tipo: "TESTE_DOENCA", ha: 60, nome: "FIV/FeLV", resultado: "NEGATIVO" },
  ],
  Nino: [
    { tipo: "VACINA", ha: 90, proxima: 275, nome: "V4 (quádrupla felina)" },
    { tipo: "CONTROLE_PARASITAS", ha: 50, proxima: 40, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
    { tipo: "TESTE_DOENCA", ha: 60, nome: "FIV/FeLV", resultado: "NEGATIVO" },
  ],
  Nick: [
    { tipo: "VACINA", ha: 150, proxima: 215, nome: "V4 (quádrupla felina)" },
    { tipo: "CONTROLE_PARASITAS", ha: 100, proxima: -10, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
  ],
  Toby: [
    { tipo: "VACINA", ha: 180, proxima: 185, nome: "V10" },
    { tipo: "VACINA", ha: 372, proxima: -7, nome: "Antirrábica" },
    { tipo: "CONTROLE_PARASITAS", ha: 45, proxima: 45, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
  ],
  Gaia: [
    { tipo: "CONTROLE_PARASITAS", ha: 31, proxima: -1, nome: "Vermífugo para filhote", frequencia: "Mensal até 1 ano" },
    { tipo: "VACINA", ha: 60, proxima: 305, nome: "V4 (quádrupla felina)" },
  ],
  Maia: [
    { tipo: "VACINA", ha: 100, proxima: 265, nome: "V10" },
    { tipo: "VACINA", ha: 98, proxima: 267, nome: "Antirrábica" },
    { tipo: "CONTROLE_PARASITAS", ha: 35, proxima: 55, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
  ],
  Otto: [
    { tipo: "TESTE_DOENCA", ha: 12, nome: "FIV/FeLV", resultado: "POSITIVO" },
    { tipo: "CONTROLE_PARASITAS", ha: 12, proxima: 78, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
  ],
  Seninha: [
    { tipo: "VACINA", ha: 140, proxima: 225, nome: "V4 (quádrupla felina)" },
    { tipo: "CONTROLE_PARASITAS", ha: 20, proxima: 70, nome: VERMIFUGO, frequencia: "A cada 3 meses" },
  ],
};

/** Consultas sem registro de origem (agendadas direto na agenda). */
const CONSULTAS: { animal: string; em: number; titulo: string }[] = [
  { animal: "Cacau", em: -3, titulo: "Retorno pós-castração" },
  { animal: "Nino", em: 6, titulo: "Consulta de rotina" },
];

/** Vinculos de "Animais relacionados" (gravados nos dois sentidos). */
export const VINCULOS: [string, string][] = [
  ["Thor", "Cacau"],
  ["Nino", "Luna"],
];

/** Adocoes antigas: dao numero ao contador da home e a "Adocoes concluidas". */
const ADOCOES_ANTIGAS: { animal: string; pedido: number; concluida: number }[] = [
  { animal: "Luke", pedido: 50, concluida: 41 },
  { animal: "Pandora", pedido: 20, concluida: 12 },
];

/** Triagem completa: o A5 passa por ela e o P2 mostra as respostas. */
const TRIAGEM_ADOTANTE_APROVADO = {
  motivoAdocao:
    "Moro com minha mãe, que é aposentada, e queremos um companheiro para a casa e para as caminhadas.",
  tipoAnimalDesejado: "Cachorro adulto, de porte médio ou grande, tranquilo",
  podeArcarCustosVet: true,
  adocaoParaPresente: false,
  tipoMoradia: TipoMoradia.CASA,
  moradiaPropria: true,
  numAdultosCasa: 2,
  temCriancas: false,
  todosConordamAdocao: true,
  janelasTeladas: true,
  acessoRua: "Não tem acesso à rua. Só sai na guia, acompanhado, para passear.",
  murosSeguros: true,
  horasSozinho: "Cerca de 4 horas por dia. Minha mãe fica em casa na maior parte do tempo.",
  responsavelViagem: "Minha irmã, que mora na mesma rua, fica com ele.",
  planoEmGravidez: "Não se aplica. O animal continua com a família em qualquer situação.",
  alergicosNaCasa: false,
  planoMudanca: "Ele vai junto. Só alugo ou compro imóvel que aceite animais.",
  historicoDevolucao: "Nunca devolvi nem doei um animal.",
  historicoPercaDescuido: "Nunca perdi um animal nem deixei fugir.",
  cienteLongevidade: true,
  permiteVisitaProtetor: true,
  ciendeNaoRepassar: true,
  teveAnimaisAntes: true,
  animaisAnterioresDescricao: "Tivemos a Pretinha, uma vira-lata que viveu 14 anos com a gente.",
  temOutrosAnimais: false,
  triagemConcluida: true,
} satisfies Prisma.AdotanteUpdateInput;

/** Meio-dia em Sao Paulo (15:00 UTC), deslocado em dias: o "dia" nao vira com o fuso. */
function emDias(base: Date, dias: number): Date {
  const data = new Date(base);
  data.setUTCHours(15, 0, 0, 0);
  data.setUTCDate(data.getUTCDate() + dias);
  return data;
}

function tituloDoCuidado(registro: Registro): string {
  if (registro.tipo === "VACINA") return `Reforço ${registro.nome}`;
  if (registro.tipo === "CONTROLE_PARASITAS") return registro.nome;
  return registro.nome;
}

async function criarRegistro(
  prisma: PrismaClient,
  animalId: string,
  registro: Registro,
  hoje: Date,
): Promise<string> {
  const dataRegistro = emDias(hoje, -registro.ha);
  const dataProxima = registro.proxima === undefined ? null : emDias(hoje, registro.proxima);
  const criado = await prisma.registroSaude.create({
    data: {
      animalId,
      tipo: registro.tipo,
      dataRegistro,
      dataProxima,
      criadoEm: dataRegistro,
      responsavelRegistro: "Equipe da ONG",
      ...(registro.tipo === "VACINA" && { nomeVacina: registro.nome, ehVacinaCustomizada: false }),
      ...(registro.tipo === "CONTROLE_PARASITAS" && {
        tipoMedicamento: registro.nome,
        frequencia: registro.frequencia ?? null,
      }),
      ...(registro.tipo === "TESTE_DOENCA" && {
        nomeDoenca: registro.nome,
        ehDoencaCustomizada: false,
        resultado: registro.resultado ?? null,
      }),
      ...(registro.tipo === "MEDICAMENTO_TRATAMENTO" && { medicamentoTratamento: registro.nome }),
      profissionalClinica: "Clínica Veterinária Parceira",
    },
    select: { id: true },
  });

  // Igual ao fluxo da interface: registro com proxima dose agenda o cuidado.
  if (dataProxima) {
    await prisma.cuidadoPlanejado.create({
      data: {
        animalId,
        tipo: registro.tipo as TipoCuidadoPlanejado,
        status: StatusCuidadoPlanejado.PENDENTE,
        dataHoraPlanejada: dataProxima,
        titulo: tituloDoCuidado(registro),
        localProfissional: "Clínica Veterinária Parceira",
        origemRegistroSaudeId: criado.id,
      },
    });
  }
  return criado.id;
}

export async function createDemoBanca(prisma: PrismaClient, hoje = new Date()): Promise<void> {
  await exigirBancoDemo(prisma);
  const organizacao = await prisma.organizacao.findFirst({
    where: { usuario: { email: "organizacao.teste@example.com" } },
    select: { id: true },
  });
  const adotante = await prisma.adotante.findFirst({
    where: { usuario: { email: "adotante.aprovado@example.com" } },
    select: { id: true },
  });
  if (!organizacao || !adotante) return;

  const animais = await prisma.animal.findMany({
    select: { id: true, nome: true, organizacaoId: true, especie: { select: { nome: true } } },
  });
  const idDe = (nome: string, especie: string) =>
    animais.find((a) => a.nome === nome && a.especie.nome === especie)?.id;
  const idDaOrganizacao = (nome: string) =>
    animais.find((a) => a.nome === nome && a.organizacaoId === organizacao.id)?.id;

  // Saude: historico escrito a mao na Organizacao de Teste, generico no resto.
  const todos = [...ANIMAIS_DEMO, SENINHA];
  for (const [i, animal] of todos.entries()) {
    const animalId = idDe(animal.nome, animal.especie);
    if (!animalId) continue;
    // Cadastro espalhado nos ultimos meses, antes do primeiro registro de
    // saude: senao a "atividade recente" do painel so mostra cadastros de hoje.
    await prisma.animal.update({
      where: { id: animalId },
      data: { criadoEm: emDias(hoje, -(400 + ((i * 11) % 90))) },
    });
    const daOrganizacao = animais.find((a) => a.id === animalId)?.organizacaoId === organizacao.id;
    const historico =
      (daOrganizacao && HISTORICO_ORGANIZACAO[animal.nome]) || historicoGenerico(animal, i);
    for (const registro of historico) await criarRegistro(prisma, animalId, registro, hoje);
  }

  for (const consulta of CONSULTAS) {
    const animalId = idDaOrganizacao(consulta.animal);
    if (!animalId) continue;
    await prisma.cuidadoPlanejado.create({
      data: {
        animalId,
        tipo: TipoCuidadoPlanejado.CONSULTA,
        status: StatusCuidadoPlanejado.PENDENTE,
        dataHoraPlanejada: emDias(hoje, consulta.em),
        titulo: consulta.titulo,
        localProfissional: "Clínica Veterinária Parceira",
      },
    });
  }

  for (const [a, b] of VINCULOS) {
    const idA = idDaOrganizacao(a);
    const idB = idDaOrganizacao(b);
    if (!idA || !idB) continue;
    await prisma.animalRelacionado.createMany({
      data: [
        { animalId: idA, animalRelacionadoId: idB },
        { animalId: idB, animalRelacionadoId: idA },
      ],
    });
  }

  // Otto: FIV positivo, fora da vitrine enquanto e acompanhado no LT.
  const otto = idDaOrganizacao("Otto");
  if (otto) {
    await prisma.animal.update({ where: { id: otto }, data: { status: StatusAnimal.EM_CUIDADOS } });
  }

  const documentos: { animal: string; tipo: TipoDocumentoSaude; nomeArquivo: string }[] = [
    { animal: ANIMAL_DA_BANCA, tipo: TipoDocumentoSaude.EXAME, nomeArquivo: "hemograma-thor.pdf" },
    { animal: "Seninha", tipo: TipoDocumentoSaude.RECEITA, nomeArquivo: "receita-antibiotico-seninha.pdf" },
  ];
  for (const documento of documentos) {
    const animalId = idDaOrganizacao(documento.animal);
    if (!animalId) continue;
    await prisma.documentoSaude.create({
      data: {
        animalId,
        tipo: documento.tipo,
        nomeArquivo: documento.nomeArquivo,
        mimeType: "application/pdf",
        tamanhoBytes: 565,
        urlArquivo: DOCUMENTO_DEMO_URL,
        criadoEm: emDias(hoje, -5),
      },
    });
  }

  await prisma.adotante.update({ where: { id: adotante.id }, data: TRIAGEM_ADOTANTE_APROVADO });

  // ADOTADO sempre zera o LT (FOSTER_RESET_ON_ADOPTION, spec 009).
  for (const adocao of ADOCOES_ANTIGAS) {
    const animalId = idDaOrganizacao(adocao.animal);
    if (!animalId) continue;
    await prisma.animal.update({
      where: { id: animalId },
      data: {
        status: StatusAnimal.ADOTADO,
        situacaoLT: SituacaoLT.NAO_SE_APLICA,
        larTemporarioId: null,
      },
    });
    // Animal adotado saiu da ONG: dose futura dele nao pode ficar na agenda.
    await prisma.cuidadoPlanejado.deleteMany({
      where: { animalId, status: StatusCuidadoPlanejado.PENDENTE },
    });
    await prisma.solicitacaoAdocao.create({
      data: {
        animalId,
        adotanteId: adotante.id,
        status: StatusSolicitacao.CONCLUIDA,
        dataSolicitacao: emDias(hoje, -adocao.pedido),
        dataAtualizacao: emDias(hoje, -adocao.concluida),
      },
    });
  }
}
