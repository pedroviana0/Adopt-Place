import { Link } from "@tanstack/react-router";
import { Home } from "lucide-react";
import { Button } from "@/components/ui/button";

// Animal adotado (spec 012, C2): a página continua no ar, sem pedido de adoção e
// sem favoritar, que o backend só aceita para animal disponível.
export function AnimalAdotado({ nome }: { nome: string }) {
  return (
    <section
      aria-labelledby="animal-adotado"
      className="mt-6 rounded-xl bg-success-muted p-4 text-success-muted-foreground"
    >
      <h2 id="animal-adotado" className="flex items-center gap-2 font-serif text-lg font-semibold">
        <Home className="h-5 w-5 shrink-0" aria-hidden="true" />
        Já foi adotado
      </h2>
      <p className="mt-1 break-words text-sm leading-relaxed">
        {nome} já encontrou uma família. Outros animais ainda esperam por uma.
      </p>
      <Button asChild size="lg" className="mt-4 w-full">
        <Link to="/vitrine">Ver outros animais</Link>
      </Button>
    </section>
  );
}
