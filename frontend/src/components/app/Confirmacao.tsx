import type { ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";

/** Declaração que a pessoa marca antes de seguir. O texto inteiro é área de toque. */
export function Confirmacao({
  id,
  marcada,
  onMudar,
  erro,
  disabled,
  children,
}: {
  id: string;
  marcada: boolean;
  onMudar: (marcada: boolean) => void;
  erro?: string | null;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          checked={marcada}
          onCheckedChange={(valor) => onMudar(valor === true)}
          disabled={disabled}
          aria-required="true"
          aria-invalid={Boolean(erro)}
          aria-describedby={erro ? `${id}-erro` : undefined}
          className="mt-3 h-5 w-5"
        />
        <label
          htmlFor={id}
          className="min-h-11 flex-1 cursor-pointer py-2.5 text-left text-sm leading-relaxed"
        >
          {children}
        </label>
      </div>
      {erro && (
        <p
          id={`${id}-erro`}
          role="alert"
          className="ml-8 rounded-md bg-destructive-muted px-2 py-1 text-xs text-destructive-muted-foreground"
        >
          {erro}
        </p>
      )}
    </div>
  );
}
