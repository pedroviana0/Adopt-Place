import type { PrismaClient } from "@prisma/client";

/*
 * Trava dos scripts que apagam ou criam dado ficticio (spec 012, contratos 5 e
 * 6). Sao duas chaves independentes: a variavel de quem executa e a marca
 * gravada no proprio banco. Um DATABASE_URL errado no terminal nao basta.
 */

export const ID_AMBIENTE = "ambiente";
export const DOMINIO_DEMO = "@example.com";
const TAMANHO_MINIMO_SENHA = 12;

export class SeedRecusadoError extends Error {}

/** Confere as variaveis e devolve a senha. Nao toca no banco. */
export function lerAutorizacaoDoSeed(env: NodeJS.ProcessEnv): string {
  if (env.PERMITIR_SEED_DEMO !== "true") {
    throw new SeedRecusadoError(
      "Seed recusado: defina PERMITIR_SEED_DEMO=true. O seed APAGA todos os dados do banco.",
    );
  }
  const senha = env.SEED_DEMO_PASSWORD ?? "";
  if (senha.trim().length < TAMANHO_MINIMO_SENHA) {
    throw new SeedRecusadoError(
      `Seed recusado: defina SEED_DEMO_PASSWORD com pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`,
    );
  }
  return senha;
}

export async function exigirBancoDemo(prisma: PrismaClient): Promise<void> {
  const ambiente = await prisma.configuracaoAmbiente.findUnique({
    where: { id: ID_AMBIENTE },
    select: { demo: true },
  });
  if (!ambiente?.demo) {
    throw new SeedRecusadoError(
      "Seed recusado: este banco nao esta marcado como demonstracao. Se for mesmo o banco da demo, rode npm run demo:marcar.",
    );
  }
}

/** Marca o banco como demo. Recusa se houver usuario que nao seja ficticio. */
export async function marcarBancoDemo(prisma: PrismaClient): Promise<void> {
  const reais = await prisma.usuario.count({
    where: { NOT: { email: { endsWith: DOMINIO_DEMO, mode: "insensitive" } } },
  });
  if (reais > 0) {
    throw new Error(
      `Marca recusada: ha ${reais} usuario(s) com e-mail fora de ${DOMINIO_DEMO}. Este banco pode ter dados reais.`,
    );
  }
  await prisma.configuracaoAmbiente.upsert({
    where: { id: ID_AMBIENTE },
    create: { id: ID_AMBIENTE, demo: true },
    update: { demo: true },
  });
}
