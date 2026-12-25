import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CadastroField } from "@/components/app/CadastroVisual";
import { MensagemConta } from "@/components/app/conta/MensagemConta";
import { PaginaConta } from "@/components/app/conta/PaginaConta";
import { pedirNovaSenha } from "@/lib/data/conta";
import { esqueciSenhaSchema, type EsqueciSenhaInput } from "@/lib/schemas/cadastro";

export const Route = createFileRoute("/esqueci-senha")({
  head: () => ({
    meta: [
      { title: "Esqueci minha senha — AdoptPlace" },
      { name: "description", content: "Peça um link para criar uma nova senha." },
    ],
  }),
  component: Page,
});

function Page() {
  const [etapa, setEtapa] = useState<"inicio" | "enviado" | "outro">("inicio");
  const f = useForm<EsqueciSenhaInput>({
    resolver: zodResolver(esqueciSenhaSchema),
    defaultValues: { email: "" },
  });
  const erros = f.formState.errors;

  const onSubmit = f.handleSubmit(async ({ email }) => {
    try {
      await pedirNovaSenha(email);
      setEtapa("enviado");
    } catch {
      // O servidor responde igual para qualquer e-mail; aqui só chega falha geral.
      f.setError("root", { message: "Não foi possível enviar o pedido agora. Tente de novo." });
    }
  });

  if (etapa === "enviado") return <PedidoEnviado onOutro={() => setEtapa("outro")} />;

  return (
    <PaginaConta
      icon={KeyRound}
      title="Esqueci minha senha"
      focar={etapa === "outro"}
      description="Informe o e-mail da sua conta para receber um link e criar uma nova senha."
    >
      <form method="post" noValidate onSubmit={onSubmit} className="space-y-4">
        <CadastroField label="E-mail" htmlFor="email" error={erros.email?.message}>
          <Input
            id="email"
            type="email"
            maxLength={254}
            autoComplete="email"
            aria-invalid={Boolean(erros.email)}
            {...f.register("email")}
          />
        </CadastroField>
        {erros.root?.message && <MensagemConta tipo="erro">{erros.root.message}</MensagemConta>}
        <Button type="submit" className="min-h-11 w-full" disabled={f.formState.isSubmitting}>
          {f.formState.isSubmitting ? "Enviando…" : "Enviar link"}
        </Button>
      </form>
      <Button asChild variant="link" className="min-h-11 w-full">
        <Link to="/login">Voltar para o login</Link>
      </Button>
    </PaginaConta>
  );
}

/** Mesmo texto para qualquer e-mail: não revela se existe conta (spec 013, RF-03). */
export function PedidoEnviado({ onOutro }: { onOutro: () => void }) {
  return (
    <PaginaConta focar icon={MailCheck} title="Confira seu e-mail">
      <p className="leading-relaxed text-muted-foreground">
        Se houver uma conta com o e-mail informado, o link para criar uma nova senha deve chegar em
        alguns minutos e vale por 1 hora. Use sempre o mais recente: os anteriores deixam de valer. Se
        não aparecer, olhe o spam.
      </p>
      <Button asChild className="min-h-11 w-full">
        <Link to="/login">Voltar para o login</Link>
      </Button>
      <Button type="button" variant="outline" className="min-h-11 w-full" onClick={onOutro}>
        Informar outro e-mail
      </Button>
    </PaginaConta>
  );
}
