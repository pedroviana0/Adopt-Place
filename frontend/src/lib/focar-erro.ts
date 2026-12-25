/**
 * Leva a pessoa ao primeiro campo com erro, na ordem da tela, e diz se havia algum.
 * Vale para qualquer campo com `aria-invalid`, inclusive o Select e os que só aparecem
 * conforme a resposta. No meio da tela, para a barra do topo e a do envio não o cobrirem.
 */
export function focarPrimeiroErro(formulario: HTMLElement | null): boolean {
  const campo = formulario?.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!campo) return false;
  campo.scrollIntoView({ block: "center", behavior: "instant" });
  campo.focus({ preventScroll: true });
  return true;
}
