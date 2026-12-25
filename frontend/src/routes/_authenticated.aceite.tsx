import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ScrollText } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { AsyncState } from "@/components/app/AsyncState";
import { MarcacoesLegais } from "@/components/app/conta/MarcacoesLegais";
import { MensagemConta } from "@/components/app/conta/MensagemConta";
import { PaginaConta } from "@/components/app/conta/PaginaConta";
import { destinoDoAceite } from "@/lib/caminho-interno";
import { adiarAceite, codigoDoErro, registrarAceite, versoesLegaisQuery } from "@/lib/data/conta";
import { useSessao } from "@/lib/data/hooks";
import { contaMudou } from "@/lib/data/sessao";
import { ACEITES_VAZIOS, aceitesSchema, type AceitesInput } from "@/lib/schemas/cadastro";

export const Route = createFileRoute("/_authenticated/aceite")({
  validateSearch: z.object({
    next: z.string().optional(),
    /** Aberta ao lado de uma página que ficou esperando: termina aqui, sem abrir outra igual. */
    outraAba: z.boolean().optional().catch(undefined),
  }),
  head: () => ({
    meta: [
      { title: "Aceite dos termos — AdoptPlace" },
      { name: "description", content: "Leia e aceite os textos atuais do AdoptPlace." },
    ],
  }),
  component: Page,
});

function Page() {
  const sessao = useSessao();
  const router = useRouter();
  const { next, outraAba } = Route.useSearch();
  const destino = destinoDoAceite(next);
  const versoes = useQuery(versoesLegaisQuery);
  const [erro, setErro] = useState<string | null>(null);
  const [registrado, setRegistrado] = useState(false);
  const f = useForm<AceitesInput>({
    resolver: zodResolver(aceitesSchema),
    defaultValues: ACEITES_VAZIOS,
  });

  if (!sessao) return null;
  const seguir = () => {
    adiarAceite(sessao.usuarioId);
    router.history.replace(destino);
  };

  if (outraAba && (registrado || !sessao.aceitePendente)) {
    return (
      <PaginaConta
        focar
        icon={ScrollText}
        title={registrado ? "Aceite registrado" : "Seu aceite está em dia"}
        description={
          registrado
            ? "Feche esta aba e volte à anterior: o que você preencheu continua lá."
            : "Você já aceitou a versão atual dos textos. Pode fechar esta aba."
        }
      >
        <Button type="button" variant="outline" className="min-h-11 w-full" onClick={seguir}>
          Ir para o início
        </Button>
      </PaginaConta>
    );
  }

  // Quem acabou de aceitar já está saindo da tela: nada de trocar o conteúdo no caminho.
  const saindo = f.formState.isSubmitting || f.formState.isSubmitSuccessful;
  if (!sessao.aceitePendente && !saindo) {
    return (
      <PaginaConta
        icon={ScrollText}
        title="Seu aceite está em dia"
        description="Você já aceitou a versão atual dos textos."
      >
        <Button type="button" className="min-h-11 w-full" onClick={seguir}>
          Continuar
        </Button>
      </PaginaConta>
    );
  }

  const onSubmit = f.handleSubmit(async () => {
    if (!versoes.data) return;
    setErro(null);
    try {
      await registrarAceite(versoes.data);
    } catch (e) {
      if (codigoDoErro(e) === "TERMS_OUTDATED") {
        // O aceite vale para o texto que estava na tela: com texto novo, marca de novo.
        f.reset(ACEITES_VAZIOS);
        await versoes.refetch();
        setErro("Os textos mudaram agora há pouco. Leia a versão nova e marque de novo.");
      } else {
        setErro("Não foi possível registrar o aceite agora. Tente de novo.");
      }
      return;
    }
    setRegistrado(true);
    await contaMudou();
    if (!outraAba) seguir();
  });

  return (
    <PaginaConta
      icon={ScrollText}
      title="Leia e aceite os termos"
      description="Falta o seu aceite da versão atual. Sem ele você continua navegando, mas não anuncia animal nem pede adoção."
    >
      <AsyncState
        isLoading={versoes.isPending}
        isError={versoes.isError}
        error={new Error("Não foi possível carregar a versão atual dos textos.")}
        onRetry={() => void versoes.refetch()}
        className=""
      >
        <form method="post" noValidate onSubmit={onSubmit} className="space-y-4">
          <MarcacoesLegais
            valores={f.watch()}
            erros={f.formState.errors}
            onMudar={(campo, valor) => f.setValue(campo, valor, { shouldValidate: true })}
          />
          {erro && <MensagemConta tipo="erro">{erro}</MensagemConta>}
          <Button type="submit" className="min-h-11 w-full" disabled={f.formState.isSubmitting}>
            {f.formState.isSubmitting ? "Registrando…" : "Aceitar e continuar"}
          </Button>
        </form>
      </AsyncState>
      {outraAba ? (
        <p className="text-sm text-muted-foreground">
          Para deixar para depois, feche esta aba e volte à anterior.
        </p>
      ) : (
        <Button type="button" variant="ghost" className="min-h-11 w-full" onClick={seguir}>
          Agora não
        </Button>
      )}
    </PaginaConta>
  );
}
