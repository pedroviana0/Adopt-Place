import { useEffect, useRef } from "react";
import { BotaoAceite } from "@/components/app/conta/BotaoAceite";
import { ReenviarConfirmacao } from "@/components/app/conta/ReenviarConfirmacao";
import type { Trava } from "@/lib/data/conta";
import { useSessao } from "@/lib/data/hooks";
import { cn } from "@/lib/utils";

/**
 * O servidor recusou por pendência da conta (contrato A6). Fica na tela, ao
 * contrário de um toast, porque a pessoa precisa agir antes de tentar de novo. Quando
 * a sessão passa a dizer que ela acabou, mostra a outra, se houver, ou que já pode.
 */
export function AvisoTrava({
  trava,
  acao,
  observacao,
}: {
  trava: Trava;
  /** Completa "Para …": "anunciar o animal", "pedir a adoção". */
  acao: string;
  /** O que aconteceu com o que a pessoa acabou de enviar. */
  observacao?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const sessao = useSessao();
  const pendente = (qual: Trava) =>
    qual === "EMAIL_NOT_CONFIRMED" ? !sessao?.emailConfirmado : sessao?.aceitePendente !== false;
  const outra = trava === "EMAIL_NOT_CONFIRMED" ? "TERMS_PENDING" : "EMAIL_NOT_CONFIRMED";
  const falta = pendente(trava) ? trava : pendente(outra) ? outra : null;
  const feito =
    falta !== trava &&
    (trava === "EMAIL_NOT_CONFIRMED" ? "E-mail confirmado." : "Aceite registrado.");
  // Num formulário longo, o aviso pode nascer fora da tela do celular.
  // As chaves importam: há navegador em que scrollIntoView devolve uma promessa, e o
  // React tentaria usá-la como função de limpeza.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, []);
  // O foco estava no link que acabou de sair da tela. Se a pessoa já foi a outro campo, fica lá.
  useEffect(() => {
    if (feito && document.activeElement === document.body) ref.current?.focus();
  }, [feito, falta]);

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={cn(
        "space-y-3 rounded-xl p-4 text-sm leading-relaxed",
        falta
          ? "bg-warning-muted text-warning-muted-foreground"
          : "bg-success-muted text-success-muted-foreground",
      )}
    >
      {feito && (
        <p>
          <strong>{feito}</strong>{" "}
          {falta ? "Ainda falta um passo." : `Agora você já pode ${acao}: tente de novo aqui.`}
        </p>
      )}
      {falta && <Pendencia trava={falta} acao={acao} observacao={observacao} />}
    </div>
  );
}

function Pendencia({ trava, acao, observacao }: Parameters<typeof AvisoTrava>[0]) {
  return (
    <>
      <p>
        <strong>
          {trava === "EMAIL_NOT_CONFIRMED"
            ? `Para ${acao}, confirme seu e-mail.`
            : `Para ${acao}, aceite os termos atuais.`}
        </strong>{" "}
        {trava === "EMAIL_NOT_CONFIRMED"
          ? "Abra o link que chegar nele e depois tente de novo aqui. Se não chegar, peça outro."
          : "Eles abrem em outra aba; depois do aceite, volte a esta."}
      </p>
      {observacao && <p>{observacao}</p>}
      {trava === "EMAIL_NOT_CONFIRMED" ? (
        <ReenviarConfirmacao />
      ) : (
        <BotaoAceite rotulo="Ler e aceitar os termos" className="w-full sm:w-auto" />
      )}
    </>
  );
}
