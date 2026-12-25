/** Como o adotante aparece no perfil publico (spec 013, RF-13). */
export function primeiroNome(nomeCompleto: string): string {
  return nomeCompleto.trim().split(/\s+/)[0] || "Adotante";
}

/** Como o acolhedor aparece ate ter um pedido aprovado (spec 013, RF-13). */
export function formatPublicFosterName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] ?? "Acolhedor";
  const lastName = parts.length > 1 ? parts.at(-1) : null;

  return lastName ? `${firstName} ${lastName[0]?.toUpperCase()}.` : firstName;
}
