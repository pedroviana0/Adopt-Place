import { Prisma, TipoTokenConta } from "@prisma/client";
import { compare, hash } from "bcryptjs";

import { consumirToken, tokenVale } from "@/lib/conta/tokens";
import { iniciarTentativa, liberarLogin } from "@/lib/login-rate-limit";
import { prisma } from "@/lib/prisma";

const CUSTO_DO_HASH = 12;

export async function confirmarEmail(token: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const usuarioId = await consumirToken(tx, token, TipoTokenConta.CONFIRMAR_EMAIL);
    if (!usuarioId) return false;
    await tx.usuario.update({
      where: { id: usuarioId },
      data: { emailConfirmadoEm: new Date() },
      select: { id: true },
    });
    return true;
  });
}

/** O que toda troca de senha faz: encerra as sessoes e os links de redefinicao. */
const novaSenha = (senhaHash: string) =>
  ({
    senhaHash,
    versaoSessao: { increment: 1 },
    tokensConta: {
      updateMany: {
        where: { tipo: TipoTokenConta.REDEFINIR_SENHA, usadoEm: null },
        data: { usadoEm: new Date() },
      },
    },
  }) satisfies Prisma.UsuarioUpdateInput;

export async function redefinirSenha(token: string, senha: string): Promise<boolean> {
  // Antes do bcrypt, que e lento: token qualquer nao pode ocupar o servidor.
  if (!(await tokenVale(token, TipoTokenConta.REDEFINIR_SENHA))) return false;
  const senhaHash = await hash(senha, CUSTO_DO_HASH);

  const email = await prisma.$transaction(async (tx) => {
    const id = await consumirToken(tx, token, TipoTokenConta.REDEFINIR_SENHA);
    if (!id) return null;
    const usuario = await tx.usuario.update({
      where: { id },
      data: novaSenha(senhaHash),
      select: { email: true },
    });
    // O link chegou nesse endereco, entao ele tambem fica confirmado.
    await tx.usuario.updateMany({
      where: { id, emailConfirmadoEm: null },
      data: { emailConfirmadoEm: new Date() },
    });
    return usuario.email;
  });
  if (!email) return false;

  await liberarLogin(email);
  return true;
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
    await prisma.usuario.update({
      where: { id: usuario.id, senhaHash: usuario.senhaHash },
      data: novaSenha(senhaHash),
      select: { id: true },
    });
    return true;
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2025") return false;
    throw erro;
  }
}
