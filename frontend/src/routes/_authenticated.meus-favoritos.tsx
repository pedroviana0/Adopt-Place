import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { fetchFavoritos, limparFavoritos, setFavorito } from "@/lib/data/favoritos";
import { PublicAnimalCard } from "@/components/app/PublicAnimalCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AsyncState } from "@/components/app/AsyncState";
import { AnimalShowcaseSkeleton } from "@/components/app/AnimalShowcaseSkeleton";
import { ConfirmDestructiveAction } from "@/components/app/ConfirmDestructiveAction";
import { useId, useMemo, useState } from "react";
import { HeartOff, LoaderCircle, Search, Trash2, X } from "lucide-react";
import { removerPulado } from "@/lib/data/feels";
import { porteLabel, sexoLabel } from "@/lib/domain/enums";
import {
  filtrarFavoritos,
  filtroAtivo,
  filtroVazio,
  opcoesDosFavoritos,
  type FiltroFavoritos,
} from "@/lib/favoritos-filtro";

export const Route = createFileRoute("/_authenticated/meus-favoritos")({
  head: () => ({
    meta: [
      { title: "Meus favoritos — AdoptPlace" },
      { name: "description", content: "Animais que você favoritou." },
    ],
  }),
  component: Page,
});

const TODOS = "__all";

function Page() {
  const id = useId();
  const queryClient = useQueryClient();
  const [pendingAnimalId, setPendingAnimalId] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<FiltroFavoritos>(filtroVazio);
  const favoritos = useQuery({ queryKey: ["favoritos"], queryFn: fetchFavoritos });

  const atualizarListas = async () => {
    await queryClient.invalidateQueries({ queryKey: ["feels"] });
    await queryClient.invalidateQueries({ queryKey: ["favoritos"] });
  };

  const remover = async (animalId: string) => {
    setPendingAnimalId(animalId);
    try {
      await setFavorito(animalId, false);
      removerPulado(animalId);
      await atualizarListas();
      toast.success("Removido dos favoritos");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao remover");
    } finally {
      setPendingAnimalId(null);
    }
  };

  const items = useMemo(() => favoritos.data ?? [], [favoritos.data]);
  const opcoes = useMemo(() => opcoesDosFavoritos(items), [items]);
  const visiveis = useMemo(() => filtrarFavoritos(items, filtro), [items, filtro]);
  const filtrando = filtroAtivo(filtro);

  // Erro aqui sobe para o ConfirmDestructiveAction, que mostra a mensagem
  // dentro do proprio card de confirmacao.
  const limparTudo = async () => {
    const ids = items.map((f) => f.animalId);
    const removidos = await limparFavoritos();
    ids.forEach(removerPulado);
    setFiltro(filtroVazio());
    await atualizarListas();
    toast.success(removidos === 1 ? "1 favorito removido" : `${removidos} favoritos removidos`);
  };

  const selectDe = (
    campo: "especie" | "porte" | "sexo",
    rotulo: string,
    valores: string[],
    nomeDe: (valor: string) => string,
  ) => (
    <div className="min-w-[9rem] flex-1 sm:flex-none">
      <Label htmlFor={`${id}-${campo}`} className="mb-1 block text-xs">
        {rotulo}
      </Label>
      <Select
        value={filtro[campo] ?? TODOS}
        onValueChange={(v) => setFiltro({ ...filtro, [campo]: v === TODOS ? undefined : v })}
      >
        <SelectTrigger id={`${id}-${campo}`}>
          <SelectValue placeholder="Todos" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>Todos</SelectItem>
          {valores.map((valor) => (
            <SelectItem key={valor} value={valor}>
              {nomeDe(valor)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-semibold">Meus favoritos</h1>
        {items.length > 0 && (
          <ConfirmDestructiveAction
            trigger={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-destructive hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Limpar favoritos
              </Button>
            }
            title="Você deseja realmente limpar seus favoritos?"
            item={
              items.length === 1
                ? "1 animal será removido da sua lista."
                : `Todos os ${items.length} animais serão removidos da sua lista.`
            }
            consequence="Essa ação não pode ser desfeita. Os animais continuam na vitrine e no Feels, e você pode favoritá-los de novo quando quiser."
            confirmLabel="Sim, limpar favoritos"
            onConfirm={limparTudo}
          />
        )}
      </div>
      <AsyncState
        isLoading={favoritos.isLoading}
        isError={favoritos.isError}
        error={favoritos.error}
        isEmpty={items.length === 0}
        loadingLabel="Carregando seus favoritos…"
        loadingFallback={<AnimalShowcaseSkeleton cards={4} showFilters={false} />}
        errorTitle="Não foi possível carregar seus favoritos"
        onRetry={() => favoritos.refetch()}
        emptyState={{
          title: "Você ainda não favoritou nenhum animal",
          description: "Explore a vitrine e salve os animais que deseja conhecer melhor.",
          action: { label: "Ver vitrine", to: "/vitrine" },
        }}
      >
        <section
          aria-label="Buscar e filtrar favoritos"
          className="mt-6 rounded-xl border border-border bg-card p-4"
        >
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[14rem] flex-[2]">
              <Label htmlFor={`${id}-busca`} className="mb-1 block text-xs">
                Buscar
              </Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id={`${id}-busca`}
                  type="search"
                  placeholder="Nome, raça ou cidade"
                  maxLength={80}
                  className="pl-9"
                  value={filtro.busca}
                  onChange={(e) => setFiltro({ ...filtro, busca: e.target.value })}
                />
              </div>
            </div>
            {opcoes.especies.length > 1 &&
              selectDe("especie", "Espécie", opcoes.especies, (v) => v)}
            {opcoes.portes.length > 1 &&
              selectDe(
                "porte",
                "Porte",
                opcoes.portes,
                (v) => porteLabel[v as keyof typeof porteLabel] ?? v,
              )}
            {opcoes.sexos.length > 1 &&
              selectDe(
                "sexo",
                "Sexo",
                opcoes.sexos,
                (v) => sexoLabel[v as keyof typeof sexoLabel] ?? v,
              )}
            {filtrando && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-1"
                onClick={() => setFiltro(filtroVazio())}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Limpar filtros
              </Button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground" aria-live="polite">
            {filtrando
              ? `Mostrando ${visiveis.length} de ${items.length} favoritos`
              : items.length === 1
                ? "1 favorito"
                : `${items.length} favoritos`}
          </p>
        </section>

        {visiveis.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
            <p className="font-medium">Nenhum favorito com esses filtros</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Tente outro termo de busca ou limpe os filtros.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => setFiltro(filtroVazio())}
            >
              Limpar filtros
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visiveis.map((f) => (
              <div key={f.animalId} className="relative h-full rounded-xl">
                <PublicAnimalCard animal={f.animal} />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="absolute right-3 top-3 z-10 gap-1.5 rounded-full border border-border bg-card/95 px-3 shadow-floating backdrop-blur hover:bg-card"
                  disabled={pendingAnimalId === f.animalId}
                  onClick={() => remover(f.animalId)}
                  aria-label={`Remover ${f.animal.nome} dos favoritos`}
                >
                  {pendingAnimalId === f.animalId ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <HeartOff className="h-4 w-4 text-destructive" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {pendingAnimalId === f.animalId ? "Removendo…" : "Remover"}
                  </span>
                </Button>
              </div>
            ))}
          </div>
        )}
      </AsyncState>
    </div>
  );
}
