/** Aceita só caminho deste site, para o `next` da URL não levar a pessoa para fora. */
export function caminhoInterno(valor: unknown, padrao = "/"): string {
  if (typeof valor !== "string" || !valor.startsWith("/")) return padrao;
  // "//site" é endereço externo; barra invertida, tabulação ou quebra de linha o navegador
  // troca ou ignora antes de ler o endereço, e podem virar um.
  // eslint-disable-next-line no-control-regex
  return /^\/\/|[\\\u0000-\u001f]/.test(valor) ? padrao : valor;
}

/**
 * Para onde ir depois do aceite. Quem abriu `/aceite` sem sessão volta do login com a
 * própria tela como destino: vale o que estava guardado dentro dela.
 */
export function destinoDoAceite(valor: unknown): string {
  const destino = destinoDoLogin(valor);
  const { pathname, searchParams } = new URL(destino, "http://interno");
  if (!/^\/aceite\/?$/i.test(pathname)) return destino;
  return destinoDoAceite(searchParams.get("next"));
}

/** Para onde ir depois do login: caminho deste site, e nunca o próprio login. */
export function destinoDoLogin(valor: unknown): string {
  const destino = caminhoInterno(valor);
  try {
    const { pathname } = new URL(destino, "http://interno");
    return /^\/+login(\/|$)/i.test(decodeURIComponent(pathname)) ? "/" : destino;
  } catch {
    return "/";
  }
}
