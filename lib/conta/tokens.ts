import { createHash, randomBytes } from "node:crypto";

import { Prisma, TipoPerfil, TipoTokenConta } from "@prisma/client";

import { enviarEmail, type Email } from "@/lib/email/enviar";
import { emailDeAvisoDeTroca, emailDeConfirmacao, emailDeRedefinicao } from "@/lib/email/modelos";
import {
  reservarAviso,
  reservarConfirmacao,
  reservarDia,
  reservarRedefinicao,
  type Reserva,
} from "@/lib/login-rate-limit";
import { descreverErro } from "@/lib/log-seguro";
import { prisma } from "@/lib/prisma";

const HORA_MS = 60 * 60 * 1000;
const VALIDADE_MS: Record<TipoTokenConta, number> = {
  CONFIRMAR_EMAIL: 24 * HORA_MS,
  REDEFINIR_SENHA: HORA_MS,
};

// SHA-256 basta: o token tem 256 bits sorteados, nao ha lista para testar.
const hashDe = (token: string) => createHash("sha256").update(token).digest("hex");

const naoEncontrado = (erro: unknown) =>
  erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2025";

/**
 * Cria o token. Devolve null se a conta nao usa mais aquele e-mail: o link
 * provaria a posse do endereco errado. Os anteriores continuam valendo ate
 * `invalidarAnteriores`, para que um envio recusado nao deixe a pessoa sem link.
 */
export async function criarToken(
  usuarioId: string,
  email: string,
  tipo: TipoTokenConta,
): Promise<string | null> {
  const token = randomBytes(32).toString("base64url");
  try {
    await prisma.$transaction(async (tx) => {
      // Nao muda nada: segura a linha da conta, para nao cruzar com a troca de
      // e-mail e para que a ordem de criacao seja a dos pedidos.
      await tx.usuario.update({ where: { id: usuarioId, email }, data: { email }, select: { id: true } });
      const agora = new Date();
      await tx.tokenConta.create({
        data: {
          usuarioId,
          tipo,
          tokenHash: hashDe(token),
          criadoEm: agora,
          expiraEm: new Date(agora.getTime() + VALIDADE_MS[tipo]),
        },
      });
    });
    return token;
  } catch (erro) {
    if (naoEncontrado(erro)) return null;
    throw erro;
  }
}

const valido = (token: string, tipo: TipoTokenConta) => ({
  tokenHash: hashDe(token),
  tipo,
  usadoEm: null,
  expiraEm: { gt: new Date() },
});

/** So confere, sem gastar: evita trabalho caro com token que nao vale. */
export async function perfilDoToken(
  token: string,
  tipo: TipoTokenConta,
): Promise<TipoPerfil | null> {
  const achado = await prisma.tokenConta.findFirst({
    where: valido(token, tipo),
    select: { usuario: { select: { tipoPerfil: true } } },
  });
  return achado?.usuario.tipoPerfil ?? null;
}

/**
 * O link que confirmou o e-mail atual da conta, aberto de novo dentro do prazo.
 * Os outros links gastos (substituidos, ou de um e-mail ja trocado) nao contam.
 */
export async function jaConfirmou(tx: Prisma.TransactionClient, token: string): Promise<boolean> {
  const achado = await tx.tokenConta.findFirst({
    where: { ...valido(token, TipoTokenConta.CONFIRMAR_EMAIL), usadoEm: { not: null } },
    select: { usadoEm: true, usuario: { select: { emailConfirmadoEm: true } } },
  });
  return (
    achado !== null && achado.usadoEm?.getTime() === achado.usuario.emailConfirmadoEm?.getTime()
  );
}

/**
 * Segura a linha da conta ate o fim da transacao, sem mudar nada. Todo caminho
 * trava primeiro a conta e depois os tokens: em ordens diferentes, dois pedidos
 * ficariam um esperando o outro.
 */
export async function travarContaDoToken(
  tx: Prisma.TransactionClient,
  token: string,
): Promise<void> {
  const dono = await tx.tokenConta.findUnique({
    where: { tokenHash: hashDe(token) },
    select: { usuarioId: true },
  });
  if (!dono) return;
  await tx.usuario.updateMany({
    where: { id: dono.usuarioId },
    data: { versaoSessao: { increment: 0 } },
  });
}

/** O link novo saiu: os do mesmo tipo criados antes dele deixam de valer. */
export async function invalidarAnteriores(token: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await travarContaDoToken(tx, token);
    const novo = await tx.tokenConta.findUnique({
      where: { tokenHash: hashDe(token) },
      select: { usuarioId: true, tipo: true, criadoEm: true },
    });
    if (!novo) return;
    await tx.tokenConta.updateMany({
      where: {
        usuarioId: novo.usuarioId,
        tipo: novo.tipo,
        usadoEm: null,
        criadoEm: { lt: novo.criadoEm },
      },
      data: { usadoEm: new Date() },
    });
  });
}

/**
 * Gasta o token e devolve o dono, ou null. A conferencia e a gravacao sao um
 * UPDATE so: de dois pedidos simultaneos, apenas um recebe o dono.
 */
export async function consumirToken(
  tx: Prisma.TransactionClient,
  token: string,
  tipo: TipoTokenConta,
  agora = new Date(),
): Promise<string | null> {
  const { tokenHash, ...condicoes } = valido(token, tipo);
  try {
    const { usuarioId } = await tx.tokenConta.update({
      where: { tokenHash, ...condicoes },
      data: { usadoEm: agora },
      select: { usuarioId: true },
    });
    return usuarioId;
  } catch (erro) {
    if (naoEncontrado(erro)) return null;
    throw erro;
  }
}

export type ResultadoDoEnvio = "enviado" | "limite" | "indisponivel";

/** Envia dentro da cota do dia. O que nao saiu devolve o que ocupou. */
async function enviarNaCota(
  uso: "essencial" | "comum",
  reserva: Reserva,
  montar: () => Promise<{ email: Email; token?: string } | null>,
): Promise<ResultadoDoEnvio> {
  const dia = await reservarDia(uso);
  let enviado = false;
  try {
    if (!dia) {
      console.error("Limite diario de e-mails atingido");
    } else {
      const pronto = await montar();
      enviado = pronto !== null && (await enviarEmail(pronto.email));
      if (enviado && pronto?.token) await invalidarAnteriores(pronto.token);
    }
  } catch (erro) {
    console.error("Falha no envio de e-mail da conta", descreverErro(erro));
  }
  if (enviado) return "enviado";
  await dia?.devolver();
  await reserva.devolver();
  return "indisponivel";
}

export async function enviarConfirmacao(
  usuarioId: string,
  email: string,
): Promise<ResultadoDoEnvio> {
  const reserva = await reservarConfirmacao(email, usuarioId);
  if (!reserva) return "limite";
  return enviarNaCota("comum", reserva, async () => {
    const token = await criarToken(usuarioId, email, TipoTokenConta.CONFIRMAR_EMAIL);
    return token ? { token, email: { para: email, ...emailDeConfirmacao(token) } } : null;
  });
}

/** Avisa o endereco antigo de que ele saiu da conta. */
export async function enviarAvisoDeTroca(usuarioId: string, antigo: string): Promise<void> {
  const reserva = await reservarAviso(usuarioId);
  if (!reserva) return;
  await enviarNaCota("essencial", reserva, async () => ({
    email: { para: antigo, ...emailDeAvisoDeTroca() },
  }));
}

/** Nao devolve nada: quem chama nao pode saber se o e-mail tem conta. */
export async function enviarRedefinicao(email: string): Promise<void> {
  const usuario = await prisma.usuario.findUnique({ where: { email }, select: { id: true } });
  if (!usuario) return;
  const reserva = await reservarRedefinicao(email);
  if (!reserva) return;
  await enviarNaCota("essencial", reserva, async () => {
    const token = await criarToken(usuario.id, email, TipoTokenConta.REDEFINIR_SENHA);
    return token ? { token, email: { para: email, ...emailDeRedefinicao(token) } } : null;
  });
}
