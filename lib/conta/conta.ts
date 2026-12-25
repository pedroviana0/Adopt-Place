import { Prisma, TipoPerfil, TipoTokenConta } from "@prisma/client";
import { compare, hash } from "bcryptjs";

import { consumirToken, jaConfirmou, perfilDoToken, travarContaDoToken } from "@/lib/conta/tokens";
import { iniciarTentativa, liberarLogin } from "@/lib/login-rate-limit";
import { prisma } from "@/lib/prisma";
import { adminPasswordSchema } from "@/lib/schemas/common";

const CUSTO_DO_HASH = 12;

/** Repetir o link que confirmou da certo de novo, sem mudar nada. */
export async function confirmarEmail(token: string): Promise<boolean> {
  const agora = new Date();
  return prisma.$transaction(async (tx) => {
    await travarContaDoToken(tx, token);
    const usuarioId = await consumirToken(tx, token, TipoTokenConta.CONFIRMAR_EMAIL, agora);
    if (!usuarioId) return jaConfirmou(tx, token);
    await tx.usuario.update({
      where: { id: usuarioId },
      // O mesmo instante do token: e como `jaConfirmou` reconhece o link.
      data: { emailConfirmadoEm: agora },
      select: { id: true },
    });
    return true;
  });
}

/**
 * O que toda troca de senha faz: encerra as sessoes e os links de redefinicao.
 * `where` e a gravacao da conta sao um UPDATE so; se nada casa, lanca P2025. A
 * conta vem antes dos tokens, na mesma ordem de `travarContaDoToken`.
 */
async function gravarSenha(
  tx: Prisma.TransactionClient,
  where: { id: string; senhaHash?: string },
  senhaHash: string,
): Promise<string> {
  const { email } = await tx.usuario.update({
    where,
    data: { senhaHash, versaoSessao: { increment: 1 } },
    select: { email: true },
  });
  await tx.tokenConta.updateMany({
    where: { usuarioId: where.id, tipo: TipoTokenConta.REDEFINIR_SENHA, usadoEm: null },
    data: { usadoEm: new Date() },
  });
  return email;
}

/**
 * Troca o e-mail so se a conta ainda for a que teve a senha conferida. A conta
 * volta a ficar sem confirmacao, e os links ja enviados deixam de valer.
 */
export async function gravarNovoEmail(
  tx: Prisma.TransactionClient,
  conferida: { id: string; email: string; senhaHash: string },
  email: string,
): Promise<boolean> {
  const { count } = await tx.usuario.updateMany({
    where: conferida,
    data: { email, emailConfirmadoEm: null },
  });
  if (count === 0) return false;
  await tx.tokenConta.updateMany({
    where: { usuarioId: conferida.id, usadoEm: null },
    data: { usadoEm: new Date() },
  });
  return true;
}

/** So administrador tem regra propria; o minimo comum ja foi conferido na entrada. */
export const senhaFracaParaAdmin = (tipoPerfil: TipoPerfil, senha: string) =>
  tipoPerfil === TipoPerfil.ADMIN && !adminPasswordSchema.safeParse(senha).success;

export async function redefinirSenha(
  token: string,
  senha: string,
): Promise<"feito" | "token-invalido" | "senha-fraca"> {
  // Antes do bcrypt, que e lento: token qualquer nao pode ocupar o servidor.
  const perfil = await perfilDoToken(token, TipoTokenConta.REDEFINIR_SENHA);
  if (!perfil) return "token-invalido";
  // O token nao e gasto: a pessoa escolhe outra senha no mesmo link.
  if (senhaFracaParaAdmin(perfil, senha)) return "senha-fraca";
  const senhaHash = await hash(senha, CUSTO_DO_HASH);

  const email = await prisma.$transaction(async (tx) => {
    await travarContaDoToken(tx, token);
    const id = await consumirToken(tx, token, TipoTokenConta.REDEFINIR_SENHA);
    if (!id) return null;
    const daConta = await gravarSenha(tx, { id }, senhaHash);
    // O link chegou nesse endereco, entao ele tambem fica confirmado.
    await tx.usuario.updateMany({
      where: { id, emailConfirmadoEm: null },
      data: { emailConfirmadoEm: new Date() },
    });
    return daConta;
  });
  if (!email) return "token-invalido";

  await liberarLogin(email);
  return "feito";
}

export type ConferenciaDeSenha = "certa" | "errada" | "bloqueada";

/** Senha de quem ja esta logado, com o mesmo limite de tentativas do login. */
export async function conferirSenha(
  usuario: { email: string; senhaHash: string },
  senha: string,
  ip: string | null,
): Promise<ConferenciaDeSenha> {
  const tentativa = await iniciarTentativa(usuario.email, ip);
  if (tentativa.bloqueada) return "bloqueada";
  if (!(await compare(senha, usuario.senhaHash))) return "errada";
  await tentativa.acertou();
  return "certa";
}

/** Falso se a senha mudou enquanto o pedido corria. */
export async function trocarSenha(
  usuario: { id: string; senhaHash: string },
  senha: string,
): Promise<boolean> {
  const senhaHash = await hash(senha, CUSTO_DO_HASH);
  try {
    await prisma.$transaction((tx) =>
      gravarSenha(tx, { id: usuario.id, senhaHash: usuario.senhaHash }, senhaHash),
    );
    return true;
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2025") return false;
    throw erro;
  }
}
