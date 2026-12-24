import NextAuth from "next-auth";
import type { Session } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { TipoPerfil } from "@prisma/client";
import { z } from "zod";

import {
  authorizeCredentials,
  INACTIVE_ACCOUNT_MESSAGE,
} from "@/lib/auth-credentials";
import { prisma } from "@/lib/prisma";

export { authorizeCredentials, INACTIVE_ACCOUNT_MESSAGE };

const nullableStringSchema = z.string().nullable();
const tokenSessionSchema = z.object({
  tipoPerfil: z.nativeEnum(TipoPerfil),
  ativo: z.boolean(),
  adotanteId: nullableStringSchema,
  organizacaoId: nullableStringSchema,
  acolhedorId: nullableStringSchema,
});

// `auth` nao e exportado: ele so le o cookie. Quem precisa da sessao usa
// getServerSession, que confere a conta no banco.
const {
  handlers,
  auth,
  signIn,
  signOut,
} = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "E-mail", type: "email" },
        password: { label: "Senha", type: "password" },
      },
      authorize: authorizeCredentials,
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.tipoPerfil = user.tipoPerfil;
        token.ativo = user.ativo;
        token.adotanteId = user.adotanteId;
        token.organizacaoId = user.organizacaoId;
        token.acolhedorId = user.acolhedorId;
      }

      return token;
    },
    session({ session, token }) {
      const enrichedToken = tokenSessionSchema.safeParse(token);

      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.tipoPerfil = enrichedToken.success ? enrichedToken.data.tipoPerfil : "ADOTANTE";
        session.user.ativo = enrichedToken.success ? enrichedToken.data.ativo : false;
        session.user.adotanteId = enrichedToken.success ? enrichedToken.data.adotanteId : null;
        session.user.organizacaoId = enrichedToken.success ? enrichedToken.data.organizacaoId : null;
        session.user.acolhedorId = enrichedToken.success ? enrichedToken.data.acolhedorId : null;
      }

      return session;
    },
  },
});

export { handlers, signIn, signOut };

/**
 * Unico ponto de leitura da sessao. O cookie guarda a conta como ela era no
 * login; aqui o estado vem do banco, a cada chamada. Conta desativada volta com
 * `ativo: false` e conta inexistente fica sem sessao. Se o banco falhar, o erro
 * sobe e o acesso e negado.
 *
 * Sem `cache` do React: ele so guarda resultado ao renderizar componentes, nao
 * em rotas HTTP, que sao tudo o que este app serve.
 */
export async function getServerSession(): Promise<Session | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const usuario = await prisma.usuario.findUnique({
    where: { id: session.user.id },
    select: { ativo: true, tipoPerfil: true },
  });
  if (!usuario) return null;

  return {
    ...session,
    user: { ...session.user, ativo: usuario.ativo, tipoPerfil: usuario.tipoPerfil },
  };
}
