/**
 * Descreve um erro para o log sem dado pessoal: so o tipo e o codigo. A mensagem
 * fica de fora porque pode repetir o conteudo da consulta (nome, e-mail, CPF).
 */
export function descreverErro(erro: unknown): string {
  if (!(erro instanceof Error)) return "erro desconhecido";
  const codigo = "code" in erro && typeof erro.code === "string" ? ` ${erro.code}` : "";
  return `${erro.name}${codigo}`;
}
