import { useState } from "react";
import { Check, Copy, LogIn } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CONTAS_DEMO } from "./contas-demo";

export type ContasDemoProps = {
  /** Senha de `VITE_DEMO_PASSWORD`; vazia quando o build não a recebeu. */
  senha: string | undefined;
  /** Preenche o formulário e envia o login. Rejeita se o login falhar. */
  onEntrar: (email: string, senha: string) => Promise<void>;
};

const painel =
  "w-full max-w-sm rounded-xl border border-white/20 bg-white/10 p-4 text-white/85 backdrop-blur-md";

export default function ContasDemo({ senha, onEntrar }: ContasDemoProps) {
  // Conta em processo de login: trava os botões e mostra "Entrando…" só na linha dela.
  const [entrandoComo, setEntrandoComo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);

  if (!senha) {
    return (
      <div role="alert" className={painel}>
        <p className="text-sm font-medium text-white">Contas de demonstração indisponíveis</p>
        <p className="mt-1 text-xs">
          Este ambiente foi publicado sem a senha de demonstração. Configure VITE_DEMO_PASSWORD e
          publique de novo.
        </p>
      </div>
    );
  }

  const entrarComo = async (email: string) => {
    if (entrandoComo) return;
    setEntrandoComo(email);
    try {
      await onEntrar(email, senha);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro no login");
      setEntrandoComo(null);
    }
  };

  const copiar = async (texto: string, chave: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(chave);
      window.setTimeout(() => setCopiado((atual) => (atual === chave ? null : atual)), 1500);
    } catch {
      toast.message(`Copie manualmente: ${texto}`);
    }
  };

  return (
    <div className={painel}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-white">Contas de demonstração</p>
        <button
          type="button"
          onClick={() => copiar(senha, "senha")}
          className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2 py-1 text-xs text-white/90 transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          aria-label="Copiar a senha das contas de demonstração"
        >
          {copiado === "senha" ? (
            <Check className="size-3.5 shrink-0" aria-hidden />
          ) : (
            <Copy className="size-3.5 shrink-0" aria-hidden />
          )}
          Senha: <code className="min-w-0 break-all font-mono">{senha}</code>
        </button>
      </div>
      <ul className="flex flex-col gap-1.5">
        {CONTAS_DEMO.map((conta) => (
          <li
            key={conta.email}
            className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 p-2"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-white">
                {conta.papel}
                <span className="font-normal text-white/60"> · {conta.area}</span>
              </p>
              <p className="truncate font-mono text-[11px] text-white/70">{conta.email}</p>
            </div>
            <button
              type="button"
              onClick={() => copiar(conta.email, conta.email)}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-white/70 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              aria-label={`Copiar o e-mail ${conta.email}`}
              title="Copiar e-mail"
            >
              {copiado === conta.email ? (
                <Check className="size-4" aria-hidden />
              ) : (
                <Copy className="size-4" aria-hidden />
              )}
            </button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-7 shrink-0 gap-1.5 px-2.5 text-xs"
              disabled={entrandoComo !== null}
              onClick={() => entrarComo(conta.email)}
            >
              <LogIn className="size-3.5" aria-hidden />
              {entrandoComo === conta.email ? "Entrando…" : "Entrar"}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
