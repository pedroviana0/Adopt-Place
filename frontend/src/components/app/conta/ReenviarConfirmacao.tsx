import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { MensagemConta } from "@/components/app/conta/MensagemConta";
import {
  ANCORA_TROCAR_EMAIL,
  codigoDoErro,
  perfilDaConta,
  reenviarConfirmacao,
} from "@/lib/data/conta";
import { useSessao } from "@/lib/data/hooks";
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
    case "EMAIL_UNAVAILABLE":
      return {
        tipo: "erro",
        texto:
          "Não conseguimos enviar o e-mail agora. Sua conta continua criada: tente de novo mais tarde.",
      };
    default:
      return { tipo: "erro", texto: "Não foi possível enviar o link agora. Tente de novo." };
  }
}

/** Botão de reenvio, para quem está com a sessão aberta. */
export function ReenviarConfirmacao({ className }: { className?: string }) {
  const sessao = useSessao();
  const perfil = sessao && perfilDaConta(sessao.tipoPerfil);
  const noPerfil = useRouterState({ select: (s) => s.location.pathname }) === perfil;
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const enviar = async () => {
    setEnviando(true);
    setResultado(null);
    try {
      await reenviarConfirmacao();
      setResultado({
        tipo: "sucesso",
        texto:
          "Enviamos um novo link, que vale por 24 horas. Use este: os anteriores deixam de valer. Se não aparecer, olhe o spam.",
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
      <div className="flex flex-wrap items-center gap-x-4">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 text-foreground"
          disabled={enviando}
          onClick={() => void enviar()}
        >
          {enviando ? "Enviando…" : "Reenviar e-mail"}
        </Button>
        {perfil && (
          <Link
            to={perfil}
            hash={ANCORA_TROCAR_EMAIL}
            // Em outra aba, para não perder um formulário no meio. No perfil, é a mesma página.
            target={noPerfil ? undefined : "_blank"}
            rel={noPerfil ? undefined : "noopener"}
            className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
          >
            O e-mail está errado?
            {!noPerfil && <span className="sr-only"> (abre em outra aba)</span>}
          </Link>
        )}
      </div>
      {resultado && (
        <div className="mt-2">
          <MensagemConta tipo={resultado.tipo}>{resultado.texto}</MensagemConta>
        </div>
      )}
    </div>
  );
}
