import { useEffect, useRef, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Moldura das telas curtas da conta: um cartão, uma tarefa. */
export function PaginaConta({
  icon: Icon,
  title,
  description,
  focar = false,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  /** O resultado tomou o lugar do formulário: o foco vai ao título, para ele ser lido. */
  focar?: boolean;
  children?: ReactNode;
}) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focar) titulo.current?.focus();
  }, [focar]);

  return (
    <div className="page-canvas min-h-[70vh]">
      <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-14">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-surface-subtle text-primary">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1
            ref={titulo}
            tabIndex={focar ? -1 : undefined}
            className="mt-4 font-serif text-2xl font-semibold tracking-tight outline-none sm:text-3xl"
          >
            {title}
          </h1>
          {description && (
            <p className="mt-2 break-words leading-relaxed text-muted-foreground">{description}</p>
          )}
          {children && <div className="mt-6 space-y-4">{children}</div>}
        </section>
      </div>
    </div>
  );
}
