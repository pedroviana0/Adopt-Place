import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { PaginaTexto } from "@/components/app/PaginaTexto";

export const Route = createFileRoute("/quem-somos")({
  head: () => ({
    meta: [
      { title: "Quem somos — AdoptPlace" },
      {
        name: "description",
        content: "O AdoptPlace aproxima animais resgatados de famílias que querem adotar.",
      },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <PaginaTexto title="Quem somos">
      <p>
        O AdoptPlace aproxima animais resgatados de famílias que querem adotar, a partir da região de
        Volta Redonda, no Rio de Janeiro.
      </p>
      <h2 className="pt-2 font-serif text-xl font-semibold text-foreground">Para quem é</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>Quem quer adotar conhece os animais, responde à triagem e acompanha o pedido.</li>
        <li>ONGs e protetores cuidam dos cadastros, da saúde dos animais e dos pedidos.</li>
        <li>Acolhedores independentes anunciam os animais que têm em casa.</li>
      </ul>
      <h2 className="pt-2 font-serif text-xl font-semibold text-foreground">
        Quem decide a adoção
      </h2>
      <p>
        A escolha da família é sempre de quem cuida do animal. O AdoptPlace organiza as informações e
        a conversa entre as duas partes.
      </p>
      <h2 className="pt-2 font-serif text-xl font-semibold text-foreground">Como começou</h2>
      <p>
        O projeto nasceu em 2026 como trabalho de conclusão de curso no IFRJ, campus Pinheiral.
      </p>
      <Button asChild className="mt-2 min-h-11">
        <Link to="/vitrine">Ver animais para adoção</Link>
      </Button>
    </PaginaTexto>
  );
}
