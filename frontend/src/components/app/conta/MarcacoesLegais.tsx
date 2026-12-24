import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MensagemConta } from "@/components/app/conta/MensagemConta";
import type { AceitesInput } from "@/lib/schemas/cadastro";

type Campo = keyof AceitesInput;

// Em outra aba, para não perder o que já foi preenchido.
function Documento({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className="font-medium text-primary underline underline-offset-4"
    >
      {children}
      <span className="sr-only"> (abre em outra aba)</span>
    </a>
  );
}

const MARCACOES: { campo: Campo; texto: ReactNode }[] = [
  {
    campo: "aceitaTermos",
    texto: (
      <>
        Li e aceito os <Documento href="/termos">termos de uso</Documento>.
      </>
    ),
  },
  {
    campo: "cientePrivacidade",
    texto: (
      <>
        Estou ciente da <Documento href="/privacidade">política de privacidade</Documento>.
      </>
    ),
  },
  { campo: "maiorDeIdade", texto: "Declaro que tenho 18 anos ou mais." },
];

/** Três marcações separadas, nenhuma marcada de antemão (spec 013, RF-05). */
export function MarcacoesLegais({
  valores,
  erros,
  onMudar,
  falhouCarregar = false,
  onTentarDeNovo,
}: {
  valores: Partial<Record<Campo, boolean>>;
  erros: Partial<Record<Campo, { message?: string }>>;
  onMudar: (campo: Campo, valor: boolean) => void;
  /** Sem a versão dos textos não há o que registrar. */
  falhouCarregar?: boolean;
  onTentarDeNovo?: () => void;
}) {
  return (
    <div className="space-y-2">
      {MARCACOES.map(({ campo, texto }) => {
        const erro = erros[campo]?.message;
        return (
          <div key={campo}>
            <div className="flex items-start gap-3 py-2">
              <Checkbox
                id={campo}
                checked={valores[campo] === true}
                onCheckedChange={(valor) => onMudar(campo, valor === true)}
                aria-required="true"
                aria-invalid={Boolean(erro)}
                aria-describedby={erro ? `${campo}-error` : undefined}
                className="mt-0.5 h-5 w-5"
              />
              <label htmlFor={campo} className="cursor-pointer text-sm leading-relaxed">
                {texto}
              </label>
            </div>
            {erro && (
              <p
                id={`${campo}-error`}
                role="alert"
                className="ml-8 rounded-md bg-destructive-muted px-2 py-1 text-xs text-destructive-muted-foreground"
              >
                {erro}
              </p>
            )}
          </div>
        );
      })}
      {falhouCarregar && (
        <div className="space-y-2">
          <MensagemConta tipo="erro">
            Não foi possível carregar a versão atual dos textos.
          </MensagemConta>
          <Button type="button" variant="outline" className="min-h-11" onClick={onTentarDeNovo}>
            Tentar de novo
          </Button>
        </div>
      )}
    </div>
  );
}
