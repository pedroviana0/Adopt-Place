import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MailCheck, MailX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsyncState } from "@/components/app/AsyncState";
import { MensagemConta } from "@/components/app/conta/MensagemConta";
import { PaginaConta } from "@/components/app/conta/PaginaConta";
import { ReenviarConfirmacao } from "@/components/app/conta/ReenviarConfirmacao";
import { codigoDoErro, confirmarEmail } from "@/lib/data/conta";
import { useSessao } from "@/lib/data/hooks";
import { revalidarSessao } from "@/lib/data/sessao";
import type { SessaoUsuario } from "@/lib/domain/types";
import { useTokenDoLink } from "@/lib/token-do-link";

export const Route = createFileRoute("/confirmar-email")({
  head: () => ({
    meta: [
      { title: "Confirmar e-mail — AdoptPlace" },
      { name: "description", content: "Confirme o e-mail da sua conta." },
    ],
  }),
  component: Page,
});

function Page() {
  const token = useTokenDoLink();
  if (token === undefined) {
    return (
      <PaginaConta icon={MailCheck} title="Confirmar e-mail">
        <AsyncState isLoading loadingLabel="Lendo o link…" className="">
          <span />
        </AsyncState>
      </PaginaConta>
    );
  }
  if (token === null) return <LinkInvalido />;
  // A chave recomeça a tela se outro link for aberto na mesma aba.
  return <Confirmar key={token} token={token} />;
}

export function Confirmar({ token }: { token: string }) {
  const sessao = useSessao();
  const [estado, setEstado] = useState<"pronto" | "enviando" | "feito" | "invalido" | "falhou">(
    "pronto",
  );

  // Só com o toque da pessoa: programas que abrem links de e-mail sozinhos
  // confirmariam um endereço que talvez não seja dela.
  const confirmar = async () => {
    setEstado("enviando");
    try {
      await confirmarEmail(token);
      await revalidarSessao();
      setEstado("feito");
    } catch (erro) {
      setEstado(codigoDoErro(erro) === "TOKEN_INVALID" ? "invalido" : "falhou");
    }
  };

  if (estado === "invalido") return <LinkInvalido focar />;
  if (estado === "feito") return <Confirmado sessao={sessao} />;
  return (
    <PaginaConta
      icon={MailCheck}
      title="Confirmar e-mail"
      description="Falta só um toque para confirmar que este e-mail é seu."
    >
      {estado === "falhou" && (
        <MensagemConta tipo="erro">
          Não foi possível confirmar agora. Verifique a conexão e tente de novo.
        </MensagemConta>
      )}
      <Button
        type="button"
        className="min-h-11 w-full"
        disabled={estado === "enviando"}
        onClick={() => void confirmar()}
      >
        {estado === "enviando" ? "Confirmando…" : "Confirmar meu e-mail"}
      </Button>
    </PaginaConta>
  );
}

export function Confirmado({ sessao }: { sessao: Pick<SessaoUsuario, "aceitePendente"> | null }) {
  const faltaAceite = sessao?.aceitePendente === true;
  return (
    <PaginaConta
      focar
      icon={MailCheck}
      title="E-mail confirmado"
      description={
        faltaAceite
          ? "Para anunciar animal ou pedir adoção, falta aceitar os termos atuais."
          : "Pronto. O e-mail da sua conta está confirmado."
      }
    >
      <Button asChild className="min-h-11 w-full">
        {!sessao ? (
          <Link to="/login">Entrar na conta</Link>
        ) : faltaAceite ? (
          <Link to="/aceite">Ler e aceitar os termos</Link>
        ) : (
          <Link to="/">Continuar</Link>
        )}
      </Button>
    </PaginaConta>
  );
}

export function LinkInvalido({ focar }: { focar?: boolean }) {
  const sessao = useSessao();
  if (sessao?.emailConfirmado) {
    return (
      <PaginaConta
        focar={focar}
        icon={MailCheck}
        title="E-mail já confirmado"
        description="Não falta nada: o e-mail da sua conta está confirmado."
      >
        <Button asChild className="min-h-11 w-full">
          <Link to="/">Continuar</Link>
        </Button>
      </PaginaConta>
    );
  }
  return (
    <PaginaConta
      focar={focar}
      icon={MailX}
      title="Este link não vale mais"
      description="O link de confirmação vale por 24 horas. Se você pediu outro, use o do e-mail mais recente."
    >
      {sessao ? (
        <ReenviarConfirmacao />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Para receber um novo link, entre na sua conta.
          </p>
          <Button asChild className="min-h-11 w-full">
            <Link to="/login" search={{ next: "/confirmar-email" }}>
              Entrar na conta
            </Link>
          </Button>
        </>
      )}
    </PaginaConta>
  );
}
