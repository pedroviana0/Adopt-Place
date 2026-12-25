import { Fragment, useEffect, useState } from "react";
import { createFileRoute, Outlet, redirect, useRouter, useRouterState } from "@tanstack/react-router";
import { devePedirAceite } from "@/lib/data/conta";
import { AsyncState } from "@/components/app/AsyncState";
import { ensureSessaoLoaded, SESSAO_INDISPONIVEL_MESSAGE } from "@/lib/data/sessao";
import { useSessao, useSessaoIndisponivel } from "@/lib/data/hooks";
import { focarConteudo, irAoAceite, irAoLoginSemSessao } from "@/lib/ir-ao-login";

function AuthPending() {
  return (
    <div className="mx-auto grid min-h-[50vh] max-w-6xl place-items-center px-4">
      <p className="text-sm text-muted-foreground">Carregando…</p>
    </div>
  );
}

// T033 (fix of F1): while the real session is still resolving — notably on SSR,
// hard refresh, or a direct URL, where `beforeLoad` is skipped server-side —
// render a loading state instead of the previous blank flash. Authenticated
// users receive a session and see the protected tree; unauthenticated users are
// redirected to /login by `beforeLoad`. This also closes the F2 blank window,
// since protected leaves no longer render before the session exists.
function AuthenticatedLayout() {
  const sessao = useSessao();
  const indisponivel = useSessaoIndisponivel();
  const router = useRouter();
  const path = useRouterState({ select: (s) => s.location.pathname });
  // Termos novos pedem aceite no próximo acesso (spec 013, RF-05). Fica aqui, e não
  // no beforeLoad, porque ele não roda no navegador depois de recarregar a página.
  const pedirAceite = sessao !== null && path !== "/aceite" && devePedirAceite(sessao);
  useEffect(() => {
    if (pedirAceite) void irAoAceite(router);
  }, [pedirAceite, path, router]);

  // Página aberta direto pelo endereço: o beforeLoad não roda, então a ida ao login sai
  // daqui. Só na montagem, para não disputar com quem acabou de sair da conta.
  useEffect(() => {
    let montado = true;
    void irAoLoginSemSessao(router, () => montado);
    return () => {
      montado = false;
    };
  }, [router]);

  if (indisponivel) return <SessaoIndisponivel />;
  if (!sessao || pedirAceite) return <AuthPending />;
  // A chave recomeça a página quando a conta muda: nada digitado em uma passa para a outra.
  return (
    <Fragment key={sessao.usuarioId}>
      <Outlet />
    </Fragment>
  );
}

export function SessaoIndisponivel() {
  const router = useRouter();
  const [tentando, setTentando] = useState(false);
  // O botão continua na tela durante a tentativa, para o foco não se perder.
  const tentar = async () => {
    if (tentando) return;
    setTentando(true);
    try {
      await ensureSessaoLoaded();
      focarConteudo();
      await irAoLoginSemSessao(router);
    } catch {
      // Continua nesta tela, com a mesma oferta.
    } finally {
      setTentando(false);
    }
  };
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <AsyncState
        isLoading={false}
        isError
        error={new Error(tentando ? "Verificando sua conta…" : SESSAO_INDISPONIVEL_MESSAGE)}
        errorTitle="Sem resposta do servidor"
        onRetry={() => void tentar()}
      >
        <span />
      </AsyncState>
    </div>
  );
}

export const Route = createFileRoute("/_authenticated")({
  // Guard against the real session contract (AUTH-SESSION-01 / GET /api/session).
  // SSR is skipped here (server-side cookie forwarding is out of scope); the
  // client-side loading gate above prevents the blank first paint.
  beforeLoad: async ({ location }) => {
    if (typeof window === "undefined") return;
    let s;
    try {
      s = await ensureSessaoLoaded();
    } catch {
      return; // Sem resposta não é "sem sessão": o layout mostra o erro e a nova tentativa.
    }
    if (!s) {
      throw redirect({ to: "/login", search: { next: location.pathname + location.searchStr } });
    }
  },
  component: AuthenticatedLayout,
});
