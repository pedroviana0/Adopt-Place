import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Confirmacao } from "@/components/app/Confirmacao";
import { ConfirmDestructiveAction } from "@/components/app/ConfirmDestructiveAction";

/** Concluir pede duas confirmações separadas, sempre desmarcadas ao abrir (spec 013, RF-17). */
export function ConcluirAdocao({
  adotante,
  animal,
  disabled,
  tamanho,
  onConcluir,
}: {
  adotante: string;
  animal: string;
  disabled: boolean;
  tamanho?: "sm";
  onConcluir: () => Promise<void>;
}) {
  const [documento, setDocumento] = useState(false);
  const [contrato, setContrato] = useState(false);

  return (
    <ConfirmDestructiveAction
      title="Concluir esta adoção?"
      item={`${adotante} → ${animal}`}
      consequence="O animal passa a constar como adotado e o pedido é encerrado."
      confirmLabel="Concluir adoção"
      confirmVariant="default"
      disabled={disabled}
      podeConfirmar={documento && contrato}
      onAbrir={() => {
        setDocumento(false);
        setContrato(false);
      }}
      onConfirm={onConcluir}
      trigger={<Button size={tamanho}>Concluir adoção</Button>}
    >
      <ConfirmacoesDaConclusao
        documento={documento}
        contrato={contrato}
        onDocumento={setDocumento}
        onContrato={setContrato}
      />
    </ConfirmDestructiveAction>
  );
}

export function ConfirmacoesDaConclusao({
  documento,
  contrato,
  onDocumento,
  onContrato,
}: {
  documento: boolean;
  contrato: boolean;
  onDocumento: (marcada: boolean) => void;
  onContrato: (marcada: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <Confirmacao id={`${id}-documento`} marcada={documento} onMudar={onDocumento}>
        Conferi o documento com foto de quem vai adotar.
      </Confirmacao>
      <Confirmacao id={`${id}-contrato`} marcada={contrato} onMudar={onContrato}>
        O contrato de adoção foi assinado.
      </Confirmacao>
      <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
        O AdoptPlace não recebe cópia do documento. Ficam registrados só a data e quem confirmou.
      </p>
    </div>
  );
}
