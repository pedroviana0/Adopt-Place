import { spawn } from "node:child_process";

import { descreverBancoComSchema } from "../../../prisma/endereco-do-banco";

/*
 * Apoio dos testes que ESCREVEM num Postgres de verdade. So rodam em banco
 * desta maquina: o .env de quem desenvolve pode apontar para outro lugar. No CI
 * a falta do banco local e erro, para o teste nunca ser pulado em silencio.
 */

try {
  process.loadEnvFile();
} catch {
  // Sem .env (CI): as variaveis ja vem do ambiente.
}

const HOSTS_LOCAIS = ["localhost", "127.0.0.1", "[::1]"];

export function ehLocal(url: string | undefined): boolean {
  try {
    // Recusa `?host=`, que levaria a conexao para outro servidor.
    descreverBancoComSchema(url);
    return HOSTS_LOCAIS.includes(new URL(url ?? "").hostname);
  } catch {
    return false;
  }
}

// Chave do HMAC do limite de login, igual em todos os processos do teste.
process.env.NEXTAUTH_SECRET ||= "segredo-so-de-teste";

export const temBancoLocal = ehLocal(process.env.DATABASE_URL);

// Estes testes sobem varios processos de uma vez: numa maquina ocupada, abrir
// conexao passa dos 5 s que o Prisma espera por padrao.
function comEspera(url: string): string {
  const endereco = new URL(url);
  endereco.searchParams.set("connect_timeout", "60");
  endereco.searchParams.set("pool_timeout", "60");
  return endereco.toString();
}

if (temBancoLocal) process.env.DATABASE_URL = comEspera(process.env.DATABASE_URL!);

// Passe esta URL explicitamente ao criar cliente: sem ela, o Prisma pode achar
// sozinho o .env de outra pasta.
export const urlDoBanco = process.env.DATABASE_URL ?? "";

if (!temBancoLocal && process.env.CI) {
  throw new Error("O CI precisa de um Postgres em localhost na DATABASE_URL.");
}

export type Saida = { codigo: number | null; texto: string };

/** Roda um arquivo num processo Node separado e devolve tudo que ele escreveu. */
export function rodar(
  argumentos: string[],
  env: Record<string, string | undefined> = {},
): Promise<Saida> {
  return new Promise((resolve, reject) => {
    const processo = spawn(process.execPath, argumentos, {
      env: { ...process.env, DATABASE_URL: urlDoBanco, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let texto = "";
    processo.stdout.on("data", (parte) => (texto += parte));
    processo.stderr.on("data", (parte) => (texto += parte));
    processo.on("error", reject);
    processo.on("close", (codigo) => resolve({ codigo, texto }));
  });
}

export const rodarTs = (
  arquivo: string,
  env?: Record<string, string | undefined>,
  argumentos: string[] = [],
) => rodar(["--import", "tsx", arquivo, ...argumentos], env);
