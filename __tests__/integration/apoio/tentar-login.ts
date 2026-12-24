import { authorizeCredentials } from "../../../lib/auth-credentials";
import { prisma } from "../../../lib/prisma";

// Processo separado do teste de SC-06: tenta entrar com cada senha, em ordem, e
// escreve quais entraram.
async function main() {
  const senhas = JSON.parse(process.env.TESTE_SENHAS ?? "[]") as string[];
  const entrou: boolean[] = [];
  for (const password of senhas) {
    entrou.push(
      (await authorizeCredentials({ email: process.env.TESTE_EMAIL, password })) !== null,
    );
  }
  console.log(JSON.stringify({ pid: process.pid, entrou }));
}

void main().finally(() => prisma.$disconnect());
