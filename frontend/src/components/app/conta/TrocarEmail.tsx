import { useEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { CadastroField } from "@/components/app/CadastroVisual";
import { MensagemConta } from "@/components/app/conta/MensagemConta";
import { ANCORA_TROCAR_EMAIL, codigoDoErro, MUITAS_TENTATIVAS } from "@/lib/data/conta";
import { revalidarSessao } from "@/lib/data/sessao";
import { atualizarPerfil } from "@/lib/data/usuarios";
import { trocarEmailSchema, type TrocarEmailInput } from "@/lib/schemas/cadastro";

type ErroDaTroca = { campo: "email" | "senhaAtual" | "root"; message: string };

/** Respostas do PATCH /api/perfil para a troca de e-mail (contrato A5b). */
export function erroDaTrocaDeEmail(erro: unknown): ErroDaTroca {
  switch (codigoDoErro(erro)) {
    case "WRONG_PASSWORD":
      return { campo: "senhaAtual", message: "A senha atual não confere." };
    case "EMAIL_ALREADY_EXISTS":
      return { campo: "email", message: "Este e-mail já é usado em outra conta." };
    case "TOO_MANY_REQUESTS":
      return { campo: "root", message: MUITAS_TENTATIVAS };
    default:
      return { campo: "root", message: "Não foi possível trocar o e-mail agora. Tente de novo." };
  }
}

/** Troca do e-mail da conta, à parte dos outros dados porque pede a senha atual. */
export function TrocarEmail({ emailAtual }: { emailAtual: string }) {
  const queryClient = useQueryClient();
  const secao = useRef<HTMLElement>(null);
  const hash = useRouterState({ select: (s) => s.location.hash });
  const [trocadoPara, setTrocadoPara] = useState<string | null>(null);
  const f = useForm<TrocarEmailInput>({
    resolver: zodResolver(trocarEmailSchema),
    defaultValues: { email: "", senhaAtual: "" },
  });
  const erros = f.formState.errors;

  // O perfil carrega depois da navegação, então o link da faixa não acharia a seção sozinho.
  useEffect(() => {
    if (hash === ANCORA_TROCAR_EMAIL) secao.current?.scrollIntoView({ block: "center" });
  }, [hash]);

  const onSubmit = f.handleSubmit(async ({ email, senhaAtual }) => {
    setTrocadoPara(null);
    if (email === emailAtual.toLowerCase()) {
      f.setError("email", { message: "Este já é o e-mail da conta." }, { shouldFocus: true });
      return;
    }
    try {
      await atualizarPerfil({ email, senhaAtual });
    } catch (erro) {
      const { campo, message } = erroDaTrocaDeEmail(erro);
      f.setError(campo, { type: "server", message }, { shouldFocus: campo !== "root" });
      return;
    }
    setTrocadoPara(email);
    f.reset();
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["perfil"] }),
      revalidarSessao(),
    ]);
  });

  return (
    <section
      ref={secao}
      id={ANCORA_TROCAR_EMAIL}
      aria-labelledby="trocar-email-titulo"
      className="mt-6 rounded-xl border bg-card p-4 sm:p-6"
    >
      <h2 id="trocar-email-titulo" className="font-serif text-xl font-semibold">
        Trocar e-mail
      </h2>
      <p className="mt-1 break-words text-sm text-muted-foreground">
        E-mail da conta: <strong className="text-foreground">{emailAtual}</strong>
      </p>
      <p className="mt-3 max-w-md rounded-md bg-warning-muted px-3 py-2 text-sm leading-relaxed text-warning-muted-foreground">
        Você vai precisar confirmar o novo endereço. Até lá, não dá para anunciar animal nem pedir
        adoção.
      </p>
      <form method="post" noValidate onSubmit={onSubmit} className="mt-4 max-w-md space-y-4">
        <CadastroField label="Novo e-mail" htmlFor="novoEmail" error={erros.email?.message}>
          <Input
            id="novoEmail"
            type="email"
            maxLength={254}
            autoComplete="email"
            aria-invalid={Boolean(erros.email)}
            {...f.register("email")}
          />
        </CadastroField>
        <CadastroField
          label="Senha atual"
          htmlFor="senhaDoEmail"
          error={erros.senhaAtual?.message}
          hint="Para garantir que é você."
        >
          <PasswordInput
            id="senhaDoEmail"
            maxLength={128}
            autoComplete="current-password"
            aria-invalid={Boolean(erros.senhaAtual)}
            {...f.register("senhaAtual")}
          />
        </CadastroField>
        {erros.root?.message && <MensagemConta tipo="erro">{erros.root.message}</MensagemConta>}
        {trocadoPara && (
          <MensagemConta tipo="sucesso">
            E-mail trocado. Falta confirmar o novo endereço, {trocadoPara}. O link deve chegar em
            alguns minutos; se não chegar, olhe o spam ou peça outro.
          </MensagemConta>
        )}
        <Button
          type="submit"
          className="min-h-11 w-full sm:w-auto"
          disabled={f.formState.isSubmitting}
        >
          {f.formState.isSubmitting ? "Trocando…" : "Trocar e-mail"}
        </Button>
      </form>
    </section>
  );
}
