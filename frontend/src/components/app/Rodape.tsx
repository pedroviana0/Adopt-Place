import { Link } from "@tanstack/react-router";
import { contatoDaEquipe } from "@/lib/contato";

const LINKS = [
  { to: "/quem-somos", label: "Quem somos" },
  { to: "/termos", label: "Termos de uso" },
  { to: "/privacidade", label: "Privacidade" },
] as const;

export function Rodape() {
  const contato = contatoDaEquipe();
  return (
    <footer className="border-t border-border/60 bg-card/40 px-4 py-6 text-center text-xs leading-relaxed text-muted-foreground">
      <img
        src="/logo.png"
        alt="AdoptPlace"
        className="mx-auto mb-2 h-8 w-auto dark:rounded-md dark:bg-white dark:p-1 dark:shadow-sm"
      />
      <nav aria-label="Rodapé" className="flex flex-wrap justify-center gap-x-5">
        {LINKS.map(({ to, label }) => (
          <Link
            key={to}
            to={to}
            className="inline-flex min-h-11 items-center text-sm underline-offset-4 hover:text-foreground hover:underline"
          >
            {label}
          </Link>
        ))}
        {contato && (
          <a
            href={`mailto:${contato}`}
            className="inline-flex min-h-11 items-center text-sm underline-offset-4 hover:text-foreground hover:underline"
          >
            Fale com a equipe
          </a>
        )}
      </nav>
      AdoptPlace · Volta Redonda/RJ · TCC IFRJ Pinheiral 2026
    </footer>
  );
}
