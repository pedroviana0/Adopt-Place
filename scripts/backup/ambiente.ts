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

// Parametros aceitos no endereco. Fica de fora tudo que muda o destino da
// conexao por tras do que aparece na tela, como `host`, `port` e `schema`.
const PARAMETROS = new Set(["sslmode", "channel_binding", "connect_timeout", "pgbouncer"]);

/**
 * So host e nome do banco: usuario e senha nunca vao para a tela.
 *
 * Senha com `/`, `?`, `#` ou `@` sem escape faz o URL cortar o endereco no lugar
 * errado, e um pedaco dela viraria host ou caminho. Por isso so passa o formato
 * sem ambiguidade; em qualquer duvida, a mensagem nao repete nada do valor.
 */
export function descreverBanco(url: string): string {
  const endereco = URL.canParse(url) ? new URL(url) : null;
  if (
    !endereco ||
    !/^postgres(ql)?:$/.test(endereco.protocol) ||
    !endereco.username ||
    !endereco.hostname ||
    !/^\/[\w-]+$/.test(endereco.pathname) ||
    endereco.hash ||
    [...endereco.searchParams.keys()].some((nome) => !PARAMETROS.has(nome)) ||
    url.split("@").length !== 2
  ) {
    throw new Error(
      `Endereco do banco invalido. Use postgresql://usuario:senha@host/banco, com os caracteres especiais da senha escapados (@ vira %40, / vira %2F, # vira %23, ? vira %3F). Parametros aceitos: ${[...PARAMETROS].join(", ")}.`,
    );
  }
  return `${endereco.host}${endereco.pathname}`;
}
