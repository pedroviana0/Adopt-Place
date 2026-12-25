import { type Prisma, StatusSolicitacao } from "@prisma/client";

import { prisma } from "@/lib/prisma";

/**
 * Quanto dos dados do adotante o responsavel pelo animal ve (spec 013, contrato
 * B2). Regra unica, usada no detalhe do pedido e no perfil restrito.
 */
export type AcessoAdotante = "ANALISE" | "COMPLETO" | "REDUZIDO" | "EXPIRADO";

const PRAZO_DA_RECUSA_MS = 90 * 24 * 60 * 60 * 1000;
const DO_MAIOR_PARA_O_MENOR = ["COMPLETO", "ANALISE", "REDUZIDO", "EXPIRADO"] as const;

type SituacaoDoPedido = {
  status: StatusSolicitacao;
  decididaEm: Date | null;
  dataAtualizacao: Date;
};

export function acessoDoPedido(pedido: SituacaoDoPedido, agora = new Date()): AcessoAdotante {
  switch (pedido.status) {
    case StatusSolicitacao.EM_ANALISE:
      return "ANALISE";
    case StatusSolicitacao.APROVADA:
    case StatusSolicitacao.CONCLUIDA:
      return "COMPLETO";
    case StatusSolicitacao.RECUSADA: {
      // Pedido decidido antes de a data existir: vale a ultima atualizacao.
      const decisao = pedido.decididaEm ?? pedido.dataAtualizacao;
      return agora.getTime() - decisao.getTime() <= PRAZO_DA_RECUSA_MS ? "REDUZIDO" : "EXPIRADO";
    }
  }
}

/**
 * Com varios pedidos da mesma pessoa ao mesmo responsavel, vale o de maior
 * acesso. Sem pedido nenhum, null: so o perfil publico.
 */
export async function acessoAoAdotante(
  adotanteId: string,
  donoDoAnimal: { organizacaoId: string } | { acolhedorId: string },
): Promise<AcessoAdotante | null> {
  const pedidos = await prisma.solicitacaoAdocao.findMany({
    where: { adotanteId, animal: donoDoAnimal },
    select: { status: true, decididaEm: true, dataAtualizacao: true },
  });
  const niveis = new Set(pedidos.map((pedido) => acessoDoPedido(pedido)));
  return DO_MAIOR_PARA_O_MENOR.find((nivel) => niveis.has(nivel)) ?? null;
}

const identidade = {
  id: true,
  nomeCompleto: true,
  cidade: true,
  estado: true,
  triagemConcluida: true,
} satisfies Prisma.AdotanteSelect;

const triagemSemSaude = {
  motivoAdocao: true,
  tipoAnimalDesejado: true,
  podeArcarCustosVet: true,
  adocaoParaPresente: true,
  adocaoParaPresenteDetalhe: true,
  tipoMoradia: true,
  moradiaPropria: true,
  numAdultosCasa: true,
  temCriancas: true,
  criancasFaixaEtaria: true,
  todosConordamAdocao: true,
  condominioPermiteAnimal: true,
  janelasTeladas: true,
  acessoRua: true,
  murosSeguros: true,
  horasSozinho: true,
  responsavelViagem: true,
  planoMudanca: true,
  historicoDevolucao: true,
  historicoPercaDescuido: true,
  cienteLongevidade: true,
  permiteVisitaProtetor: true,
  ciendeNaoRepassar: true,
  teveAnimaisAntes: true,
  animaisAnterioresDescricao: true,
  temOutrosAnimais: true,
  outrosAnimaisDescricao: true,
} satisfies Prisma.AdotanteSelect;

const triagemDeSaude = {
  planoEmGravidez: true,
  alergicosNaCasa: true,
  alergicosNaCasaDetalhe: true,
} satisfies Prisma.AdotanteSelect;

const triagemCompleta = { ...triagemSemSaude, ...triagemDeSaude };
const contato = { telefone: true, endereco: true, cep: true } satisfies Prisma.AdotanteSelect;

const CAMPOS: Record<AcessoAdotante, Prisma.AdotanteSelect> = {
  ANALISE: { ...identidade, ...triagemCompleta, telefone: true },
  COMPLETO: { ...identidade, ...triagemCompleta, ...contato },
  REDUZIDO: { ...identidade, ...triagemSemSaude },
  EXPIRADO: identidade,
};

type Identidade = Prisma.AdotanteGetPayload<{ select: typeof identidade }>;
type Triagem = Prisma.AdotanteGetPayload<{ select: typeof triagemCompleta }>;
type Contato = Prisma.AdotanteGetPayload<{ select: typeof contato }>;
type Anulavel<T> = { [K in keyof T]: T[K] | null };

/** So as chaves pedidas; o que nao veio do banco fica null. */
function escolher<T>(campos: object, linha: object): Anulavel<T> {
  const valores = linha as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(campos).map((campo) => [campo, valores[campo] ?? null]),
  ) as Anulavel<T>;
}

/**
 * Le do banco so os campos do nivel, em vez de ler tudo e apagar depois. Fora do
 * nivel, o campo volta null. Corrige dois nomes de coluna grafados errado.
 */
export async function lerAdotante(adotanteId: string, acesso: AcessoAdotante) {
  const linha = await prisma.adotante.findUnique({
    where: { id: adotanteId },
    select: { ...CAMPOS[acesso], usuario: { select: { ativo: true } } },
  });
  if (!linha) return null;

  const { todosConordamAdocao, ciendeNaoRepassar, ...respostas } = escolher<Triagem>(
    triagemCompleta,
    linha,
  );
  return {
    ativo: linha.usuario.ativo,
    identidade: escolher<Identidade>(identidade, linha) as Identidade,
    contato: escolher<Contato>(contato, linha),
    triagem: {
      ...respostas,
      todosConcordamAdocao: todosConordamAdocao,
      cienteNaoRepassar: ciendeNaoRepassar,
    },
  };
}
