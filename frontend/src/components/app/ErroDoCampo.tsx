/** Mensagem embaixo do campo; o par de `marcar`, em `useErroDeCampo`. */
export function ErroDoCampo({ campo, texto }: { campo: string; texto?: string }) {
  if (!texto) return null;
  return (
    <p id={`${campo}-error`} role="alert" className="mt-1 text-xs text-destructive">
      {texto}
    </p>
  );
}
