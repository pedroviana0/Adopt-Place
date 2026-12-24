import { PrismaClient } from "@prisma/client";

/**
 * Roda um script de banco: mostra em qual banco vai mexer (sem usuario nem
 * senha), fecha a conexao e sai com erro se algo falhar.
 */
export function executar(tarefa: (prisma: PrismaClient) => Promise<void>): void {
  // O construtor do Prisma e quem carrega o .env.
  const prisma = new PrismaClient();
  Promise.resolve()
    .then(() => {
      const url = new URL(process.env.DATABASE_URL ?? "");
      console.log(`Banco: ${url.host}${url.pathname}`);
    })
    .catch(() => {
      throw new Error("DATABASE_URL ausente ou invalida.");
    })
    .then(() => tarefa(prisma))
    .catch((erro: unknown) => {
      console.error(erro instanceof Error ? erro.message : "Falha desconhecida");
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
