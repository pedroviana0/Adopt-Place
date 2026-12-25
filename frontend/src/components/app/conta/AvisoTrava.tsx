import { useEffect, useRef } from "react";
import { BotaoAceite } from "@/components/app/conta/BotaoAceite";
import { ReenviarConfirmacao } from "@/components/app/conta/ReenviarConfirmacao";
import type { Trava } from "@/lib/data/conta";
import { useSessao } from "@/lib/data/hooks";
import { cn } from "@/lib/utils";

/**
 * O servidor recusou por pendência da conta (contrato A6). Fica na tela, ao
 * contrário de um toast, porque a pessoa precisa agir antes de tentar de novo. Quando
 * a sessão passa a dizer que a pendência acabou, vira a confirmação de que já pode.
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
  const resolvida =
    sessao !== null &&
    (trava === "EMAIL_NOT_CONFIRMED" ? sessao.emailConfirmado : !sessao.aceitePendente);
  // Num formulário longo, o aviso pode nascer fora da tela do celular.
  // As chaves importam: há navegador em que scrollIntoView devolve uma promessa, e o
  // React tentaria usá-la como função de limpeza.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, []);
  // O foco estava no link que acabou de sair da tela. Se a pessoa já foi a outro campo, fica lá.
  useEffect(() => {
    if (resolvida && document.activeElement === document.body) ref.current?.focus();
  }, [resolvida]);

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={cn(
        "space-y-3 rounded-xl p-4 text-sm leading-relaxed",
        resolvida
          ? "bg-success-muted text-success-muted-foreground"
          : "bg-warning-muted text-warning-muted-foreground",
      )}
    >
      {resolvida ? (
        <p>
          <strong>
            {trava === "EMAIL_NOT_CONFIRMED" ? "E-mail confirmado." : "Aceite registrado."}
          </strong>{" "}
          Agora você já pode {acao}: tente de novo aqui.
        </p>
      ) : (
        <Pendencia trava={trava} acao={acao} observacao={observacao} />
      )}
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
