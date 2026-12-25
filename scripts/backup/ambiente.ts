// Foto do ambiente tirada ANTES de qualquer import do Prisma. O Prisma Client
// carrega sozinho um `.env` quando e importado, e nem sempre o da pasta atual:
// vale o da pasta onde ele foi gerado. Aqui so conta o que quem executa definiu,
// para ninguem copiar ou restaurar o banco errado sem perceber.
//
// Por isso este precisa ser o primeiro import de cada script desta pasta.
const ambiente = { ...process.env };

type Variavel =
  | "DATABASE_URL"
  | "RESTORE_DATABASE_URL"
  | "BACKUP_ENCRYPTION_KEY"
  | "UPLOADTHING_TOKEN";

export function lerVariavel(nome: Variavel): string | undefined {
  return ambiente[nome] || undefined;
}

export function exigirVariavel(nome: Variavel): string {
  const valor = lerVariavel(nome);
  if (!valor) {
    throw new Error(`Defina ${nome} no terminal. Os scripts de copia nao leem o arquivo .env.`);
  }
  return valor;
}
