import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, KeyRound, Link2Off } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { AsyncState } from "@/components/app/AsyncState";
import { CadastroField } from "@/components/app/CadastroVisual";
import { MensagemConta } from "@/components/app/conta/MensagemConta";
import { PaginaConta } from "@/components/app/conta/PaginaConta";
import type { ApiError } from "@/lib/data/api";
import { codigoDoErro, redefinirSenha } from "@/lib/data/conta";
import { logout } from "@/lib/data/sessao";
import { redefinirSenhaSchema, type RedefinirSenhaInput } from "@/lib/schemas/cadastro";
import { useTokenDoLink } from "@/lib/token-do-link";

export const Route = createFileRoute("/redefinir-senha")({
  head: () => ({
    meta: [
      { title: "Criar nova senha — AdoptPlace" },
      { name: "description", content: "Crie uma nova senha para a sua conta." },
    ],
  }),
  component: Page,
});

function Page() {
  const token = useTokenDoLink();
  if (token === undefined) {
    return (
      <PaginaConta icon={KeyRound} title="Criar nova senha">
        <AsyncState isLoading loadingLabel="Lendo o link…" className="">
          <span />
        </AsyncState>
      </PaginaConta>
    );
  }
  if (token === null) return <LinkInvalido />;
  return <NovaSenha key={token} token={token} />;
}

export function NovaSenha({ token }: { token: string }) {
  const [estado, setEstado] = useState<"formulario" | "feito" | "invalido">("formulario");
  const f = useForm<RedefinirSenhaInput>({
    resolver: zodResolver(redefinirSenhaSchema),
    defaultValues: { novaSenha: "", repetirSenha: "" },
  });
  const erros = f.formState.errors;

  const onSubmit = f.handleSubmit(async ({ novaSenha }) => {
    try {
      await redefinirSenha(token, novaSenha);
    } catch (erro) {
      if (codigoDoErro(erro) === "TOKEN_INVALID") return setEstado("invalido");
      // Administrador tem um mínimo maior, que só o servidor conhece.
      const recusa = (erro as ApiError).fieldErrors?.password?.[0];
      if (recusa) return f.setError("novaSenha", { message: recusa }, { shouldFocus: true });
      return f.setError("root", {
        message: "Não foi possível salvar a nova senha agora. Tente de novo.",
      });
    }
    // A troca encerra as sessões da conta; a deste navegador sai junto.
    await logout();
    setEstado("feito");
  });

  if (estado === "invalido") return <LinkInvalido focar />;
  if (estado === "feito") {
    return (
      <PaginaConta
        focar
        icon={CheckCircle2}
        title="Senha nova criada"
        description="Entre com a nova senha. Por segurança, a conta saiu dos outros aparelhos."
      >
        <Button asChild className="min-h-11 w-full">
          <Link to="/login">Entrar na conta</Link>
        </Button>
      </PaginaConta>
    );
  }
  return (
    <PaginaConta icon={KeyRound} title="Criar nova senha">
      <form method="post" noValidate onSubmit={onSubmit} className="space-y-4">
        <CadastroField
          label="Nova senha"
          htmlFor="novaSenha"
          error={erros.novaSenha?.message}
          hint="Pelo menos 8 caracteres."
        >
          <PasswordInput
            id="novaSenha"
            maxLength={128}
            autoComplete="new-password"
            aria-invalid={Boolean(erros.novaSenha)}
            {...f.register("novaSenha")}
          />
        </CadastroField>
        <CadastroField
          label="Repita a nova senha"
          htmlFor="repetirSenha"
          error={erros.repetirSenha?.message}
        >
          <PasswordInput
            id="repetirSenha"
            maxLength={128}
            autoComplete="new-password"
            aria-invalid={Boolean(erros.repetirSenha)}
            {...f.register("repetirSenha")}
          />
        </CadastroField>
        {erros.root?.message && <MensagemConta tipo="erro">{erros.root.message}</MensagemConta>}
        <Button type="submit" className="min-h-11 w-full" disabled={f.formState.isSubmitting}>
          {f.formState.isSubmitting ? "Salvando…" : "Salvar nova senha"}
        </Button>
      </form>
    </PaginaConta>
  );
}

export function LinkInvalido({ focar }: { focar?: boolean }) {
  return (
    <PaginaConta
      focar={focar}
      icon={Link2Off}
      title="Este link não vale mais"
      description="O link para criar uma nova senha vale por 1 hora e só funciona uma vez."
    >
      <Button asChild className="min-h-11 w-full">
        <Link to="/esqueci-senha">Pedir outro link</Link>
      </Button>
    </PaginaConta>
  );
}
