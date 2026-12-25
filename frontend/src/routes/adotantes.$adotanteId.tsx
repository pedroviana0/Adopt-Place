import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { AsyncState } from "@/components/app/AsyncState";
import { DadosDoAdotante } from "@/components/app/DadosDoAdotante";
import { codigoDoErro } from "@/lib/data/conta";
import { useSessao, useSessaoConhecida, useSessaoIndisponivel } from "@/lib/data/hooks";
import { fetchAdopterProfile, type RestrictedAdopterProfile } from "@/lib/data/perfis";
import { ensureSessaoLoaded, SESSAO_INDISPONIVEL_MESSAGE } from "@/lib/data/sessao";
import type { TriagemAdotante } from "@/lib/data/solicitacoes";

export const Route = createFileRoute("/adotantes/$adotanteId")({
  head: () => ({ meta: [{ title: "Perfil do adotante — AdoptPlace" }] }),
  component: Page,
});

function Page() {
  const { adotanteId } = Route.useParams();
  const usuarioId = useSessao()?.usuarioId ?? null;
  const conhecida = useSessaoConhecida();
  const indisponivel = useSessaoIndisponivel();
  // A resposta depende de quem pergunta: cada conta tem a sua, e a página troca junto.
  const query = useQuery({
    queryKey: ["perfil-adotante", adotanteId, usuarioId],
    queryFn: () => fetchAdopterProfile(adotanteId),
    retry: (vezes, erro) => codigoDoErro(erro) !== "NOT_FOUND" && vezes < 2,
    enabled: conhecida,
  });
  const profile = query.data;
  const naoExiste = codigoDoErro(query.error) === "NOT_FOUND";

  return (
    <div className="page-canvas min-h-[60vh]">
      <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
        <AsyncState
          isLoading={!indisponivel && query.isPending}
          isError={indisponivel || (query.isError && !naoExiste)}
          error={indisponivel ? new Error(SESSAO_INDISPONIVEL_MESSAGE) : query.error}
          onRetry={() =>
            void (indisponivel ? ensureSessaoLoaded().catch(() => undefined) : query.refetch())
          }
          loadingLabel="Carregando perfil…"
          isEmpty={!profile}
          emptyState={{
            title: "Perfil não encontrado",
            description: "Ele pode ter sido removido, ou o endereço está incorreto.",
            action: { label: "Ir para o início", to: "/" },
          }}
        >
          {profile && (
            <>
              <header>
                <p className="text-sm font-medium text-primary">Adotante</p>
                <h1 className="break-words font-serif text-3xl font-semibold">{profile.nome}</h1>
                <p className="text-muted-foreground">
                  {profile.municipio}/{profile.uf}
                </p>
              </header>
              {profile.access === "PUBLIC" ? (
                <section className="mt-8 rounded-xl border border-dashed p-5">
                  <h2 className="font-serif text-xl font-semibold">Só o básico é público</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    A triagem aparece para a própria pessoa e para quem recebe um pedido de adoção
                    dela. O endereço, só depois que o pedido é aprovado.
                  </p>
                </section>
              ) : (
                <section className="mt-8">
                  <h2 className="mb-3 font-serif text-xl font-semibold">Dados do adotante</h2>
                  <DadosDoAdotante
                    acesso={profile.acesso}
                    adotante={triagemDoPerfil(profile)}
                    endereco={profile.enderecoAnalise}
                  />
                </section>
              )}
            </>
          )}
        </AsyncState>
      </div>
    </div>
  );
}

function triagemDoPerfil(profile: RestrictedAdopterProfile): TriagemAdotante | null {
  if (!profile.triagem) return null;
  return {
    ...profile.triagem,
    id: profile.id,
    nomeCompleto: profile.nome,
    cidade: profile.municipio,
    estado: profile.uf,
    triagemConcluida: profile.triagemConcluida,
  } as TriagemAdotante;
}
