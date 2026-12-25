import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ReenviarConfirmacao } from "@/components/app/conta/ReenviarConfirmacao";
import { useSessao, useSessaoIndisponivel } from "@/lib/data/hooks";
import {
  ensureSessaoLoaded,
  revalidarSessao,
  SESSAO_INDISPONIVEL_MESSAGE,
} from "@/lib/data/sessao";
import { focarConteudo } from "@/lib/ir-ao-login";
import type { SessaoUsuario } from "@/lib/domain/types";

// Telas que já tratam do assunto da faixa.
const SEM_FAIXA = ["/aceite", "/confirmar-email", "/redefinir-senha"];

/** Lembra, em toda página, o que falta para publicar animal ou pedir adoção. */
export function FaixaConta() {
  const sessao = useSessao();
  const indisponivel = useSessaoIndisponivel();
  const path = useRouterState({ select: (s) => s.location.pathname });
  // Na área logada, o próprio layout mostra o erro.
  const areaLogada = useRouterState({
    select: (s) => s.matches.some((m) => m.routeId === "/_authenticated"),
  });
  const pendente = sessao !== null && (!sessao.emailConfirmado || sessao.aceitePendente);

  // No celular, o link do e-mail abre em outra aba: ao voltar, a faixa se atualiza.
  useEffect(() => {
    if (!pendente) return;
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void revalidarSessao();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [pendente]);

  return (
    <>
      {/* A região existe desde o começo: leitor de tela só anuncia o que entra em uma que já estava lá. */}
      <div role="status">{indisponivel && !areaLogada && <AvisoSemResposta />}</div>
      {sessao && pendente && !SEM_FAIXA.includes(path) && (
        <AvisosDaConta sessao={sessao} path={path} />
      )}
    </>
  );
}

/** Nas páginas públicas: a pessoa pode estar logada, só não deu para saber. */
export function AvisoSemResposta() {
  return (
    <aside
      aria-label="Conta sem resposta"
      className="bg-warning-muted px-4 py-3 text-sm text-warning-muted-foreground"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p>{SESSAO_INDISPONIVEL_MESSAGE}</p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 text-foreground"
          onClick={() => {
            ensureSessaoLoaded().then(focarConteudo, () =>
              toast.error("Ainda sem resposta do servidor."),
            );
          }}
        >
          Tentar de novo
        </Button>
      </div>
    </aside>
  );
}

// Uma pendência por vez: as duas juntas tomariam um terço da tela do celular. O aceite
// vem antes porque se resolve ali mesmo.
export function AvisosDaConta({
  sessao,
  path,
}: {
  sessao: Pick<SessaoUsuario, "email" | "aceitePendente">;
  path: string;
}) {
  return (
    <aside
      aria-label="Pendência da conta"
      className="bg-warning-muted px-4 py-3 text-sm text-warning-muted-foreground"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {sessao.aceitePendente ? (
          <>
            <p>
              <strong>Falta o seu aceite dos termos</strong> para anunciar animal ou pedir adoção.
            </p>
            <Button asChild variant="outline" className="min-h-11 shrink-0 text-foreground">
              <Link to="/aceite" search={{ next: path }}>
                Ler e aceitar
              </Link>
            </Button>
          </>
        ) : (
          <>
            <p className="min-w-0 break-words">
              <strong>Confirme seu e-mail</strong> para anunciar animal ou pedir adoção. O link
              deve chegar em alguns minutos a {sessao.email}; se não chegar, peça outro.
            </p>
            <ReenviarConfirmacao className="shrink-0 sm:max-w-xs" />
          </>
        )}
      </div>
    </aside>
  );
}
