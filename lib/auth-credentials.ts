import { compare } from "bcryptjs";
import { CredentialsSignin } from "next-auth";
import { z } from "zod";

import { iniciarTentativa, ipDoVisitante } from "@/lib/login-rate-limit";
import { prisma } from "@/lib/prisma";

export const INACTIVE_ACCOUNT_MESSAGE =
  "Conta desativada. Entre em contato com o administrador";

/**
 * O NextAuth leva `code` ao navegador, no endereco da resposta:
 * `/login?error=CredentialsSignin&code=ACCOUNT_DISABLED`. Senha errada, e-mail
 * inexistente e conta travada vao com `code=credentials`.
 */
export class ContaDesativadaError extends CredentialsSignin {
  code = "ACCOUNT_DISABLED";
}

// SEC-02 (revisao de seguranca da banca, 29/11/2026): hash descartavel para
// e-mail inexistente. Sem ele, o login so chama o bcrypt (lento) quando a conta
// existe, e a diferenca de tempo revela quais e-mails estao cadastrados. O
// valor e um hash bcrypt real de uma senha aleatoria: a comparacao sempre roda
// e sempre falha. O custo (12) acompanha o do cadastro: se um mudar, mude o
// outro.
const DUMMY_HASH =
  "$2a$12$1/Ss5apnTks4h/0De6aSLOknKIgOXiyUI9yduQRwHjmpIBUG2wFlm";

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export async function authorizeCredentials(
  rawCredentials: unknown,
  request?: Pick<Request, "headers">,
) {
  const parsed = credentialsSchema.safeParse(rawCredentials);

  if (!parsed.success) {
    return null;
  }

  const email = parsed.data.email;

  // Limite de tentativas: passado o limite na janela, o login fica travado e
  // responde igual a credencial invalida. O bcrypt roda
  // assim mesmo, para o bloqueio nao ser percebido pelo tempo de resposta.
  const tentativa = await iniciarTentativa(email, ipDoVisitante(request?.headers));
  if (tentativa.bloqueada) {
    await compare(parsed.data.password, DUMMY_HASH);
    return null;
  }

  const usuario = await prisma.usuario.findUnique({
    where: { email },
    include: {
      adotante: { select: { id: true } },
      organizacao: { select: { id: true } },
      acolhedor: { select: { id: true } },
    },
  });

  // Sempre compara, mesmo sem usuario, para o tempo de resposta nao denunciar
  // se o e-mail existe. O resultado para e-mail inexistente e sempre falso.
  const passwordMatches = await compare(
    parsed.data.password,
    usuario?.senhaHash ?? DUMMY_HASH,
  );

  if (!usuario || !passwordMatches) {
    return null;
  }

  await tentativa.acertou();

  // So depois da senha certa: assim a conta desativada nao confirma, para quem
  // nao sabe a senha, que aquele e-mail esta cadastrado.
  if (!usuario.ativo) {
    throw new ContaDesativadaError(INACTIVE_ACCOUNT_MESSAGE);
  }

  return {
    id: usuario.id,
    email: usuario.email,
    tipoPerfil: usuario.tipoPerfil,
    ativo: usuario.ativo,
    adotanteId: usuario.adotante?.id ?? null,
    organizacaoId: usuario.organizacao?.id ?? null,
    acolhedorId: usuario.acolhedor?.id ?? null,
    versaoSessao: usuario.versaoSessao,
  };
}
