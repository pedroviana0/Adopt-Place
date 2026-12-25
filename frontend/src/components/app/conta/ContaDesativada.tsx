import { MensagemConta } from "@/components/app/conta/MensagemConta";
import { contatoDaEquipe } from "@/lib/contato";

export function ContaDesativada() {
  const contato = contatoDaEquipe();
  return (
    <MensagemConta tipo="erro">
      Esta conta está desativada.
      {contato && (
        <>
          {" "}
          Para falar com a equipe, escreva para{" "}
          <a href={`mailto:${contato}`} className="font-medium underline underline-offset-4">
            {contato}
          </a>
          .
        </>
      )}
    </MensagemConta>
  );
}
