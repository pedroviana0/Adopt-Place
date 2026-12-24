import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Resultado de uma ação da conta. O par `-muted` mantém o contraste no claro e no escuro. */
export function MensagemConta({ tipo, children }: { tipo: "erro" | "sucesso"; children: ReactNode }) {
  return (
    <p
      role={tipo === "erro" ? "alert" : "status"}
      className={cn(
        "break-words rounded-md px-3 py-2 text-sm leading-relaxed",
        tipo === "erro"
          ? "bg-destructive-muted text-destructive-muted-foreground"
          : "bg-success-muted text-success-muted-foreground",
      )}
    >
      {children}
    </p>
  );
}
