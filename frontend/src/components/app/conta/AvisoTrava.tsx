import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ReenviarConfirmacao } from "@/components/app/conta/ReenviarConfirmacao";
import type { Trava } from "@/lib/data/conta";

/**
 * O servidor recusou por pendência da conta (contrato A6). Fica na tela, ao
 * contrário de um toast, porque a pessoa precisa agir antes de tentar de novo.
 */
export function AvisoTrava({
  trava,
  acao,
  observacao,
  voltarPara,
}: {
  trava: Trava;
  /** Completa "Para …": "anunciar o animal", "pedir a adoção". */
  acao: string;
  /** O que aconteceu com o que a pessoa acabou de enviar. */
  observacao?: string;
  voltarPara: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Num formulário longo, o aviso pode nascer fora da tela do celular.
  // As chaves importam: há navegador em que scrollIntoView devolve uma promessa, e o
  // React tentaria usá-la como função de limpeza.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center" });
  }, []);

  return (
    <div
      ref={ref}
      role="alert"
      className="space-y-3 rounded-xl bg-warning-muted p-4 text-sm leading-relaxed text-warning-muted-foreground"
    >
      <p>
        <strong>
          {trava === "EMAIL_NOT_CONFIRMED"
            ? `Para ${acao}, confirme seu e-mail.`
            : `Para ${acao}, aceite os termos atuais.`}
        </strong>{" "}
        {trava === "EMAIL_NOT_CONFIRMED" &&
          "Abra o link que chegar nele e depois tente de novo aqui. Se não chegar, peça outro."}
      </p>
      {observacao && <p>{observacao}</p>}
      {trava === "EMAIL_NOT_CONFIRMED" ? (
        <ReenviarConfirmacao />
      ) : (
        <Button asChild variant="outline" className="min-h-11 w-full text-foreground sm:w-auto">
          <Link to="/aceite" search={{ next: voltarPara }}>
            Ler e aceitar os termos
          </Link>
        </Button>
      )}
    </div>
  );
}
