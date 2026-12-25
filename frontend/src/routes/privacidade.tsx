import { createFileRoute } from "@tanstack/react-router";
import { PaginaTexto } from "@/components/app/PaginaTexto";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [{ title: "Política de privacidade — AdoptPlace" }, { name: "description", content: "Política de privacidade do AdoptPlace." }],
  }),
  component: Page,
});

function Page() {
  return (
    <PaginaTexto title="Política de privacidade">
      <p className="rounded-xl border border-border bg-card p-4 text-foreground">
        O texto da política de privacidade está em preparação. Quando estiver pronto, será publicado nesta página.
      </p>
    </PaginaTexto>
  );
}
