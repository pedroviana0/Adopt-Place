import { createFileRoute } from "@tanstack/react-router";
import { PaginaTexto } from "@/components/app/PaginaTexto";

export const Route = createFileRoute("/termos")({
  head: () => ({
    meta: [{ title: "Termos de uso — AdoptPlace" }, { name: "description", content: "Termos de uso do AdoptPlace." }],
  }),
  component: Page,
});

function Page() {
  return (
    <PaginaTexto title="Termos de uso">
      <p className="rounded-xl border border-border bg-card p-4 text-foreground">
        O texto dos termos de uso está em preparação. Quando estiver pronto, será publicado nesta página.
      </p>
    </PaginaTexto>
  );
}
