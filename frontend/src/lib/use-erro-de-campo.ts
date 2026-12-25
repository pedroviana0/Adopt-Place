import { useEffect, useRef, useState } from "react";
import { focarPrimeiroErro } from "@/lib/focar-erro";

/** Um erro por vez, no próprio campo, que recebe o foco. Para formulário sem react-hook-form. */
export function useErroDeCampo() {
  const formulario = useRef<HTMLFormElement>(null);
  const [erro, setErro] = useState<{ campo: string; texto: string } | null>(null);
  // Depois do desenho, com o campo já marcado. Acusar de novo o mesmo campo foca de novo.
  useEffect(() => {
    if (erro) focarPrimeiroErro(formulario.current);
  }, [erro]);

  return {
    formulario,
    acusar: (campo: string, texto: string) => setErro({ campo, texto }),
    limpar: () => setErro(null),
    /** Texto do erro, se for deste campo (o `id` do elemento). */
    erroDe: (campo: string) => (erro?.campo === campo ? erro.texto : undefined),
    /** Marca o campo; `ajuda` é o texto de apoio que ele já descrevia. */
    marcar: (campo: string, ajuda?: string) => {
      const comErro = erro?.campo === campo;
      return {
        "aria-invalid": comErro || undefined,
        "aria-describedby": [ajuda, comErro && `${campo}-error`].filter(Boolean).join(" ") || undefined,
      };
    },
  };
}
