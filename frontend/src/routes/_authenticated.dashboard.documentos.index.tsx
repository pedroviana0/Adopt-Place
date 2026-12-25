import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2, FileText, ExternalLink, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HEALTH_DOCUMENT_ACCEPT,
  fetchDocumentos,
  excluirDocumento,
  uploadDocumento,
  validateDocumentFile,
  type HealthDocument,
} from "@/lib/data/documentos";
import { fetchAnimaisGerenciados } from "@/lib/data/animais";
import { TipoDocumentoSaude, tipoDocumentoSaudeLabel } from "@/lib/domain/enums";
import { AsyncState } from "@/components/app/AsyncState";
import { ConfirmDestructiveAction } from "@/components/app/ConfirmDestructiveAction";
import { ErroDoCampo } from "@/components/app/ErroDoCampo";
import { useErroDeCampo } from "@/lib/use-erro-de-campo";
import { formatarData } from "@/lib/date";

export const Route = createFileRoute("/_authenticated/dashboard/documentos/")({
  head: () => ({
    meta: [
      { title: "Documentos de saúde — AdoptPlace" },
      { name: "description", content: "Documentos internos de saúde dos seus animais." },
    ],
  }),
  component: Page,
});

const TIPOS = Object.values(TipoDocumentoSaude);

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Page() {
  const queryClient = useQueryClient();
  const [filtroTipo, setFiltroTipo] = useState<string>("TODOS");

  const animaisQuery = useQuery({
    queryKey: ["animais-picker"],
    queryFn: () => fetchAnimaisGerenciados(),
  });
  const documentosQuery = useQuery({
    queryKey: ["documentos", filtroTipo],
    queryFn: () =>
      fetchDocumentos(filtroTipo === "TODOS" ? {} : { tipo: filtroTipo as HealthDocument["tipo"] }),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["documentos"] });

  return (
    <div className="min-w-0">
      <h1 className="font-serif text-3xl font-semibold">Documentos de saúde</h1>
      <p className="text-sm text-muted-foreground">
        Documentos internos dos seus animais. Não aparecem em perfis públicos.
      </p>

      <div className="mt-6">
        <UploadForm animals={animaisQuery.data ?? []} onUploaded={invalidate} />
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold">Documentos</h2>
        <div className="w-52">
          <Select value={filtroTipo} onValueChange={setFiltroTipo}>
            <SelectTrigger aria-label="Filtrar documentos por tipo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="TODOS">Todos os tipos</SelectItem>
              {TIPOS.map((t) => (
                <SelectItem key={t} value={t}>
                  {tipoDocumentoSaudeLabel[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <AsyncState
        isLoading={documentosQuery.isLoading}
        isError={documentosQuery.isError}
        error={documentosQuery.error}
        onRetry={() => documentosQuery.refetch()}
        isEmpty={
          !documentosQuery.isLoading &&
          !documentosQuery.isError &&
          (documentosQuery.data?.length ?? 0) === 0
        }
        emptyState={{
          title: "Nenhum documento",
          description:
            filtroTipo === "TODOS"
              ? "Envie o primeiro documento de saúde usando o formulário acima."
              : "Não há documentos deste tipo. Selecione outro filtro.",
        }}
        className="mt-4"
      >
        <ul className="mt-4 divide-y rounded-xl border bg-card">
          {(documentosQuery.data ?? []).map((doc) => (
            <DocumentRow key={doc.id} doc={doc} onDeleted={invalidate} />
          ))}
        </ul>
      </AsyncState>
    </div>
  );
}

function DocumentRow({ doc, onDeleted }: { doc: HealthDocument; onDeleted: () => void }) {
  const onDelete = async () => {
    try {
      await excluirDocumento(doc.id);
      onDeleted();
      toast.success("Documento excluído");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Erro";
      toast.error(message);
      throw new Error(message);
    }
  };
  return (
    <li className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <FileText className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="truncate font-medium">{doc.nomeArquivo}</p>
          <p className="text-xs text-muted-foreground">
            {tipoDocumentoSaudeLabel[doc.tipo]} ·{" "}
            <Link
              to="/dashboard/animais/$animalId"
              params={{ animalId: doc.animalId }}
              className="hover:underline"
            >
              {doc.animal.nome}
            </Link>{" "}
            · {fmtSize(doc.tamanhoBytes)} · {formatarData(doc.criadoEm)}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1">
        <Button asChild size="sm" variant="outline">
          <a href={doc.openHref} target="_blank" rel="noreferrer">
            <ExternalLink className="mr-1 h-4 w-4" />
            Abrir
          </a>
        </Button>
        <ConfirmDestructiveAction
          title="Excluir este documento?"
          item={doc.nomeArquivo}
          consequence="O arquivo será excluído, mas o registro de saúde associado será preservado."
          confirmLabel="Excluir documento"
          onConfirm={onDelete}
          trigger={
            <Button
              size="icon"
              variant="ghost"
              aria-label="Excluir documento"
              className="text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          }
        />
      </div>
    </li>
  );
}

function UploadForm({
  animals,
  onUploaded,
}: {
  animals: { id: string; nome: string }[];
  onUploaded: () => void;
}) {
  const [animalId, setAnimalId] = useState("");
  const [tipo, setTipo] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { formulario, acusar, limpar, marcar, erroDe } = useErroDeCampo();

  const clearFile = () => {
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!animalId) return acusar("document-animal", "Selecione o animal.");
    if (!tipo) return acusar("document-type", "Selecione o tipo de documento.");
    if (!file) return acusar("doc-file", "Selecione o arquivo.");
    try {
      validateDocumentFile(file);
    } catch (err) {
      return acusar("doc-file", err instanceof Error ? err.message : "Arquivo inválido");
    }
    setBusy(true);
    try {
      await uploadDocumento({ animalId, tipoDocumento: tipo as HealthDocument["tipo"], file });
      onUploaded();
      toast.success("Documento enviado");
      setAnimalId("");
      setTipo("");
      clearFile();
      (e.target as HTMLFormElement).reset();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={formulario} method="post" onSubmit={submit} className="rounded-xl border bg-muted/30 p-4">
      <p className="mb-3 text-sm font-medium">Enviar documento (imagem ou PDF, até 10 MB)</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="document-animal" className="mb-1 block text-xs">
            Animal
          </Label>
          <Select value={animalId} onValueChange={(v) => {
              setAnimalId(v);
              // O "" vem do próprio Select ao limpar o formulário, não de uma escolha.
              if (v) limpar();
            }}
          >
            <SelectTrigger id="document-animal" {...marcar("document-animal")}>
              <SelectValue placeholder="Selecione" />
            </SelectTrigger>
            <SelectContent>
              {animals.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ErroDoCampo campo="document-animal" texto={erroDe("document-animal")} />
        </div>
        <div>
          <Label htmlFor="document-type" className="mb-1 block text-xs">
            Tipo
          </Label>
          <Select value={tipo} onValueChange={(v) => {
              setTipo(v);
              if (v) limpar();
            }}
          >
            <SelectTrigger id="document-type" {...marcar("document-type")}>
              <SelectValue placeholder="Selecione" />
            </SelectTrigger>
            <SelectContent>
              {TIPOS.map((t) => (
                <SelectItem key={t} value={t}>
                  {tipoDocumentoSaudeLabel[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ErroDoCampo campo="document-type" texto={erroDe("document-type")} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="doc-file" className="mb-1 block text-xs">
            Arquivo
          </Label>
          <input
            ref={fileInputRef}
            id="doc-file"
            type="file"
            accept={HEALTH_DOCUMENT_ACCEPT}
            className="peer sr-only"
            {...marcar("doc-file", "doc-file-help doc-file-status")}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              limpar();
            }}
          />
          {/* O campo de arquivo é invisível: o foco e o erro dele aparecem nesta caixa. */}
          <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-input bg-background p-3 peer-focus:ring-2 peer-focus:ring-ring peer-aria-[invalid=true]:border-destructive sm:flex-row sm:items-center">
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
              {file ? "Trocar arquivo" : "Selecionar arquivo"}
            </Button>
            <div id="doc-file-status" className="min-w-0 flex-1" aria-live="polite">
              {file ? (
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-sm" title={file.name}>
                    {file.name}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{fmtSize(file.size)}</span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 shrink-0"
                    disabled={busy}
                    onClick={clearFile}
                    aria-label={`Remover arquivo ${file.name}`}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">Nenhum arquivo selecionado</span>
              )}
            </div>
          </div>
          <ErroDoCampo campo="doc-file" texto={erroDe("doc-file")} />
          <p id="doc-file-help" className="mt-1.5 text-xs text-muted-foreground">
            Selecione uma imagem ou um arquivo PDF de até 10 MB.
          </p>
        </div>
      </div>
      <div className="mt-3">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? "Enviando…" : "Enviar documento"}
        </Button>
      </div>
    </form>
  );
}
