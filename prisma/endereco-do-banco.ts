// Parametros aceitos no endereco. Fica de fora tudo que troca o servidor por tras
// do que aparece na tela, como `host` e `port`. `schema` e aceito, mas aparece.
const PARAMETROS = new Set([
  "sslmode",
  "channel_binding",
  "connect_timeout",
  "pool_timeout",
  "connection_limit",
  "pgbouncer",
  "schema",
]);

/**
 * `servidor/banco`, sem usuario nem senha. Recusa endereco ambiguo, e a mensagem
 * nunca repete o valor recebido: um pedaco dele pode ser a senha.
 */
export function descreverBanco(url: string | undefined): string {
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
    nomes.some((nome) => !PARAMETROS.has(nome)) ||
    // Repetido, a tela mostraria o primeiro e o Prisma usaria o ultimo.
    new Set(nomes).size !== nomes.length ||
    schema === "" ||
    url.split("@").length !== 2
  ) {
    throw new Error(
      `DATABASE_URL ausente ou invalida. Use postgresql://usuario:senha@host/banco, com os caracteres especiais da senha escapados. Parametros aceitos, uma vez cada: ${[...PARAMETROS].join(", ")}.`,
    );
  }
  return `${endereco.host}${endereco.pathname}${schema ? `?schema=${schema}` : ""}`;
}
