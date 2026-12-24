import { useId, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Confirmacao } from "@/components/app/Confirmacao";
import { MensagemConta } from "@/components/app/conta/MensagemConta";

// Texto sujeito a revisão. Informa e manda perguntar; não orienta tratamento nem cita lei.
const ORIENTACAO: { titulo: string; texto: string }[] = [
  {
    titulo: "Tempo de vida",
    texto:
      "Cães e gatos podem viver 15 anos ou mais. Pense em como cuidar dele também se você mudar de casa, de trabalho ou de rotina.",
  },
  {
    titulo: "Porte",
    texto:
      "Filhotes crescem. Pergunte ao responsável o tamanho esperado e veja se o animal cabe no seu espaço e no seu dia a dia.",
  },
  {
    titulo: "Custos",
    texto:
      "Há gastos todo mês, como ração e higiene, e outros sem aviso, como uma consulta de emergência.",
  },
  {
    titulo: "Vacina",
    texto:
      "Pergunte quais vacinas o animal já tomou. As próximas ficam por sua conta, e quem indica quais e quando é o veterinário.",
  },
  {
    titulo: "Castração",
    texto:
      "Pergunte se o animal já é castrado. Se não for, combine com o responsável antes de levar o animal para casa.",
  },
  {
    titulo: "Microchip",
    texto:
      "É um chip de identificação colocado sob a pele, que ajuda a encontrar a família se o animal se perder. Pergunte se ele já tem e em nome de quem está o cadastro.",
  },
  {
    titulo: "A adoção é gratuita",
    texto: "No AdoptPlace, ninguém pode cobrar pelo animal. Se pedirem pagamento, não pague.",
  },
];

/** Orientação lida e confirmada antes do pedido (spec 013, RF-16). */
export function PedirAdocao({
  animal,
  aberto,
  onFechar,
  onEnviar,
}: {
  animal: string;
  aberto: boolean;
  onFechar: () => void;
  /** Rejeita com a mensagem a mostrar aqui; fechar é decisão de quem chama. */
  onEnviar: () => Promise<void>;
}) {
  const [enviando, setEnviando] = useState(false);
  return (
    <Dialog open={aberto} onOpenChange={(abrir) => !abrir && !enviando && onFechar()}>
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 p-0">
        <DialogHeader className="border-b px-6 py-4 pr-12 text-left">
          <DialogTitle className="break-words leading-snug">
            Antes de pedir a adoção de {animal}
          </DialogTitle>
          <DialogDescription>Leia com calma. Leva cerca de um minuto.</DialogDescription>
        </DialogHeader>
        {/* Monta de novo a cada abertura: a confirmação nunca vem marcada. */}
        <OrientacaoAdocao enviando={enviando} onEnviando={setEnviando} onEnviar={onEnviar} onFechar={onFechar} />
      </DialogContent>
    </Dialog>
  );
}

export function OrientacaoAdocao({
  enviando,
  onEnviando,
  onEnviar,
  onFechar,
}: {
  enviando: boolean;
  onEnviando: (enviando: boolean) => void;
  onEnviar: () => Promise<void>;
  onFechar: () => void;
}) {
  const id = useId();
  const [confirmada, setConfirmada] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async () => {
    onEnviando(true);
    setErro(null);
    try {
      await onEnviar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar o pedido.");
    } finally {
      onEnviando(false);
    }
  };

  return (
    <>
      {/* Foco por teclado: sem isso, quem não usa mouse não rola o texto. */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Orientação para adotar"
        className="min-h-0 flex-1 overflow-y-auto px-6 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <dl className="space-y-4">
          {ORIENTACAO.map(({ titulo, texto }) => (
            <div key={titulo}>
              <dt className="font-medium">{titulo}</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{texto}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="space-y-3 border-t px-6 py-4">
        <Confirmacao
          id={`${id}-orientacao`}
          marcada={confirmada}
          onMudar={setConfirmada}
          disabled={enviando}
        >
          Li e entendi a orientação, e quero seguir com o pedido.
        </Confirmacao>
        {erro && <MensagemConta tipo="erro">{erro}</MensagemConta>}
        <DialogFooter className="gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={enviando}
            onClick={onFechar}
          >
            Agora não
          </Button>
          <Button
            type="button"
            className="min-h-11"
            disabled={!confirmada || enviando}
            onClick={() => void enviar()}
          >
            {enviando && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {enviando ? "Enviando…" : "Enviar pedido"}
          </Button>
        </DialogFooter>
      </div>
    </>
  );
}
