import { Info } from "lucide-react";
import { TriagemReadOnly } from "@/components/app/TriagemReadOnly";
import type { AcessoAdotante, TriagemAdotante } from "@/lib/data/solicitacoes";

// Diz o que não aparece e por quê, para a falta não parecer erro (spec 013, B2).
const EXPLICACAO: Record<Exclude<AcessoAdotante, "COMPLETO">, { titulo: string; texto: string }> = {
  ANALISE: {
    titulo: "O endereço aparece depois da aprovação",
    texto: "Enquanto o pedido está em análise, você vê a triagem, mas não o endereço.",
  },
  REDUZIDO: {
    titulo: "Parte dos dados foi ocultada porque o pedido foi recusado",
    texto:
      "Telefone, endereço e respostas sobre saúde não aparecem mais. O restante da triagem fica visível por 90 dias depois da recusa.",
  },
  EXPIRADO: {
    titulo: "A triagem não está mais disponível",
    texto:
      "Passaram mais de 90 dias desde a recusa do pedido. Para proteger quem pediu, ficam só o nome e a cidade.",
  },
};

export function DadosDoAdotante({
  acesso,
  adotante,
  endereco,
}: {
  acesso: AcessoAdotante;
  /** `null` quando a triagem não vem (EXPIRADO). */
  adotante: (TriagemAdotante & { telefone?: string | null }) | null;
  endereco: { endereco: string | null; cep: string | null } | null;
}) {
  const explicacao = acesso === "COMPLETO" ? null : EXPLICACAO[acesso];
  return (
    <div className="space-y-6">
      {explicacao && (
        <div className="flex gap-3 rounded-xl border bg-surface-subtle p-4 text-sm leading-relaxed">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="font-medium">{explicacao.titulo}</p>
            <p className="text-muted-foreground">{explicacao.texto}</p>
          </div>
        </div>
      )}
      {acesso === "COMPLETO" && endereco?.endereco && (
        <section className="rounded-xl border bg-card p-4">
          <h3 className="mb-2 font-medium">Endereço</h3>
          <p className="break-words text-sm">{endereco.endereco}</p>
          {endereco.cep && <p className="text-sm text-muted-foreground">CEP {endereco.cep}</p>}
        </section>
      )}
      {acesso !== "EXPIRADO" && adotante && (
        <TriagemReadOnly adotante={adotante} semSaude={acesso === "REDUZIDO"} />
      )}
    </div>
  );
}
