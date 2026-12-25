import { Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Em outra aba: a pessoa pode estar no meio de um formulário, e o que digitou fica na dela. */
export function BotaoAceite({ rotulo, className }: { rotulo: string; className?: string }) {
  return (
    <Button asChild variant="outline" className={cn("min-h-11 text-foreground", className)}>
      <Link to="/aceite" search={{ outraAba: true }} target="_blank" rel="noopener">
        {rotulo}
        <ExternalLink aria-hidden="true" />
        <span className="sr-only"> (abre em outra aba)</span>
      </Link>
    </Button>
  );
}
