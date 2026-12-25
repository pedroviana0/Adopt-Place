import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { temBancoLocal } from "./apoio/schema-proprio";

import { StatusAnimal, StatusSolicitacao, TipoPerfil, type Prisma } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as detalheDoAnimal } from "@/app/api/animais/[id]/route";
import {
  GET as animalGerenciado,
  PATCH as editarAnimal,
} from "@/app/api/animais/gerenciados/[id]/route";
import { GET as vitrine } from "@/app/api/animais/route";
import { GET as catalogos } from "@/app/api/catalogos/route";
import { PUT as favoritar } from "@/app/api/favoritos/[animalId]/route";
import { GET as favoritos } from "@/app/api/favoritos/route";
import { GET as feels } from "@/app/api/feels/route";
import { GET as metricas } from "@/app/api/metrics/route";
import { GET as perfilDoAdotante } from "@/app/api/perfis/adotante/[id]/route";
import {
  GET as detalheDoPedido,
  PATCH as decidir,
  POST as concluir,
} from "@/app/api/solicitacoes/gerenciadas/[id]/route";
import { GET as meusPedidos, POST as pedir } from "@/app/api/solicitacoes/route";
import { createAnimal, updateAnimalStatus } from "@/lib/actions/animais";
import { toggleFavorite } from "@/lib/actions/favoritos";
import {
  completeAdoption,
  createAdoptionRequest,
  decideAdoptionRequest,
} from "@/lib/actions/solicitacoes";
import { getServerSession } from "@/lib/auth";
import { aceitesAtuais } from "@/lib/legal";
import { prisma } from "@/lib/prisma";

vi.unmock("@/lib/prisma");
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const DIA = 24 * 60 * 60 * 1000;
const haDias = (dias: number) => new Date(Date.now() - dias * DIA);

// Valores que so existem aqui: achar um deles numa resposta e vazamento.
const SEGREDOS_DO_ADOTANTE = {
  cpf: "39053344705",
  telefone: "24911112222",
  endereco: "Rua Reservada do Adotante, 71",
  cep: "27211971",
};
const NOME_DO_ADOTANTE = "Joaquina Sobrenomeadotante";
const NOME_DO_ACOLHEDOR = "Benedito Sobrenomeacolhedor";
const PROIBIDOS = [
  ...Object.values(SEGREDOS_DO_ADOTANTE),
  "Sobrenomeadotante",
  "Sobrenomeacolhedor",
  "52998224725", // CPF do responsavel pela ONG
  "11144477735", // CPF do acolhedor
  "Rua Reservada do Acolhedor, 72",
  "24933334444",
  "privado.example.com",
];

type Pessoa = { usuarioId: string; perfilId: string; tipoPerfil: TipoPerfil };
type Cenario = {
  ong: Pessoa;
  acolhedor: Pessoa;
  adotante: Pessoa;
  outroAdotante: Pessoa;
  especies: { Cachorro: string; Gato: string };
};
let c: Cenario;
let sequencia = 0;

const usuario = (tipoPerfil: TipoPerfil) => ({
  email: `${tipoPerfil.toLowerCase()}-${++sequencia}@privado.example.com`,
  senhaHash: "x",
  tipoPerfil,
  emailConfirmadoEm: new Date(),
  aceites: { create: aceitesAtuais() },
});

async function criarAdotante(nomeCompleto: string, cpf: string): Promise<Pessoa> {
  const adotante = await prisma.adotante.create({
    data: {
      ...SEGREDOS_DO_ADOTANTE,
      cpf,
      nomeCompleto,
      cidade: "Volta Redonda",
      estado: "RJ",
      latitude: -22.52,
      longitude: -44.1,
      triagemConcluida: true,
      motivoAdocao: "Companhia",
      planoEmGravidez: "Fica com a familia",
      alergicosNaCasa: true,
      alergicosNaCasaDetalhe: "Rinite",
      todosConordamAdocao: true,
      ciendeNaoRepassar: true,
      usuario: { create: usuario(TipoPerfil.ADOTANTE) },
    },
  });
  return { usuarioId: adotante.usuarioId, perfilId: adotante.id, tipoPerfil: TipoPerfil.ADOTANTE };
}

async function criarOng(razaoSocial: string, responsavelCpf: string): Promise<Pessoa> {
  const ong = await prisma.organizacao.create({
    data: {
      razaoSocial,
      razaoSocialNormalizada: razaoSocial.toLowerCase(),
      responsavelNome: "Ana",
      responsavelCpf,
      telefone: "2433330000",
      endereco: "Rua da ONG, 1",
      cidade: "Resende",
      estado: "RJ",
      latitude: -22.47,
      longitude: -44.45,
      usuario: { create: usuario(TipoPerfil.ORGANIZACAO) },
    },
  });
  return { usuarioId: ong.usuarioId, perfilId: ong.id, tipoPerfil: TipoPerfil.ORGANIZACAO };
}

async function criarAcolhedor(nomeCompleto: string, cpf: string): Promise<Pessoa> {
  const acolhedor = await prisma.acolhedorIndependente.create({
    data: {
      nomeCompleto,
      cpf,
      telefone: "24933334444",
      endereco: "Rua Reservada do Acolhedor, 72",
      cidade: "Barra Mansa",
      estado: "RJ",
      latitude: -22.54,
      longitude: -44.17,
      usuario: { create: usuario(TipoPerfil.ACOLHEDOR) },
    },
  });
  return {
    usuarioId: acolhedor.usuarioId,
    perfilId: acolhedor.id,
    tipoPerfil: TipoPerfil.ACOLHEDOR,
  };
}

async function criarAnimal(
  dono: "ong" | "acolhedor",
  dados: Partial<Prisma.AnimalUncheckedCreateInput> = {},
) {
  return prisma.animal.create({
    data: {
      nome: "Rex",
      especieId: c.especies.Cachorro,
      porte: "M",
      sexo: "M",
      cor: "Preto",
      status: StatusAnimal.DISPONIVEL,
      ...(dono === "ong"
        ? { organizacaoId: c.ong.perfilId }
        : { acolhedorId: c.acolhedor.perfilId }),
      fotos: {
        create: [
          { urlFoto: "https://fotos.example.com/1.jpg", principal: true, ordem: 0 },
          { urlFoto: "https://fotos.example.com/2.jpg", principal: false, ordem: 1 },
        ],
      },
      ...dados,
    },
  });
}

const criarPedido = (
  animalId: string,
  status: StatusSolicitacao,
  datas: { decididaEm?: Date; dataAtualizacao?: Date } = {},
  adotanteId = c.adotante.perfilId,
) => prisma.solicitacaoAdocao.create({ data: { animalId, adotanteId, status, ...datas } });

function entrar(pessoa: Pessoa | null) {
  vi.mocked(getServerSession).mockResolvedValue(
    pessoa &&
      ({
        expires: haDias(-1).toISOString(),
        user: {
          id: pessoa.usuarioId,
          tipoPerfil: pessoa.tipoPerfil,
          ativo: true,
          adotanteId: pessoa.tipoPerfil === TipoPerfil.ADOTANTE ? pessoa.perfilId : null,
          organizacaoId: pessoa.tipoPerfil === TipoPerfil.ORGANIZACAO ? pessoa.perfilId : null,
          acolhedorId: pessoa.tipoPerfil === TipoPerfil.ACOLHEDOR ? pessoa.perfilId : null,
        },
      } as never),
  );
}

const url = "http://localhost/api";
const comCorpo = (corpo: unknown, method = "POST") =>
  new Request(url, { method, body: JSON.stringify(corpo) });
const comId = (id: string) => ({ params: Promise.resolve({ id }) });
const comAnimal = (animalId: string) => ({ params: Promise.resolve({ animalId }) });
const ler = async (resposta: Response) => ({
  status: resposta.status,
  corpo: await resposta.json(),
});
const lerPedido = async (id: string) =>
  (await ler(await detalheDoPedido(new Request(url), comId(id)))).corpo.request;
const lerPerfil = async () =>
  (await ler(await perfilDoAdotante(new Request(url), comId(c.adotante.perfilId)))).corpo.profile;

async function desativar(pessoa: Pessoa, ativo = false) {
  await prisma.usuario.update({ where: { id: pessoa.usuarioId }, data: { ativo } });
}

const corpoDoAnimal = (status: string, extra: object = {}) => ({
  nome: "Rex",
  especieId: c.especies.Cachorro,
  porte: "M",
  sexo: "M",
  cor: "Preto",
  status,
  ...extra,
});
const editar = async (id: string, status: string, extra: object = {}) =>
  ler(await editarAnimal(comCorpo(corpoDoAnimal(status, extra), "PATCH"), comId(id)));
const decidirPedido = async (id: string, decision: string) =>
  ler(await decidir(comCorpo({ decision }, "PATCH"), comId(id)));
const pedidoAtual = (id: string) =>
  prisma.solicitacaoAdocao.findUniqueOrThrow({ where: { id }, include: { conversa: true } });
const statusDoAnimal = async (id: string) =>
  (await prisma.animal.findUniqueOrThrow({ where: { id } })).status;

/**
 * Corrida de verdade: segura a linha do animal, solta os pedidos simultaneos,
 * espera todos passarem das leituras e so entao libera.
 */
async function emCorrida<T>(animalId: string, acoes: (() => Promise<T>)[]): Promise<T[]> {
  let correndo: Promise<T[]> | undefined;
  await prisma.$transaction(
    async (tx) => {
      await tx.animal.update({ where: { id: animalId }, data: { cor: "Preto" } });
      correndo = Promise.all(acoes.map((acao) => acao()));
      correndo.catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 500));
    },
    { timeout: 20_000 },
  );
  return correndo!;
}

describe.skipIf(!temBancoLocal)("fatia B da spec 013 no Postgres", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    // Nenhum teste usa a rede.
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sem rede")));
    await prisma.conversaAdocao.deleteMany();
    await prisma.solicitacaoAdocao.deleteMany();
    await prisma.favorito.deleteMany();
    await prisma.animal.deleteMany();
    await prisma.usuario.deleteMany();

    const especies = { Cachorro: "", Gato: "" };
    for (const nome of ["Cachorro", "Gato"] as const) {
      especies[nome] = (
        await prisma.especie.upsert({ where: { nome }, create: { nome }, update: {} })
      ).id;
    }
    const ong = await criarOng("Patinhas Unidas", "52998224725");
    const acolhedor = await criarAcolhedor(NOME_DO_ACOLHEDOR, "11144477735");
    c = {
      ong,
      acolhedor,
      adotante: await criarAdotante(NOME_DO_ADOTANTE, SEGREDOS_DO_ADOTANTE.cpf),
      outroAdotante: await criarAdotante("Outra Pessoa", "86288366757"),
      especies,
    };
    entrar(null);
  });
  afterAll(() => prisma.$disconnect());

  describe("responsavel desativado (RF-10, SC-03)", () => {
    it.each(["ong", "acolhedor"] as const)(
      "%s: animais somem de toda leitura publica e voltam com a reativacao",
      async (dono) => {
        const animal = await criarAnimal(dono);
        const relacionado = await criarAnimal(dono === "ong" ? "acolhedor" : "ong", {
          nome: "Mia",
          especieId: c.especies.Gato,
        });
        await prisma.animalRelacionado.create({
          data: { animalId: relacionado.id, animalRelacionadoId: animal.id },
        });
        const cidade = dono === "ong" ? "Resende" : "Barra Mansa";

        const visto = async () => {
          entrar(null);
          const lista = (await ler(await vitrine(new Request(url)))).corpo;
          const filtros = (await ler(await catalogos(new Request(url)))).corpo;
          const numeros = (await ler(await metricas())).corpo;
          const outro = (await ler(await detalheDoAnimal(new Request(url), comId(relacionado.id))))
            .corpo;
          const detalhe = (await detalheDoAnimal(new Request(url), comId(animal.id))).status;
          entrar(c.adotante);
          await prisma.favorito.deleteMany({ where: { adotanteId: c.adotante.perfilId } });
          const pilha = (await ler(await feels(new Request(url)))).corpo;
          return {
            vitrine: lista.animals.map((a: { id: string }) => a.id).includes(animal.id),
            total: lista.pagination.total,
            cidade: filtros.cidades.includes(cidade),
            disponiveis: numeros.availableAnimals,
            responsaveis: numeros.responsibleParties,
            relacionados: outro.relacionados.length,
            detalhe,
            feels: pilha.cartoes.map((a: { id: string }) => a.id).includes(animal.id),
          };
        };
        const aberto = {
          vitrine: true,
          total: 2,
          cidade: true,
          disponiveis: 2,
          responsaveis: 2,
          relacionados: 1,
          detalhe: 200,
          feels: true,
        };

        expect(await visto()).toEqual(aberto);
        const responsavel = c[dono];
        await desativar(responsavel);
        expect(await visto()).toEqual({
          vitrine: false,
          total: 1,
          cidade: false,
          disponiveis: 1,
          responsaveis: 1,
          relacionados: 0,
          detalhe: 404,
          feels: false,
        });
        await desativar(responsavel, true);
        expect(await visto()).toEqual(aberto);
      },
    );

    it("filtro de cidade e de raio nao trazem de volta quem esta desativado", async () => {
      const animal = await criarAnimal("ong");
      entrar(c.adotante);
      const ids = (lista: { id: string }[]) => lista.map((a) => a.id);
      const achados = async () => [
        ids((await ler(await vitrine(new Request(`${url}?cidade=resende`)))).corpo.animals),
        ids((await ler(await feels(new Request(`${url}?raioKm=100`)))).corpo.cartoes),
      ];

      expect(await achados()).toEqual([[animal.id], [animal.id]]);
      await desativar(c.ong);
      expect(await achados()).toEqual([[], []]);
    });

    it("pedido novo e favorito novo sao recusados, na rota e na action", async () => {
      const animal = await criarAnimal("ong");
      await desativar(c.ong);
      entrar(c.adotante);

      const pedido = await ler(
        await pedir(comCorpo({ animalId: animal.id, orientacaoConfirmada: true })),
      );
      expect(pedido).toMatchObject({
        status: 409,
        corpo: { error: { code: "ANIMAL_UNAVAILABLE" } },
      });
      expect(
        await createAdoptionRequest({ animalId: animal.id, orientacaoConfirmada: true }),
      ).toEqual({ error: "Animal indisponível para adoção" });
      expect((await favoritar(new Request(url), comAnimal(animal.id))).status).toBe(404);
      expect(await toggleFavorite(animal.id)).toHaveProperty("error");
      expect(await prisma.solicitacaoAdocao.count()).toBe(0);
      expect(await prisma.favorito.count()).toBe(0);
    });

    it("favorito some e volta; o pedido em andamento continua com o adotante", async () => {
      const animal = await criarAnimal("ong");
      await criarPedido(animal.id, StatusSolicitacao.EM_ANALISE);
      entrar(c.adotante);
      expect((await favoritar(new Request(url), comAnimal(animal.id))).status).toBe(200);
      const quantos = async () => (await ler(await favoritos())).corpo.favorites.length;

      expect(await quantos()).toBe(1);
      await desativar(c.ong);
      expect(await quantos()).toBe(0);
      expect((await ler(await meusPedidos())).corpo.requests).toHaveLength(1);
      await desativar(c.ong, true);
      expect(await quantos()).toBe(1);
    });
  });

  describe("dados do adotante conforme o pedido (RF-11, RF-12)", () => {
    const casos = [
      ["EM_ANALISE", {}, "ANALISE"],
      ["APROVADA", { decididaEm: haDias(400) }, "COMPLETO"],
      ["CONCLUIDA", { decididaEm: haDias(400) }, "COMPLETO"],
      ["RECUSADA", { decididaEm: haDias(89) }, "REDUZIDO"],
      ["RECUSADA", { decididaEm: haDias(91) }, "EXPIRADO"],
      // Pedido antigo, sem data da decisao: vale a ultima atualizacao.
      ["RECUSADA", { dataAtualizacao: haDias(89) }, "REDUZIDO"],
      ["RECUSADA", { dataAtualizacao: haDias(91) }, "EXPIRADO"],
      // Com as duas datas, so a da decisao conta.
      ["RECUSADA", { decididaEm: haDias(91), dataAtualizacao: haDias(1) }, "EXPIRADO"],
    ] as const;

    it.each(casos)("%s %o da acesso %s", async (status, datas, acesso) => {
      const animal = await criarAnimal("ong");
      const pedido = await criarPedido(animal.id, status, datas);
      entrar(c.ong);

      const { adotante } = await lerPedido(pedido.id);
      const perfil = await lerPerfil();
      const completo = acesso === "COMPLETO";
      const contato = completo || acesso === "ANALISE";
      const triagem = acesso !== "EXPIRADO";

      expect(adotante).toMatchObject({
        acesso,
        nomeCompleto: NOME_DO_ADOTANTE,
        cidade: "Volta Redonda",
        estado: "RJ",
        telefone: contato ? SEGREDOS_DO_ADOTANTE.telefone : null,
        endereco: completo ? SEGREDOS_DO_ADOTANTE.endereco : null,
        cep: completo ? SEGREDOS_DO_ADOTANTE.cep : null,
        motivoAdocao: triagem ? "Companhia" : null,
        todosConcordamAdocao: triagem ? true : null,
        cienteNaoRepassar: triagem ? true : null,
        planoEmGravidez: contato ? "Fica com a familia" : null,
        alergicosNaCasa: contato ? true : null,
        alergicosNaCasaDetalhe: contato ? "Rinite" : null,
      });
      expect(perfil).toMatchObject({ access: "RESTRICTED", acesso, nome: NOME_DO_ADOTANTE });
      expect(perfil.enderecoAnalise?.endereco ?? null).toBe(
        completo ? SEGREDOS_DO_ADOTANTE.endereco : null,
      );
      if (triagem) {
        expect(perfil.triagem).toMatchObject({
          motivoAdocao: "Companhia",
          planoEmGravidez: contato ? "Fica com a familia" : null,
        });
      } else {
        expect(perfil.triagem).toBeNull();
      }
      expect(JSON.stringify(perfil)).not.toContain(SEGREDOS_DO_ADOTANTE.telefone);
      expect(JSON.stringify([adotante, perfil])).not.toContain(SEGREDOS_DO_ADOTANTE.cpf);
    });

    it("com varios pedidos vale o de maior acesso, e so os do proprio responsavel", async () => {
      const recusado = await criarPedido(
        (await criarAnimal("ong")).id,
        StatusSolicitacao.RECUSADA,
        { decididaEm: haDias(200) },
      );
      await criarPedido((await criarAnimal("acolhedor")).id, StatusSolicitacao.APROVADA);
      entrar(c.ong);
      expect((await lerPedido(recusado.id)).adotante.acesso).toBe("EXPIRADO");
      expect((await lerPerfil()).acesso).toBe("EXPIRADO");

      await criarPedido((await criarAnimal("ong")).id, StatusSolicitacao.EM_ANALISE);
      expect((await lerPedido(recusado.id)).adotante.acesso).toBe("ANALISE");
      expect((await lerPerfil()).acesso).toBe("ANALISE");
    });

    it("sem pedido o responsavel ve so o publico; o proprio adotante ve tudo", async () => {
      entrar(c.ong);
      expect(await lerPerfil()).toEqual({
        access: "PUBLIC",
        id: c.adotante.perfilId,
        nome: "Joaquina",
        municipio: "Volta Redonda",
        uf: "RJ",
        triagemConcluida: true,
      });
      entrar(c.adotante);
      expect(await lerPerfil()).toMatchObject({ access: "RESTRICTED", acesso: "COMPLETO" });
    });

    it("o preenchimento separado data so os pedidos antigos ja decididos", async () => {
      const antiga = haDias(30);
      const datada = haDias(10);
      const status = [
        StatusSolicitacao.EM_ANALISE,
        StatusSolicitacao.APROVADA,
        StatusSolicitacao.RECUSADA,
        StatusSolicitacao.CONCLUIDA,
      ];
      for (const s of status) {
        await criarPedido((await criarAnimal("ong")).id, s, { dataAtualizacao: antiga });
      }
      await criarPedido((await criarAnimal("ong")).id, StatusSolicitacao.RECUSADA, {
        decididaEm: datada,
        dataAtualizacao: antiga,
      });
      const sql = readFileSync("prisma/preenchimentos/013-b-decidida-em.sql", "utf8");

      expect(await prisma.$executeRawUnsafe(sql)).toBe(3);
      expect(await prisma.$executeRawUnsafe(sql)).toBe(0);
      const depois = await prisma.solicitacaoAdocao.findMany();
      expect(depois.every((p) => p.dataAtualizacao.getTime() === antiga.getTime())).toBe(true);
      expect(
        depois.filter((p) => p.decididaEm?.getTime() === antiga.getTime()).map((p) => p.status).sort(),
      ).toEqual(["APROVADA", "CONCLUIDA", "RECUSADA"]);
      expect(depois.find((p) => p.status === "EM_ANALISE")?.decididaEm).toBeNull();
    });
  });

  describe("confirmacoes (RF-15 a RF-18)", () => {
    it("pedir exige a orientacao confirmada e grava a data", async () => {
      const animal = await criarAnimal("ong");
      entrar(c.adotante);
      for (const corpo of [
        { animalId: animal.id },
        { animalId: animal.id, orientacaoConfirmada: false },
      ]) {
        expect(await ler(await pedir(comCorpo(corpo)))).toMatchObject({
          status: 400,
          corpo: { error: { fieldErrors: { orientacaoConfirmada: [expect.any(String)] } } },
        });
      }
      expect(await prisma.solicitacaoAdocao.count()).toBe(0);

      const criado = await pedir(comCorpo({ animalId: animal.id, orientacaoConfirmada: true }));
      expect(criado.status).toBe(201);
      expect((await prisma.solicitacaoAdocao.findFirstOrThrow()).orientacaoConfirmadaEm).toBeInstanceOf(
        Date,
      );
    });

    it("aprovar data a decisao de todos e avisa quem foi recusado junto", async () => {
      const animal = await criarAnimal("ong");
      const escolhido = await criarPedido(animal.id, StatusSolicitacao.EM_ANALISE);
      const outro = await criarPedido(
        animal.id,
        StatusSolicitacao.EM_ANALISE,
        {},
        c.outroAdotante.perfilId,
      );
      const terceiro = await criarAdotante("Terceira Pessoa", "15350946056");
      const recusadoAntes = await criarPedido(
        animal.id,
        StatusSolicitacao.RECUSADA,
        { decididaEm: haDias(5) },
        terceiro.perfilId,
      );
      entrar(c.ong);

      expect(
        (await decidir(comCorpo({ decision: "APROVADA" }, "PATCH"), comId(escolhido.id))).status,
      ).toBe(200);

      const [a, b, antes] = await Promise.all(
        [escolhido, outro, recusadoAntes].map((p) =>
          prisma.solicitacaoAdocao.findUniqueOrThrow({ where: { id: p.id } }),
        ),
      );
      expect(a).toMatchObject({ status: "APROVADA", decididaEm: expect.any(Date) });
      expect(b).toMatchObject({ status: "RECUSADA", decididaEm: expect.any(Date) });
      expect(antes.decididaEm).toEqual(recusadoAntes.decididaEm);
      const avisos = await prisma.notificacao.findMany({ select: { usuarioId: true, tipo: true } });
      expect(avisos).toHaveLength(2);
      expect(avisos).toEqual(
        expect.arrayContaining([
          { usuarioId: c.adotante.usuarioId, tipo: "SOLICITACAO_APROVADA" },
          { usuarioId: c.outroAdotante.usuarioId, tipo: "SOLICITACAO_RECUSADA" },
        ]),
      );
    });

    it("concluir exige as duas confirmacoes, registra quem conferiu e preserva a decisao", async () => {
      const animal = await criarAnimal("ong", { status: StatusAnimal.EM_PROCESSO_ADOCAO });
      const decididaEm = haDias(3);
      const pedido = await criarPedido(animal.id, StatusSolicitacao.APROVADA, { decididaEm });
      entrar(c.ong);

      for (const corpo of [
        {},
        { documentoConferido: true },
        { documentoConferido: true, contratoAssinado: false },
      ]) {
        expect((await concluir(comCorpo(corpo), comId(pedido.id))).status).toBe(400);
        expect(await completeAdoption(pedido.id, corpo as never)).toMatchObject({
          code: "VALIDATION_ERROR",
        });
      }
      expect((await concluir(new Request(url, { method: "POST" }), comId(pedido.id))).status).toBe(400);

      const confirmado = { documentoConferido: true, contratoAssinado: true };
      expect((await concluir(comCorpo(confirmado), comId(pedido.id))).status).toBe(200);
      expect(
        await prisma.solicitacaoAdocao.findUniqueOrThrow({ where: { id: pedido.id } }),
      ).toMatchObject({
        status: "CONCLUIDA",
        decididaEm,
        documentoConferidoEm: expect.any(Date),
        contratoAssinadoEm: expect.any(Date),
        conferidoPorUsuarioId: c.ong.usuarioId,
      });
    });

    it("publicar pede a idade minima so na primeira vez, na rota e na action", async () => {
      entrar(c.ong);
      for (const especie of ["Cachorro", "Gato"] as const) {
        const animal = await criarAnimal("ong", {
          especieId: c.especies[especie],
          status: StatusAnimal.EM_CUIDADOS,
        });
        const salvar = async (extra: object) =>
          ler(
            await editarAnimal(
              comCorpo(
                {
                  nome: "Rex",
                  especieId: c.especies[especie],
                  porte: "M",
                  sexo: "M",
                  cor: "Preto",
                  status: "DISPONIVEL",
                  ...extra,
                },
                "PATCH",
              ),
              comId(animal.id),
            ),
          );
        const confirmada = async () =>
          (await ler(await animalGerenciado(new Request(url), comId(animal.id)))).corpo.animal
            .idadeMinimaConfirmada;
        const semIdade = {
          status: 409,
          corpo: { error: { code: "MIN_AGE_CONFIRMATION_REQUIRED" } },
        };

        expect(await salvar({})).toMatchObject(semIdade);
        expect(await salvar({ idadeMinimaConfirmada: false })).toMatchObject(semIdade);
        expect(await updateAnimalStatus(animal.id, StatusAnimal.DISPONIVEL)).toMatchObject({
          code: "MIN_AGE_CONFIRMATION_REQUIRED",
        });
        // Confirmar sem publicar nao vale como confirmacao.
        expect((await salvar({ status: "EM_CUIDADOS", idadeMinimaConfirmada: true })).status).toBe(200);
        expect(await confirmada()).toBe(false);

        expect((await salvar({ idadeMinimaConfirmada: true })).status).toBe(200);
        expect(await confirmada()).toBe(true);
        const { idadeMinimaConfirmadaEm } = await prisma.animal.findUniqueOrThrow({
          where: { id: animal.id },
        });
        expect((await salvar({ status: "EM_CUIDADOS" })).status).toBe(200);
        expect((await salvar({})).status).toBe(200);
        expect(
          (await prisma.animal.findUniqueOrThrow({ where: { id: animal.id } }))
            .idadeMinimaConfirmadaEm,
        ).toEqual(idadeMinimaConfirmadaEm);
      }
    });
  });

  describe("animal com pedido aprovado (contrato B3)", () => {
    const emAndamento = { status: 409, corpo: { error: { code: "ADOPTION_IN_PROGRESS" } } };
    const invalida = { status: 409, corpo: { error: { code: "INVALID_TRANSITION" } } };

    it("a edicao nao muda o status, na rota e na action; os outros campos sim", async () => {
      const animal = await criarAnimal("ong", { status: StatusAnimal.EM_PROCESSO_ADOCAO });
      const pedido = await criarPedido(animal.id, StatusSolicitacao.APROVADA);
      entrar(c.ong);

      for (const status of ["ADOTADO", "DISPONIVEL", "EM_CUIDADOS"] as const) {
        expect(await editar(animal.id, status, { idadeMinimaConfirmada: true })).toMatchObject(
          emAndamento,
        );
        expect(await updateAnimalStatus(animal.id, status, true)).toMatchObject({
          code: "ADOPTION_IN_PROGRESS",
        });
      }
      expect((await editar(animal.id, "EM_PROCESSO_ADOCAO", { cor: "Caramelo" })).status).toBe(200);
      expect(await prisma.animal.findUniqueOrThrow({ where: { id: animal.id } })).toMatchObject({
        status: "EM_PROCESSO_ADOCAO",
        cor: "Caramelo",
      });
      expect((await pedidoAtual(pedido.id)).status).toBe("APROVADA");
    });

    it.each(["EM_ANALISE", "RECUSADA", null] as const)(
      "com pedido %s, ADOTADO a mao continua permitido",
      async (status) => {
        entrar(c.ong);
        for (const adotar of [
          (id: string) => editar(id, "ADOTADO"),
          (id: string) => updateAnimalStatus(id, StatusAnimal.ADOTADO),
        ]) {
          const animal = await criarAnimal("ong");
          if (status) await criarPedido(animal.id, status);
          await adotar(animal.id);
          expect(await statusDoAnimal(animal.id)).toBe("ADOTADO");
        }
      },
    );

    it("em corrida com a aprovacao, a edicao nunca deixa os dois valerem", async () => {
      entrar(c.ong);
      for (const editarStatus of [
        async (id: string) => (await editar(id, "ADOTADO")).corpo.success === true,
        async (id: string) => (await updateAnimalStatus(id, StatusAnimal.ADOTADO)).success === true,
        // Formulario aberto antes: salvar sem mudar nada nao reabre o anuncio.
        async (id: string) => (await editar(id, "DISPONIVEL")).corpo.success === true,
      ]) {
        for (let volta = 0; volta < 3; volta += 1) {
          const animal = await criarAnimal("ong");
          const pedido = await criarPedido(animal.id, StatusSolicitacao.EM_ANALISE);
          const acoes = [
            async () => (await decidirPedido(pedido.id, "APROVADA")).status === 200,
            () => editarStatus(animal.id),
          ];
          await emCorrida(animal.id, volta % 2 ? acoes.reverse() : acoes);
          const aprovado = (await pedidoAtual(pedido.id)).status === "APROVADA";
          expect((await statusDoAnimal(animal.id)) === "EM_PROCESSO_ADOCAO").toBe(aprovado);
        }
      }
    });

    it("desfazer recusa o pedido, encerra a conversa, tira o animal da vitrine e avisa", async () => {
      const animal = await criarAnimal("ong");
      const pedido = await criarPedido(animal.id, StatusSolicitacao.EM_ANALISE);
      const outro = await criarPedido(
        animal.id,
        StatusSolicitacao.EM_ANALISE,
        {},
        c.outroAdotante.perfilId,
      );
      entrar(c.ong);
      expect((await decidirPedido(pedido.id, "APROVADA")).status).toBe(200);
      const aprovadoEm = (await pedidoAtual(pedido.id)).decididaEm!;
      await prisma.notificacao.deleteMany();

      expect((await decidirPedido(pedido.id, "DESFAZER_APROVACAO")).status).toBe(200);

      const depois = await pedidoAtual(pedido.id);
      expect(depois).toMatchObject({
        status: "RECUSADA",
        conversa: { status: "ARQUIVADA", arquivadaEm: expect.any(Date) },
      });
      expect(depois.decididaEm!.getTime()).toBeGreaterThan(aprovadoEm.getTime());
      expect(await statusDoAnimal(animal.id)).toBe("EM_CUIDADOS");
      expect((await pedidoAtual(outro.id)).status).toBe("RECUSADA");
      expect(await prisma.notificacao.findMany()).toEqual([
        expect.objectContaining({
          usuarioId: c.adotante.usuarioId,
          titulo: "Aprovação desfeita",
        }),
      ]);
      expect(await decidirPedido(pedido.id, "DESFAZER_APROVACAO")).toMatchObject(invalida);
    });

    it("desfazer so vale em APROVADA e so para o dono do animal", async () => {
      for (const status of ["EM_ANALISE", "RECUSADA", "CONCLUIDA"] as const) {
        const animal = await criarAnimal("ong", { status: StatusAnimal.EM_PROCESSO_ADOCAO });
        const pedido = await criarPedido(animal.id, status);
        entrar(c.ong);
        expect(await decidirPedido(pedido.id, "DESFAZER_APROVACAO")).toMatchObject(invalida);
        expect((await pedidoAtual(pedido.id)).status).toBe(status);
        expect(await statusDoAnimal(animal.id)).toBe("EM_PROCESSO_ADOCAO");
      }
      const animal = await criarAnimal("ong", { status: StatusAnimal.EM_PROCESSO_ADOCAO });
      const pedido = await criarPedido(animal.id, StatusSolicitacao.APROVADA);
      entrar(c.acolhedor);
      expect((await decidirPedido(pedido.id, "DESFAZER_APROVACAO")).status).toBe(404);
      expect((await pedidoAtual(pedido.id)).status).toBe("APROVADA");
    });

    it("dado antigo: desfazer nao mexe no animal que ja saiu do processo", async () => {
      entrar(c.ong);
      for (const status of ["ADOTADO", "DISPONIVEL"] as const) {
        const animal = await criarAnimal("ong", { status });
        const pedido = await criarPedido(animal.id, StatusSolicitacao.APROVADA);
        expect(
          await decideAdoptionRequest(pedido.id, { decision: "DESFAZER_APROVACAO" }),
        ).toEqual({ success: true });
        expect((await pedidoAtual(pedido.id)).status).toBe("RECUSADA");
        expect(await statusDoAnimal(animal.id)).toBe(status);
      }
    });

    it("concluir e desfazer ao mesmo tempo: vale um so", async () => {
      entrar(c.ong);
      for (let volta = 0; volta < 4; volta += 1) {
        const animal = await criarAnimal("ong", { status: StatusAnimal.EM_PROCESSO_ADOCAO });
        const pedido = await criarPedido(animal.id, StatusSolicitacao.APROVADA);
        const acoes = [
          async () =>
            (
              await concluir(
                comCorpo({ documentoConferido: true, contratoAssinado: true }),
                comId(pedido.id),
              )
            ).status,
          async () => (await decidirPedido(pedido.id, "DESFAZER_APROVACAO")).status,
        ];
        const respostas = await emCorrida(animal.id, volta % 2 ? acoes.reverse() : acoes);
        expect(respostas.sort()).toEqual([200, 409]);
        const { status } = await pedidoAtual(pedido.id);
        expect(await statusDoAnimal(animal.id)).toBe(
          status === "CONCLUIDA" ? "ADOTADO" : "EM_CUIDADOS",
        );
      }
    });

    it("duas aprovacoes ao mesmo tempo: uma vale, a outra recebe 409", async () => {
      entrar(c.ong);
      for (let volta = 0; volta < 5; volta += 1) {
        const animal = await criarAnimal("ong");
        const pedidos = [
          await criarPedido(animal.id, StatusSolicitacao.EM_ANALISE),
          await criarPedido(animal.id, StatusSolicitacao.EM_ANALISE, {}, c.outroAdotante.perfilId),
        ];
        const respostas = await emCorrida(
          animal.id,
          pedidos.map((p) => () => decidirPedido(p.id, "APROVADA")),
        );
        expect(respostas.map((r) => r.status).sort()).toEqual([200, 409]);
        expect(respostas.find((r) => r.status === 409)).toMatchObject(invalida);
        const status = await Promise.all(pedidos.map(async (p) => (await pedidoAtual(p.id)).status));
        expect(status.sort()).toEqual(["APROVADA", "RECUSADA"]);
      }
    });

    it("pedido que chega com a aprovacao pela metade nao fica pendente", async () => {
      const corpo = (animalId: string) => ({ animalId, orientacaoConfirmada: true as const });
      entrar(c.adotante);
      for (const [pedirNovo, recusa] of [
        [
          async (id: string) => ler(await pedir(comCorpo(corpo(id)))),
          { status: 409, corpo: { error: { code: "ANIMAL_UNAVAILABLE" } } },
        ],
        [
          (id: string) => createAdoptionRequest(corpo(id)),
          { error: "Animal indisponível para adoção" },
        ],
      ] as const) {
        const animal = await criarAnimal("ong");
        let resposta: Promise<unknown> | undefined;
        // O mesmo que a aprovacao grava, parado logo antes de confirmar.
        await prisma.$transaction(
          async (tx) => {
            await tx.animal.update({
              where: { id: animal.id },
              data: { status: StatusAnimal.EM_PROCESSO_ADOCAO },
            });
            resposta = pedirNovo(animal.id);
            await new Promise((resolve) => setTimeout(resolve, 500));
          },
          { timeout: 20_000 },
        );
        expect(await resposta).toMatchObject(recusa);
        expect(await prisma.solicitacaoAdocao.count({ where: { animalId: animal.id } })).toBe(0);
      }
    });

    it("pedido que chega antes da aprovacao e recusado junto", async () => {
      const animal = await criarAnimal("ong");
      const pedido = await criarPedido(
        animal.id,
        StatusSolicitacao.EM_ANALISE,
        {},
        c.outroAdotante.perfilId,
      );
      entrar(c.adotante);
      expect(
        (await pedir(comCorpo({ animalId: animal.id, orientacaoConfirmada: true }))).status,
      ).toBe(201);
      entrar(c.ong);
      expect((await decidirPedido(pedido.id, "APROVADA")).status).toBe(200);
      expect(
        await prisma.solicitacaoAdocao.count({
          where: { animalId: animal.id, status: "EM_ANALISE" },
        }),
      ).toBe(0);
    });

    it("concluir aprovacao antiga guarda a data que ela tinha", async () => {
      const animal = await criarAnimal("ong", { status: StatusAnimal.EM_PROCESSO_ADOCAO });
      const antiga = haDias(40);
      const pedido = await criarPedido(animal.id, StatusSolicitacao.APROVADA, {
        dataAtualizacao: antiga,
      });
      entrar(c.ong);
      expect(
        await completeAdoption(pedido.id, { documentoConferido: true, contratoAssinado: true }),
      ).toEqual({ success: true });
      expect((await pedidoAtual(pedido.id)).decididaEm).toEqual(antiga);
    });
  });

  it("EM_CUIDADOS para EM_PROCESSO_ADOCAO segue as regras de publicacao", async () => {
    entrar(c.ong);
    const semFotos = await criarAnimal("ong", {
      status: StatusAnimal.EM_CUIDADOS,
      fotos: undefined,
    });
    const comFotos = await criarAnimal("ong", { status: StatusAnimal.EM_CUIDADOS });
    for (const [animal, code] of [
      [semFotos, "PHOTOS_REQUIRED_TO_PUBLISH"],
      [comFotos, "MIN_AGE_CONFIRMATION_REQUIRED"],
    ] as const) {
      expect(await editar(animal.id, "EM_PROCESSO_ADOCAO")).toMatchObject({
        status: 409,
        corpo: { error: { code } },
      });
      expect(
        await updateAnimalStatus(animal.id, StatusAnimal.EM_PROCESSO_ADOCAO),
      ).toMatchObject({ code });
      expect(await statusDoAnimal(animal.id)).toBe("EM_CUIDADOS");
    }
    expect(
      (await editar(comFotos.id, "EM_PROCESSO_ADOCAO", { idadeMinimaConfirmada: true })).status,
    ).toBe(200);
    // Nascer nesse status seria o mesmo atalho.
    expect(await createAnimal(corpoDoAnimal("EM_PROCESSO_ADOCAO") as never)).toMatchObject({
      code: "PHOTOS_REQUIRED_TO_PUBLISH",
    });
  });

  it("quem ja concluiu uma adocao pede outro animal (SC-07)", async () => {
    const adotado = await criarAnimal("ong", { status: StatusAnimal.ADOTADO });
    await criarPedido(adotado.id, StatusSolicitacao.CONCLUIDA, { decididaEm: haDias(30) });
    entrar(c.adotante);
    const [a, b] = [await criarAnimal("ong"), await criarAnimal("acolhedor")];
    expect(
      (await pedir(comCorpo({ animalId: a.id, orientacaoConfirmada: true }))).status,
    ).toBe(201);
    expect(await createAdoptionRequest({ animalId: b.id, orientacaoConfirmada: true })).toEqual({
      success: true,
    });
    expect((await ler(await meusPedidos())).corpo.requests).toHaveLength(3);
  });

  it("nome do acolhedor so aparece inteiro depois da aprovacao (RF-13)", async () => {
    const pedido = await criarPedido(
      (await criarAnimal("acolhedor")).id,
      StatusSolicitacao.EM_ANALISE,
    );
    entrar(c.adotante);
    const nome = async () =>
      (await ler(await meusPedidos())).corpo.requests[0].animal.responsavel;

    for (const [status, esperado] of [
      ["EM_ANALISE", "Benedito S."],
      ["RECUSADA", "Benedito S."],
      ["APROVADA", NOME_DO_ACOLHEDOR],
      ["CONCLUIDA", NOME_DO_ACOLHEDOR],
    ] as const) {
      await prisma.solicitacaoAdocao.update({ where: { id: pedido.id }, data: { status } });
      expect(await nome()).toBe(esperado);
    }
  });

  describe("privacidade das respostas (SC-02)", () => {
    // Percorre as pastas: rota nova entra no teste sozinha.
    const rotas = readdirSync("app/api", { recursive: true, encoding: "utf8" })
      .map((arquivo) => arquivo.replaceAll("\\", "/"))
      .filter((arquivo) => arquivo.endsWith("route.ts"))
      // Quem responde aqui e a biblioteca, nao o codigo do produto.
      .filter((arquivo) => !arquivo.startsWith("auth/") && !arquivo.startsWith("uploadthing/"))
      .filter((arquivo) =>
        /export (async function|function|const) GET\b|export \{[^}]*\bGET\b/.test(readFileSync(join("app/api", arquivo), "utf8")),
      );
    const PUBLICAS = [
      "animais/[id]/route.ts",
      "animais/route.ts",
      "busca/organizacoes/route.ts",
      "catalogos/route.ts",
      "cep/[cep]/route.ts",
      "legal/versoes/route.ts",
      "metrics/route.ts",
      "municipios/route.ts",
      "perfis/acolhedor/[id]/route.ts",
      "perfis/adotante/[id]/route.ts",
      "perfis/organizacao/[id]/route.ts",
    ];

    const BUSCAS: Record<string, string> = {
      "busca/organizacoes/route.ts": "?q=patinhas",
      "municipios/route.ts": "?busca=volta",
    };

    async function percorrer(): Promise<{ rota: string; status: number; texto: string }[]> {
      const animais = [
        await criarAnimal("ong"),
        await criarAnimal("acolhedor"),
        await criarAnimal("acolhedor", { status: StatusAnimal.EM_PROCESSO_ADOCAO }),
      ];
      const pedidos = [];
      for (const animal of animais) {
        pedidos.push(await criarPedido(animal.id, StatusSolicitacao.EM_ANALISE));
      }
      const ids = [
        ...animais.map((a) => a.id),
        ...pedidos.map((p) => p.id),
        ...[c.ong, c.acolhedor, c.adotante].flatMap((p) => [p.perfilId, p.usuarioId]),
      ];
      const respostas = [];
      for (const rota of rotas) {
        const { GET } = await import(/* @vite-ignore */ `/app/api/${rota}`);
        for (const id of rota.includes("[") ? ids : [""]) {
          const resposta: Response = await GET(
            new Request(url + (BUSCAS[rota] ?? "")),
            { params: Promise.resolve({ id, animalId: id, relatedId: id, cep: "27211970" }) },
          );
          respostas.push({ rota, status: resposta.status, texto: await resposta.text() });
        }
      }
      return respostas;
    }

    function semSegredos(respostas: { rota: string; texto: string }[]) {
      const vazamentos = respostas.flatMap(({ rota, texto }) =>
        PROIBIDOS.filter((valor) => texto.includes(valor)).map((valor) => `${rota}: ${valor}`),
      );
      expect(vazamentos).toEqual([]);
    }

    it("visitante: so as rotas publicas respondem, e nenhuma traz dado pessoal", async () => {
      const respostas = await percorrer();
      semSegredos(respostas);
      const abertas = [
        ...new Set(respostas.filter((r) => r.status !== 401 && r.status !== 403).map((r) => r.rota)),
      ];
      expect(abertas.sort()).toEqual(PUBLICAS);
      // Prova que o percurso leu dados de verdade, e nao uma fila de 404.
      for (const rota of PUBLICAS.filter((r) => r !== "cep/[cep]/route.ts")) {
        expect(respostas.some((r) => r.rota === rota && r.status === 200), rota).toBe(true);
      }
    });

    it("outro adotante: nada alem do que o visitante ve sobre as pessoas", async () => {
      entrar(c.outroAdotante);
      const animal = await criarAnimal("acolhedor");
      await prisma.favorito.create({
        data: { adotanteId: c.outroAdotante.perfilId, animalId: animal.id },
      });
      await criarPedido(animal.id, StatusSolicitacao.EM_ANALISE, {}, c.outroAdotante.perfilId);
      // Estas duas trazem os dados da propria pessoa.
      const proprias = ["perfil/route.ts", "session/route.ts"];
      semSegredos((await percorrer()).filter((r) => !proprias.includes(r.rota)));
    });

    it.each(["ong", "acolhedor"] as const)(
      "outro responsavel sem pedidos (%s): nada sobre as pessoas dos outros",
      async (tipo) => {
        const outro =
          tipo === "ong"
            ? await criarOng("Focinhos", "98765432100")
            : await criarAcolhedor("Clara Outrapessoa", "12345678909");
        entrar(outro);
        // Estas duas trazem os dados da propria conta.
        const proprias = ["perfil/route.ts", "session/route.ts"];
        const respostas = await percorrer();
        semSegredos(respostas.filter((r) => !proprias.includes(r.rota)));
        // Entrou mesmo como responsavel: a gestao responde.
        expect(respostas.find((r) => r.rota === "animais/gerenciados/route.ts")?.status).toBe(200);
      },
    );
  });
});
