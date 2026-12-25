import { useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { CadastroField } from "@/components/app/CadastroVisual";
import { MensagemConta } from "@/components/app/conta/MensagemConta";
import type { ApiError } from "@/lib/data/api";
import { codigoDoErro, MUITAS_TENTATIVAS, trocarSenha } from "@/lib/data/conta";
import { logout } from "@/lib/data/sessao";
import { trocarSenhaSchema, type TrocarSenhaInput } from "@/lib/schemas/cadastro";

/** Trocar a senha encerra todas as sessões, inclusive esta (spec 013, RF-04). */
export function TrocarSenha() {
  const navigate = useNavigate();
  const f = useForm<TrocarSenhaInput>({
    resolver: zodResolver(trocarSenhaSchema),
    defaultValues: { senhaAtual: "", novaSenha: "", repetirSenha: "" },
  });
  const erros = f.formState.errors;

  const onSubmit = f.handleSubmit(async ({ senhaAtual, novaSenha }) => {
    try {
      await trocarSenha(senhaAtual, novaSenha);
    } catch (erro) {
      if (codigoDoErro(erro) === "WRONG_PASSWORD") {
        f.setError(
          "senhaAtual",
          { type: "server", message: "A senha atual não confere." },
          { shouldFocus: true },
        );
        return;
      }
      // Administrador tem um mínimo maior, que só o servidor conhece.
      const recusa = (erro as ApiError).fieldErrors?.novaSenha?.[0];
      if (recusa) {
        f.setError("novaSenha", { type: "server", message: recusa }, { shouldFocus: true });
        return;
      }
      f.setError("root", {
        message:
          codigoDoErro(erro) === "TOO_MANY_REQUESTS"
            ? MUITAS_TENTATIVAS
            : "Não foi possível trocar a senha agora. Tente de novo.",
      });
      return;
    }
    await logout();
    toast.success("Senha trocada. Entre de novo com a nova senha.");
    navigate({ to: "/login" });
  });

  return (
    <section
      aria-labelledby="trocar-senha-titulo"
      className="mt-6 rounded-xl border bg-card p-4 sm:p-6"
    >
      <h2 id="trocar-senha-titulo" className="font-serif text-xl font-semibold">
        Trocar senha
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Depois da troca, você sai de todos os aparelhos e entra de novo com a nova senha.
      </p>
      <form method="post" noValidate onSubmit={onSubmit} className="mt-4 max-w-md space-y-4">
        <CadastroField label="Senha atual" htmlFor="senhaAtual" error={erros.senhaAtual?.message}>
          <PasswordInput
            id="senhaAtual"
            maxLength={128}
            autoComplete="current-password"
            aria-invalid={Boolean(erros.senhaAtual)}
            {...f.register("senhaAtual")}
          />
        </CadastroField>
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
        <Button
          type="submit"
          className="min-h-11 w-full sm:w-auto"
          disabled={f.formState.isSubmitting}
        >
          {f.formState.isSubmitting ? "Trocando…" : "Trocar senha"}
        </Button>
      </form>
    </section>
  );
}
