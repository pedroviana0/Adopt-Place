import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  fetchSolicitacaoGerenciada,
  decidirSolicitacao,
  concluirAdocao,
  type DecisaoSolicitacao,
} from "@/lib/data/solicitacoes";
import { StatusSolicitacaoBadge } from "@/components/app/StatusBadge";
import { DadosDoAdotante } from "@/components/app/DadosDoAdotante";
import { AsyncState } from "@/components/app/AsyncState";
import { ConcluirAdocao } from "@/components/app/ConcluirAdocao";
import { DesfazerAprovacao } from "@/components/app/DesfazerAprovacao";
import { ConfirmDestructiveAction } from "@/components/app/ConfirmDestructiveAction";
import { codigoDoErro } from "@/lib/data/conta";
import { formatarData } from "@/lib/date";

const DECIDIDO: Record<DecisaoSolicitacao, string> = {
  APROVADA: "Solicitação aprovada",
  RECUSADA: "Solicitação recusada",
  DESFAZER_APROVACAO: "Aprovação desfeita. O animal está fora da vitrine.",
};

export const Route = createFileRoute("/_authenticated/dashboard/solicitacoes/$solicitacaoId")({
  head: () => ({
    meta: [
      { title: "Detalhe da solicitação — AdoptPlace" },
      { name: "description", content: "Revise a triagem do adotante." },
    ],
  }),
  component: Page,
});

function Page() {
  const { solicitacaoId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [obs, setObs] = useState("");
  const [saving, setSaving] = useState<DecisaoSolicitacao | "con" | null>(null);

  const solicitacaoQuery = useQuery({
    queryKey: ["solicitacao-gerenciada", solicitacaoId],
    queryFn: () => fetchSolicitacaoGerenciada(solicitacaoId),
  });

  if (solicitacaoQuery.isLoading || solicitacaoQuery.isError || !solicitacaoQuery.data)
    return (
      <AsyncState
        isLoading={solicitacaoQuery.isLoading}
        isError={solicitacaoQuery.isError}
        error={solicitacaoQuery.error}
        onRetry={() => solicitacaoQuery.refetch()}
        isEmpty={!solicitacaoQuery.isLoading && !solicitacaoQuery.isError && !solicitacaoQuery.data}
        emptyState={{
          title: "Solicitação não encontrada",
          description: "Ela pode ter sido removida ou não estar disponível para este perfil.",
          action: { label: "Voltar às solicitações", to: "/dashboard/solicitacoes" },
        }}
      >
        <span />
      </AsyncState>
    );

  const solic = solicitacaoQuery.data;

  const reler = async () => {
    await queryClient.invalidateQueries({ queryKey: ["solicitacoes-gerenciadas"] });
    await queryClient.invalidateQueries({ queryKey: ["solicitacao-gerenciada", solicitacaoId] });
  };
  const afterMutation = async (msg: string) => {
    await reler();
    toast.success(msg);
    navigate({ to: "/dashboard/solicitacoes" });
  };

  const decidir = async (decisao: DecisaoSolicitacao, observacoes: string, throwOnError = false) => {
    setSaving(decisao);
    try {
      await decidirSolicitacao(solicitacaoId, decisao, observacoes || undefined);
      await afterMutation(DECIDIDO[decisao]);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Erro";
      toast.error(message);
      // Outra pessoa decidiu antes: a tela passa a mostrar como o pedido está.
      if (codigoDoErro(e) === "INVALID_TRANSITION") void reler();
      if (throwOnError) throw new Error(message);
    } finally {
      setSaving(null);
    }
  };
  const concluir = async () => {
    setSaving("con");
    try {
      await concluirAdocao(solicitacaoId);
      await afterMutation("Adoção concluída!");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Erro";
      toast.error(message);
      throw new Error(message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <div>
      <Link
        to="/dashboard/solicitacoes"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Solicitações
      </Link>
      <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
        <div className="min-w-0 flex-1">
          <p className="font-serif text-xl font-semibold">
            <Link
              to="/adotantes/$adotanteId"
              params={{ adotanteId: solic.adotante.id }}
              // Em outra aba, para não perder a observação já digitada.
              target="_blank"
              rel="noopener"
              className="underline-offset-4 hover:underline"
            >
              {solic.adotante.nomeCompleto}
              <ExternalLink className="ml-1.5 inline h-4 w-4" aria-hidden="true" />
              <span className="sr-only"> (abre em outra aba)</span>
            </Link>{" "}
            → {solic.animal.nome}
          </p>
          <p className="text-xs text-muted-foreground">
            Enviada em {formatarData(solic.dataSolicitacao)}
          </p>
        </div>
        <StatusSolicitacaoBadge status={solic.status} />
      </div>

      <div className="mt-6">
        <h2 className="font-serif text-lg font-semibold">Dados do adotante</h2>
        <div className="mt-3">
          <DadosDoAdotante
            acesso={solic.adotante.acesso}
            adotante={solic.adotante}
            endereco={solic.adotante}
          />
        </div>
      </div>

      {solic.status === "EM_ANALISE" && (
        <div className="mt-6 rounded-xl border bg-card p-4">
          <Label htmlFor="obs" className="mb-1 block text-sm">
            Observações (opcional)
          </Label>
          <Textarea id="obs" rows={3} maxLength={1000} value={obs} onChange={(e) => setObs(e.target.value)} aria-describedby="obs-limit" />
          <p id="obs-limit" className="mt-1 text-right text-xs text-muted-foreground">{obs.length}/1000</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={saving !== null} onClick={() => decidir("APROVADA", obs)}>
              {saving === "APROVADA" ? "Aprovando..." : "Aprovar"}
            </Button>
            <ConfirmDestructiveAction
              title="Recusar esta solicitação?"
              item={`${solic.adotante.nomeCompleto} → ${solic.animal.nome}`}
              consequence="A observação informada e a decisão serão registradas para o adotante."
              confirmLabel="Recusar solicitação"
              disabled={saving !== null}
              onConfirm={() => decidir("RECUSADA", obs, true)}
              trigger={<Button variant="outline">Recusar</Button>}
            />
          </div>
        </div>
      )}
      {solic.status === "APROVADA" && (
        <div className="mt-6 rounded-xl border bg-card p-4">
          <ConcluirAdocao
            adotante={solic.adotante.nomeCompleto}
            animal={solic.animal.nome}
            disabled={saving !== null}
            onConcluir={concluir}
          />
          <div className="mt-5 border-t pt-3">
            <p className="text-sm text-muted-foreground">A adoção não vai mais acontecer?</p>
            <div className="-ml-2">
              <DesfazerAprovacao
                adotante={solic.adotante.nomeCompleto}
                animal={solic.animal.nome}
                disabled={saving !== null}
                onDesfazer={(observacoes) => decidir("DESFAZER_APROVACAO", observacoes, true)}
              />
            </div>
          </div>
        </div>
      )}
      {solic.observacoes && (
        <div className="mt-4 rounded-xl border bg-muted/40 p-3 text-sm">
          <p className="text-xs text-muted-foreground">Observações registradas</p>
          <p>{solic.observacoes}</p>
        </div>
      )}
    </div>
  );
}
