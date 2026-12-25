import { useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSessaoIndisponivel } from "@/lib/data/hooks";
import { focarConteudo } from "@/lib/ir-ao-login";
import { ensureSessaoLoaded, SESSAO_INDISPONIVEL_MESSAGE } from "@/lib/data/sessao";

/**
 * Páginas públicas: a leitura da sessão falhou, e a pessoa pode estar logada. Na
 * área logada, o próprio layout mostra o erro.
 */
export function AvisoSemResposta() {
  const indisponivel = useSessaoIndisponivel();
  const areaLogada = useRouterState({
    select: (s) => s.matches.some((m) => m.routeId === "/_authenticated"),
  });
  // A região existe desde o começo: leitor de tela só anuncia o que entra em uma que já estava lá.
  return (
    <div role="status">
      {indisponivel && !areaLogada && (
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
      )}
    </div>
  );
}
