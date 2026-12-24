import { createHash, randomBytes } from "node:crypto";

import { Prisma, TipoTokenConta } from "@prisma/client";

import { enviarEmail } from "@/lib/email/enviar";
import { emailDeConfirmacao, emailDeRedefinicao } from "@/lib/email/modelos";
import { podeEnviar } from "@/lib/login-rate-limit";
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
 * Cria o token e invalida os anteriores do mesmo tipo. Devolve null se a conta
 * nao usa mais aquele e-mail: o link provaria a posse do endereco errado.
 */
export async function criarToken(
  usuarioId: string,
  email: string,
  tipo: TipoTokenConta,
): Promise<string | null> {
  const token = randomBytes(32).toString("base64url");
  const agora = new Date();
  try {
    await prisma.$transaction(async (tx) => {
      // Nao muda nada: segura a linha da conta, para que dois pedidos ao mesmo
      // tempo nao deixem dois tokens valendo nem cruzem com a troca de e-mail.
      await tx.usuario.update({ where: { id: usuarioId, email }, data: { email }, select: { id: true } });
      await tx.tokenConta.updateMany({
        where: { usuarioId, tipo, usadoEm: null },
        data: { usadoEm: agora },
      });
      await tx.tokenConta.create({
        data: {
          usuarioId,
          tipo,
          tokenHash: hashDe(token),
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
export async function tokenVale(token: string, tipo: TipoTokenConta): Promise<boolean> {
  return (await prisma.tokenConta.count({ where: valido(token, tipo) })) > 0;
}

/**
 * Gasta o token e devolve o dono, ou null. A conferencia e a gravacao sao um
 * UPDATE so: de dois pedidos simultaneos, apenas um recebe o dono.
 */
export async function consumirToken(
  tx: Prisma.TransactionClient,
  token: string,
  tipo: TipoTokenConta,
): Promise<string | null> {
  const { tokenHash, ...condicoes } = valido(token, tipo);
  try {
    const { usuarioId } = await tx.tokenConta.update({
      where: { tokenHash, ...condicoes },
      data: { usadoEm: new Date() },
      select: { usuarioId: true },
    });
    return usuarioId;
  } catch (erro) {
    if (naoEncontrado(erro)) return null;
    throw erro;
  }
}

export async function enviarConfirmacao(usuarioId: string, email: string): Promise<void> {
  const token = await criarToken(usuarioId, email, TipoTokenConta.CONFIRMAR_EMAIL);
  if (token) await enviarEmail({ para: email, ...emailDeConfirmacao(token) });
}

/** Nao devolve nada: quem chama nao pode saber se o e-mail tem conta. */
export async function enviarRedefinicao(email: string): Promise<void> {
  if (!(await podeEnviar("redefinicao", email))) return;
  const usuario = await prisma.usuario.findUnique({ where: { email }, select: { id: true } });
  if (!usuario) return;
  const token = await criarToken(usuario.id, email, TipoTokenConta.REDEFINIR_SENHA);
  if (token) await enviarEmail({ para: email, ...emailDeRedefinicao(token) });
}
