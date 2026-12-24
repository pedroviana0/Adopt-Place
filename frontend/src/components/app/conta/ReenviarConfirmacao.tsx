import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MensagemConta } from "@/components/app/conta/MensagemConta";
import { codigoDoErro, reenviarConfirmacao } from "@/lib/data/conta";
import { revalidarSessao } from "@/lib/data/sessao";

type Resultado = { tipo: "erro" | "sucesso"; texto: string };

/** Traduz a resposta do reenvio (contrato A5) para quem está lendo. */
export function resultadoDoReenvio(erro: unknown): Resultado {
  switch (codigoDoErro(erro)) {
    case "TOO_MANY_REQUESTS":
      return {
        tipo: "erro",
        texto:
          "Já enviamos alguns links há pouco. Confira a caixa de entrada e o spam, ou tente de novo daqui a uma hora.",
      };
    case "ALREADY_CONFIRMED":
      return { tipo: "sucesso", texto: "Seu e-mail já está confirmado." };
    default:
      return { tipo: "erro", texto: "Não foi possível enviar o link agora. Tente de novo." };
  }
}

/** Botão de reenvio, para quem está com a sessão aberta. */
export function ReenviarConfirmacao({ className }: { className?: string }) {
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const enviar = async () => {
    setEnviando(true);
    setResultado(null);
    try {
      await reenviarConfirmacao();
      setResultado({
        tipo: "sucesso",
        texto: "Enviamos um novo link, que vale por 24 horas. Se não aparecer, olhe o spam.",
      });
    } catch (erro) {
      setResultado(resultadoDoReenvio(erro));
      if (codigoDoErro(erro) === "ALREADY_CONFIRMED") await revalidarSessao();
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className={className}>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 w-full text-foreground sm:w-auto"
        disabled={enviando}
        onClick={() => void enviar()}
      >
        {enviando ? "Enviando…" : "Reenviar e-mail de confirmação"}
      </Button>
      {resultado && (
        <div className="mt-2">
          <MensagemConta tipo={resultado.tipo}>{resultado.texto}</MensagemConta>
        </div>
      )}
    </div>
  );
}
