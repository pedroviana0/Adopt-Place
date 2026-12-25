// Limite de tentativas de login (spec 012, contrato 4) e de envio de e-mails de
// conta (spec 013, contrato A5).
//
// A contagem fica no banco, entao vale para todas as instancias do servidor. A
// tentativa e contada antes de conferir a senha, para que pedidos simultaneos
// nao passem juntos do limite.

import { createHmac } from "node:crypto";
import { isIP } from "node:net";

import { Prisma } from "@prisma/client";

import { descreverErro } from "@/lib/log-seguro";
import { prisma } from "@/lib/prisma";

export const MAX_FALHAS = 8;
// Mais folgado que o do e-mail: numa rede de celular ou numa feira de adocao,
// muitas pessoas saem pelo mesmo IP (decisao C3).
export const MAX_FALHAS_IP = 50;
export const JANELA_MS = 15 * 60 * 1000;

const MAX_VOLTAS = 5;

type Escopo = "email" | "ip";

export const MAX_ENVIOS = 3;
export const MAX_PEDIDOS_IP = 10;
const HORA_MS = 60 * 60 * 1000;
const LIMITE_DIARIO_PADRAO = 100;
// Parte do dia guardada para redefinir a senha e avisar da troca de e-mail.
const PARTE_GUARDADA = 0.3;

// HMAC, e nao hash simples: sem o segredo do servidor, quem ler a tabela nao
// consegue testar uma lista de e-mails para descobrir quais aparecem nela.
function chaveDe(escopo: string, valor: string): string {
  const segredo = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!segredo) throw new Error("NEXTAUTH_SECRET ausente");
  return createHmac("sha256", segredo).update(`login:${escopo}:${valor}`).digest("hex");
}

const erroDoPrisma = (erro: unknown, codigo: string) =>
  erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === codigo;

/** Soma um na contagem da chave e devolve o total da janela, tudo atomico. */
async function contarNoBanco(chave: string, janelaMs: number): Promise<number> {
  const agora = new Date();

  // Apaga todos os vencidos, nao so o desta chave: registro de quem nunca mais
  // tentou entrar tambem precisa sumir do banco.
  await prisma.tentativaLogin.deleteMany({ where: { expiraEm: { lte: agora } } });

  for (let volta = 0; volta < MAX_VOLTAS; volta += 1) {
    try {
      const { falhas } = await prisma.tentativaLogin.update({
        where: { chave, expiraEm: { gt: agora } },
        data: { falhas: { increment: 1 } },
        select: { falhas: true },
      });
      return falhas;
    } catch (erro) {
      if (!erroDoPrisma(erro, "P2025")) throw erro;
    }
    try {
      await prisma.tentativaLogin.create({
        data: { chave, falhas: 1, expiraEm: new Date(agora.getTime() + janelaMs) },
      });
      return 1;
    } catch (erro) {
      // Outro pedido criou a linha primeiro: volta e soma nela.
      if (!erroDoPrisma(erro, "P2002")) throw erro;
    }
  }
  throw new Error("Contagem de login disputada demais");
}

// Reserva em memoria, so para quando a tabela nao responde: o login continua
// funcionando e a senha continua com limite, ainda que por instancia.
const MAX_CHAVES_RESERVA = 5000;
const reserva = new Map<string, { falhas: number; expiraEm: number }>();

function contarNaReserva(chave: string, janelaMs: number): number {
  const agora = Date.now();
  const atual = reserva.get(chave);
  if (atual && atual.expiraEm > agora) return (atual.falhas += 1);

  reserva.delete(chave);
  if (reserva.size >= MAX_CHAVES_RESERVA) {
    const maisAntiga = reserva.keys().next().value;
    if (maisAntiga !== undefined) reserva.delete(maisAntiga);
  }
  reserva.set(chave, { falhas: 1, expiraEm: agora + janelaMs });
  return 1;
}

export function resetarReservaDeLogin(): void {
  reserva.clear();
}

function registrarFalhaDoBanco(erro: unknown): void {
  console.error(
    "Limite de login sem acesso ao banco, usando a contagem em memoria",
    descreverErro(erro),
  );
}

async function contar(chave: string, janelaMs = JANELA_MS): Promise<number> {
  try {
    return await contarNoBanco(chave, janelaMs);
  } catch (erro) {
    registrarFalhaDoBanco(erro);
    return contarNaReserva(chave, janelaMs);
  }
}

/**
 * IP do visitante, ou null quando nao ha IP confiavel.
 *
 * Desligado por padrao. `LOGIN_IP_HEADER` diz em qual cabecalho confiar, e so
 * deve ser preenchida depois de provar, no ambiente publicado, que ele traz o
 * IP do visitante e que o visitante nao consegue escreve-lo. Valor com mais de
 * um IP passou por intermediario e nao e usado.
 */
export function ipDoVisitante(headers: Headers | undefined): string | null {
  const cabecalho = process.env.LOGIN_IP_HEADER?.trim();
  if (!cabecalho || !headers) return null;

  const ip = headers.get(cabecalho)?.trim() ?? "";
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6 || ip.includes("%")) return null;

  const mapeado = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapeado) return mapeado[1];

  // Em IPv6 cada casa recebe uma faixa /64 inteira: contar por endereco
  // deixaria trocar de IP a cada tentativa.
  const [inicio, fim = ""] = new URL(`http://[${ip}]`).hostname.slice(1, -1).split("::");
  const antes = inicio ? inicio.split(":") : [];
  const depois = fim ? fim.split(":") : [];
  const zeros = Array<string>(8 - antes.length - depois.length).fill("0");
  return `${[...antes, ...zeros, ...depois].slice(0, 4).join(":")}::/64`;
}

export type TentativaDeLogin = {
  bloqueada: boolean;
  /** Login certo: zera a contagem do e-mail e desconta esta tentativa do IP. */
  acertou: () => Promise<void>;
};

export async function iniciarTentativa(
  email: string,
  ip: string | null,
): Promise<TentativaDeLogin> {
  const chaveEmail = chaveDe("email", email);
  const chaveIp = ip ? chaveDe("ip", ip) : null;

  const ipBloqueado = chaveIp !== null && (await contar(chaveIp)) > MAX_FALHAS_IP;
  // IP travado nao soma no e-mail, para nao travar a conta de outra pessoa.
  const bloqueada = ipBloqueado || (await contar(chaveEmail)) > MAX_FALHAS;

  return {
    bloqueada,
    async acertou() {
      reserva.delete(chaveEmail);
      const reservaIp = chaveIp ? reserva.get(chaveIp) : undefined;
      if (reservaIp) reservaIp.falhas -= 1;
      try {
        await prisma.tentativaLogin.deleteMany({ where: { chave: chaveEmail } });
        if (chaveIp) {
          await prisma.tentativaLogin.updateMany({
            where: { chave: chaveIp, falhas: { gt: 0 } },
            data: { falhas: { decrement: 1 } },
          });
        }
      } catch (erro) {
        registrarFalhaDoBanco(erro);
      }
    },
  };
}

/**
 * Esquece as falhas de login daquele e-mail. So para quem acabou de provar que
 * o e-mail e seu, ao redefinir a senha pelo link: sem isso, um terceiro que
 * errasse a senha de proposito deixaria a pessoa de fora ate o fim da janela.
 */
export async function liberarLogin(email: string): Promise<void> {
  const chave = chaveDe("email", email);
  reserva.delete(chave);
  try {
    await prisma.tentativaLogin.deleteMany({ where: { chave } });
  } catch (erro) {
    registrarFalhaDoBanco(erro);
  }
}

type Cota = { chave: string; janelaMs: number; max: number };

/** Lugar ocupado numa ou mais cotas. Devolva se o e-mail nao saiu. */
export type Reserva = { devolver: () => Promise<void> };

async function devolverCotas(cotas: Cota[]): Promise<void> {
  for (const { chave } of cotas) {
    const naReserva = reserva.get(chave);
    if (naReserva && naReserva.falhas > 0) naReserva.falhas -= 1;
    try {
      await prisma.tentativaLogin.updateMany({
        where: { chave, falhas: { gt: 0 } },
        data: { falhas: { decrement: 1 } },
      });
    } catch (erro) {
      registrarFalhaDoBanco(erro);
    }
  }
}

/** Ocupa um lugar em cada cota, em ordem, ou em nenhuma. */
async function reservar(cotas: Cota[]): Promise<Reserva | null> {
  for (const [i, { chave, janelaMs, max }] of cotas.entries()) {
    if ((await contar(chave, janelaMs)) > max) {
      await devolverCotas(cotas.slice(0, i + 1));
      return null;
    }
  }
  return { devolver: () => devolverCotas(cotas) };
}

/** `Ana+ong@x.com` e `ana@x.com` caem na mesma caixa de entrada. */
function caixaDeEntrada(email: string): string {
  const [, nome, dominio] = /^([^+@]*)[^@]*(@.*)$/.exec(email.toLowerCase()) ?? [];
  return nome ? nome + dominio : email.toLowerCase();
}

const porHora = (escopo: string, valor: string): Cota => ({
  chave: chaveDe(escopo, valor),
  janelaMs: HORA_MS,
  max: MAX_ENVIOS,
});

/** Por caixa de entrada e por conta: trocar de endereco nao renova o limite. */
export const reservarConfirmacao = (email: string, usuarioId: string) =>
  reservar([
    porHora("confirmacao", caixaDeEntrada(email)),
    porHora("confirmacao-conta", usuarioId),
  ]);

/**
 * Pelo endereco exato, e so depois de achar a conta. Qualquer pessoa pode pedir
 * por qualquer endereco: juntar variacoes, ou contar as que nao tem conta,
 * deixaria um estranho bloquear a recuperacao de outra pessoa.
 */
export const reservarRedefinicao = (email: string) => reservar([porHora("redefinicao", email)]);

export const reservarAviso = (usuarioId: string) =>
  reservar([porHora("aviso-conta", usuarioId)]);

function limiteDiario(): number {
  const valor = process.env.EMAIL_LIMITE_DIARIO?.trim() ?? "";
  return /^\d+$/.test(valor) ? Number(valor) : LIMITE_DIARIO_PADRAO;
}

/**
 * Total de e-mails do dia, que vira a meia-noite UTC, como a cota do provedor.
 * So o uso essencial alcanca a parte guardada.
 */
export function reservarDia(uso: "essencial" | "comum"): Promise<Reserva | null> {
  const total = limiteDiario();
  const agora = new Date();
  const dia = agora.toISOString().slice(0, 10);
  const fimDoDia = Date.parse(`${dia}T00:00:00.000Z`) + 24 * HORA_MS;
  const cota = (nome: string, max: number): Cota => ({
    chave: chaveDe("dia", `${dia}:${nome}`),
    janelaMs: fimDoDia - agora.getTime(),
    max,
  });
  return reservar([
    ...(uso === "comum" ? [cota("comum", total - Math.ceil(total * PARTE_GUARDADA))] : []),
    cota("total", total),
  ]);
}

/** Pedidos sem login por hora. Verdadeiro sem IP confiavel (ver `ipDoVisitante`). */
export async function cabeNoIp(
  acao: "cadastro" | "esqueci-senha",
  ip: string | null,
): Promise<boolean> {
  return ip === null || (await contar(chaveDe(`${acao}-ip`, ip), HORA_MS)) <= MAX_PEDIDOS_IP;
}
