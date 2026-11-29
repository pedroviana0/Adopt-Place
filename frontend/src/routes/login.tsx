import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, LogIn } from "lucide-react";
import {
  GlassCard,
  GlassCardHeader,
  GlassCardTitle,
  GlassCardDescription,
  GlassCardAction,
  GlassCardContent,
  GlassCardFooter,
} from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { login } from "@/lib/data/sessao";
import { toast } from "sonner";
import { loginSchema, type LoginInput } from "@/lib/schemas/cadastro";

const searchSchema = z.object({ next: z.string().optional() });

// Senha compartilhada pelas contas de demonstração (ver prisma/seed.ts).
const SENHA_DEMO = "AdoptPlace@2026";

// Contas semeadas no banco para a apresentação. Cada perfil abre uma área
// diferente do sistema; o botão "Entrar" preenche e envia o login na hora,
// para não digitar credencial de cabeça no telão.
const CONTAS_DEMO = [
  { email: "admin.teste@example.com", papel: "Administrador", area: "Painel administrativo" },
  { email: "organizacao.teste@example.com", papel: "Organização", area: "Volta Redonda" },
  {
    email: "organizacao.resende@example.com",
    papel: "Organização",
    area: "Abrigo Serra da Bocaina · Resende",
  },
  { email: "acolhedor.teste@example.com", papel: "Acolhedor", area: "Barra Mansa" },
  { email: "acolhedor.angra@example.com", papel: "Acolhedor", area: "Angra dos Reis" },
  { email: "adotante.aprovado@example.com", papel: "Adotante", area: "Triagem concluída" },
  { email: "adotante.pendente@example.com", papel: "Adotante", area: "Triagem pendente" },
] as const;

export const Route = createFileRoute("/login")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Entrar — AdoptPlace" },
      { name: "description", content: "Acesse sua conta AdoptPlace." },
      { property: "og:title", content: "Entrar — AdoptPlace" },
      {
        property: "og:description",
        content: "Acesse sua conta para adotar, gerenciar animais ou revisar solicitações.",
      },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});

// Fundo "vidro" on-brand: base teal escura + brilho teal (topo) e âmbar (base).
const glassBackground =
  "radial-gradient(1200px 600px at 15% 10%, oklch(0.55 0.1 186 / 0.55), transparent 60%)," +
  "radial-gradient(900px 500px at 85% 90%, oklch(0.72 0.15 70 / 0.3), transparent 55%)," +
  "linear-gradient(135deg, oklch(0.3 0.06 192), oklch(0.2 0.04 196))";

const glassField =
  "border-white/25 bg-white/10 text-white placeholder:text-white/60 focus-visible:ring-white/50";

function LoginPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", senha: "" },
  });
  // E-mail da conta demo em processo de login, para travar os botões e mostrar
  // o estado "Entrando…" só naquela linha.
  const [entrandoComo, setEntrandoComo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);

  const fazerLogin = async (email: string, senha: string) => {
    await login(email, senha);
    toast.success("Bem-vindo(a)!");
    navigate({ to: (search.next as string) ?? "/" });
  };

  const onSubmit = async (data: LoginInput) => {
    try {
      await fazerLogin(data.email, data.senha);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro no login");
    }
  };

  const entrarComo = async (email: string) => {
    if (entrandoComo) return;
    setEntrandoComo(email);
    form.setValue("email", email);
    form.setValue("senha", SENHA_DEMO);
    try {
      await fazerLogin(email, SENHA_DEMO);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro no login");
      setEntrandoComo(null);
    }
  };

  const copiar = async (texto: string, chave: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(chave);
      window.setTimeout(() => setCopiado((atual) => (atual === chave ? null : atual)), 1500);
    } catch {
      toast.message(`Copie manualmente: ${texto}`);
    }
  };

  return (
    <div
      className="flex min-h-screen w-full flex-col items-center justify-center gap-6 px-4 py-12"
      style={{ backgroundImage: glassBackground }}
    >
      <img
        src="/logo.png"
        alt="AdoptPlace"
        className="h-14 w-auto rounded-xl bg-white p-2 shadow-lg"
      />
      <GlassCard className="w-full max-w-sm">
        <GlassCardHeader>
          <GlassCardTitle className="text-xl">Entrar na sua conta</GlassCardTitle>
          <GlassCardDescription className="text-white/70">
            Informe seu e-mail e senha para acessar o AdoptPlace.
          </GlassCardDescription>
          <GlassCardAction>
            <Button
              variant="link"
              asChild
              className="text-white underline-offset-4 hover:text-white"
            >
              <Link to="/cadastro">Cadastre-se</Link>
            </Button>
          </GlassCardAction>
        </GlassCardHeader>

        <form onSubmit={form.handleSubmit(onSubmit)}>
          <GlassCardContent>
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="email" className="text-white">
                  E-mail
                </Label>
                <Input
                  id="email"
                  type="email"
                  maxLength={254}
                  placeholder="m@exemplo.com"
                  autoComplete="email"
                  className={glassField}
                  {...form.register("email")}
                />
                {form.formState.errors.email && (
                  <p className="text-xs text-red-200">{form.formState.errors.email.message}</p>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="senha" className="text-white">
                  Senha
                </Label>
                <PasswordInput
                  id="senha"
                  autoComplete="current-password"
                  className={glassField}
                  // Sobre o vidro escuro, o cinza padrão some.
                  maxLength={128}
                  toggleClassName="text-white/70 hover:text-white focus-visible:ring-white"
                  {...form.register("senha")}
                />
                {form.formState.errors.senha && (
                  <p className="text-xs text-red-200">{form.formState.errors.senha.message}</p>
                )}
              </div>
            </div>
          </GlassCardContent>

          <GlassCardFooter className="mt-6 flex-col gap-2">
            <Button
              type="submit"
              className="w-full"
              size="lg"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting ? "Entrando…" : "Entrar"}
            </Button>
          </GlassCardFooter>
        </form>
      </GlassCard>

      <div className="w-full max-w-sm rounded-xl border border-white/20 bg-white/10 p-4 text-white/85 backdrop-blur-md">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-white">Contas de demonstração</p>
          <button
            type="button"
            onClick={() => copiar(SENHA_DEMO, "senha")}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2 py-1 text-xs text-white/90 transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            aria-label="Copiar a senha das contas de demonstração"
          >
            {copiado === "senha" ? (
              <Check className="size-3.5" aria-hidden />
            ) : (
              <Copy className="size-3.5" aria-hidden />
            )}
            Senha: <code className="font-mono">{SENHA_DEMO}</code>
          </button>
        </div>
        <ul className="flex flex-col gap-1.5">
          {CONTAS_DEMO.map((conta) => (
            <li
              key={conta.email}
              className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 p-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-white">
                  {conta.papel}
                  <span className="font-normal text-white/60"> · {conta.area}</span>
                </p>
                <p className="truncate font-mono text-[11px] text-white/70">{conta.email}</p>
              </div>
              <button
                type="button"
                onClick={() => copiar(conta.email, conta.email)}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-white/70 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                aria-label={`Copiar o e-mail ${conta.email}`}
                title="Copiar e-mail"
              >
                {copiado === conta.email ? (
                  <Check className="size-4" aria-hidden />
                ) : (
                  <Copy className="size-4" aria-hidden />
                )}
              </button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 shrink-0 gap-1.5 px-2.5 text-xs"
                disabled={entrandoComo !== null}
                onClick={() => entrarComo(conta.email)}
              >
                <LogIn className="size-3.5" aria-hidden />
                {entrandoComo === conta.email ? "Entrando…" : "Entrar"}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
