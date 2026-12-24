import { useEffect, useRef, useState } from "react";
import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { devePedirAceite } from "@/lib/data/conta";
import { AsyncState } from "@/components/app/AsyncState";
import { ensureSessaoLoaded, SESSAO_INDISPONIVEL_MESSAGE } from "@/lib/data/sessao";
import { useSessao, useSessaoIndisponivel } from "@/lib/data/hooks";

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
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  // Termos novos pedem aceite no próximo acesso (spec 013, RF-05). Fica aqui, e não
  // no beforeLoad, porque ele não roda no navegador depois de recarregar a página.
  const pedirAceite = sessao !== null && path !== "/aceite" && devePedirAceite(sessao);
  useEffect(() => {
    if (pedirAceite) navigate({ to: "/aceite", search: { next: path }, replace: true });
  }, [pedirAceite, path, navigate]);

  // Página aberta direto pelo endereço, sem sessão: o beforeLoad não roda, então a ida
  // ao login sai daqui. Só na montagem, para não disputar com quem acabou de sair da conta.
  const caminhoInicial = useRef(path);
  useEffect(() => {
    let montado = true;
    ensureSessaoLoaded().then(
      (s) => {
        if (!s && montado) {
          navigate({ to: "/login", search: { next: caminhoInicial.current }, replace: true });
        }
      },
      () => undefined,
    );
    return () => {
      montado = false;
    };
  }, [navigate]);

  if (indisponivel) return <SessaoIndisponivel path={path} />;
  if (!sessao || pedirAceite) return <AuthPending />;
  return <Outlet />;
}

function SessaoIndisponivel({ path }: { path: string }) {
  const navigate = useNavigate();
  const [tentando, setTentando] = useState(false);
  const tentar = async () => {
    setTentando(true);
    try {
      const s = await ensureSessaoLoaded();
      if (!s) navigate({ to: "/login", search: { next: path } });
    } catch {
      // Continua nesta tela, com a mesma oferta.
    } finally {
      setTentando(false);
    }
  };
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <AsyncState
        isLoading={tentando}
        isError
        error={new Error(SESSAO_INDISPONIVEL_MESSAGE)}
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
      throw redirect({ to: "/login", search: { next: location.pathname } });
    }
  },
  component: AuthenticatedLayout,
});
