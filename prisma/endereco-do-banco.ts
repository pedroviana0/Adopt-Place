/*
 * Unica regra para reconhecer o endereco de um banco. Este arquivo nao importa
 * nada: os scripts de copia o usam antes de carregar o Prisma.
 */

// Parametros aceitos no endereco. Fica de fora tudo que muda o destino da
// conexao por tras do que aparece na tela, como `host`, `port` e `schema`.
const PARAMETROS = ["sslmode", "channel_binding", "connect_timeout", "pgbouncer"];

// So para os scripts que escrevem pelo Prisma: os testes isolam cada execucao
// num schema proprio. Aqui o `schema` e aceito porque aparece na tela.
const PARAMETROS_DO_PRISMA = [...PARAMETROS, "pool_timeout", "connection_limit", "schema"];

/**
 * Senha com `/`, `?`, `#` ou `@` sem escape faz o URL cortar o endereco no lugar
 * errado, e um pedaco dela viraria host ou caminho. Por isso so passa o formato
 * sem ambiguidade; em qualquer duvida, a mensagem nao repete nada do valor.
 */
function descrever(url: string | undefined, aceitos: string[]): string {
  const endereco = url && URL.canParse(url) ? new URL(url) : null;
  const nomes = [...(endereco?.searchParams.keys() ?? [])];
  const schema = endereco?.searchParams.get("schema");
  if (
    !url ||
    !endereco ||
    !/^postgres(ql)?:$/.test(endereco.protocol) ||
    !endereco.username ||
    !endereco.hostname ||
    !/^\/[\w-]+$/.test(endereco.pathname) ||
    endereco.hash ||
    nomes.some((nome) => !aceitos.includes(nome)) ||
    // Repetido, a tela mostraria o primeiro e o Prisma usaria o ultimo.
    new Set(nomes).size !== nomes.length ||
    schema === "" ||
    url.split("@").length !== 2
  ) {
    throw new Error(
      `Endereco do banco ausente ou invalido. Use postgresql://usuario:senha@host/banco, com os caracteres especiais da senha escapados (@ vira %40, / vira %2F, # vira %23, ? vira %3F). Parametros aceitos, uma vez cada: ${aceitos.join(", ")}.`,
    );
  }
  return `${endereco.host}${endereco.pathname}${schema ? `?schema=${schema}` : ""}`;
}

/** `servidor/banco`, sem usuario nem senha. Recusa endereco ambiguo ou com `schema`. */
export function descreverBanco(url: string | undefined): string {
  return descrever(url, PARAMETROS);
}

/** Igual a `descreverBanco`, mas aceita e mostra o `schema`. A copia nao usa esta. */
export function descreverBancoComSchema(url: string | undefined): string {
  return descrever(url, PARAMETROS_DO_PRISMA);
}
