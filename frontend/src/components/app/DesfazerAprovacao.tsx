import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDestructiveAction } from "@/components/app/ConfirmDestructiveAction";

/** Para a adoção que não vai mais acontecer (spec 013, contrato B3). */
export function DesfazerAprovacao({
  adotante,
  animal,
  disabled,
  onDesfazer,
}: {
  adotante: string;
  animal: string;
  disabled: boolean;
  onDesfazer: (observacoes: string) => Promise<void>;
}) {
  const id = useId();
  const [obs, setObs] = useState("");

  return (
    <ConfirmDestructiveAction
      title="Desfazer a aprovação?"
      item={`${adotante} → ${animal}`}
      consequence={`O pedido passa a constar como recusado, ${adotante} recebe um aviso e a conversa entre vocês é encerrada. ${animal} fica fora da vitrine até você anunciar de novo.`}
      confirmLabel="Desfazer aprovação"
      cancelLabel="Voltar"
      disabled={disabled}
      onAbrir={() => setObs("")}
      onConfirm={() => onDesfazer(obs.trim())}
      trigger={
        <Button variant="ghost" className="min-h-11 px-2 underline underline-offset-4">
          Desfazer aprovação
        </Button>
      }
    >
      <div>
        <Label htmlFor={id} className="mb-1 block text-sm">
          Observações (opcional)
        </Label>
        <Textarea
          id={id}
          rows={3}
          maxLength={1000}
          value={obs}
          onChange={(e) => setObs(e.target.value)}
          aria-describedby={`${id}-limite`}
        />
        <p id={`${id}-limite`} className="mt-1 text-right text-xs text-muted-foreground">
          {obs.length}/1000
        </p>
      </div>
    </ConfirmDestructiveAction>
  );
}
