/** Aceita só caminho deste site, para o `next` da URL não levar a pessoa para fora. */
export function caminhoInterno(valor: unknown, padrao = "/"): string {
  if (typeof valor !== "string" || !valor.startsWith("/")) return padrao;
  // "//site" e "/\site" são endereços externos para o navegador, e tabulação ou
  // quebra de linha no meio é ignorada por ele antes de ler o endereço.
  // eslint-disable-next-line no-control-regex
  return /^\/[/\\]|[\u0000-\u001f]/.test(valor) ? padrao : valor;
}
