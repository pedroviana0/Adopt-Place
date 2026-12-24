import type { ReactNode } from "react";

/** Moldura das páginas institucionais. */
export function PaginaTexto({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="page-canvas min-h-[70vh]">
      <article className="mx-auto w-full max-w-2xl px-4 py-10 leading-relaxed sm:py-14">
        <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <div className="mt-6 space-y-4 text-muted-foreground">{children}</div>
      </article>
    </div>
  );
}
