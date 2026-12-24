import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ReenviarConfirmacao } from "@/components/app/conta/ReenviarConfirmacao";
import { useSessao } from "@/lib/data/hooks";
import { revalidarSessao } from "@/lib/data/sessao";
import type { SessaoUsuario } from "@/lib/domain/types";

// Telas que já tratam do assunto da faixa.
const SEM_FAIXA = ["/aceite", "/confirmar-email", "/redefinir-senha"];

/** Lembra, em toda página, o que falta para publicar animal ou pedir adoção. */
export function FaixaConta() {
  const sessao = useSessao();
  const path = useRouterState({ select: (s) => s.location.pathname });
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

  if (!sessao || !pendente || SEM_FAIXA.includes(path)) return null;
  return <AvisosDaConta sessao={sessao} path={path} />;
}

export function AvisosDaConta({
  sessao,
  path,
}: {
  sessao: Pick<SessaoUsuario, "email" | "emailConfirmado" | "aceitePendente">;
  path: string;
}) {
  return (
    <aside
      aria-label="Pendências da conta"
      className="space-y-3 bg-warning-muted px-4 py-3 text-sm text-warning-muted-foreground"
    >
      {sessao.aceitePendente && (
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <strong>Falta o seu aceite dos termos.</strong> Sem ele, não dá para anunciar animal nem
            pedir adoção.
          </p>
          <Button asChild variant="outline" className="min-h-11 shrink-0 text-foreground">
            <Link to="/aceite" search={{ next: path }}>
              Ler e aceitar
            </Link>
          </Button>
        </div>
      )}
      {!sessao.emailConfirmado && (
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 break-words">
            <strong>Confirme seu e-mail.</strong> Abra o link que enviamos para {sessao.email}. Sem
            isso, não dá para anunciar animal nem pedir adoção.
          </p>
          <ReenviarConfirmacao className="shrink-0 sm:max-w-xs" />
        </div>
      )}
    </aside>
  );
}
