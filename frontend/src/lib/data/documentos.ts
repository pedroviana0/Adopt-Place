import { genUploader } from "uploadthing/client";
import type { FileRoute } from "uploadthing/types";

import type { TipoDocumentoSaude } from "../domain/enums";
import { apiRequest } from "./api";
import { uploadThingFetch } from "./animal-photo-upload";

// ============================================================================
// Issue #57 (T100): health documents over /api/saude/documentos and the
// uploadthing `healthDocument` route. Ownership and privacy are enforced by the
// backend; documents are internal and never exposed publicly.
// ============================================================================

export const MAX_HEALTH_DOCUMENT_BYTES = 10 * 1024 * 1024;

export interface HealthDocument {
  id: string;
  animalId: string;
  animal: { id: string; nome: string; href: string };
  registroSaudeId: string | null;
  registroSaude: {
    id: string;
    tipo: string;
    titulo: string | null;
    dataRegistro: string;
  } | null;
  tipo: TipoDocumentoSaude;
  nomeArquivo: string;
  mimeType: string;
  tamanhoBytes: number;
  criadoEm: string;
  openHref: string;
}

export interface DocumentFilters {
  animalId?: string;
  tipo?: TipoDocumentoSaude;
}

export async function fetchDocumentos(filters: DocumentFilters = {}): Promise<HealthDocument[]> {
  const qs = new URLSearchParams();
  if (filters.animalId) qs.set("animalId", filters.animalId);
  if (filters.tipo) qs.set("tipo", filters.tipo);
  const query = qs.toString();
  const data = await apiRequest<{ documents: HealthDocument[] }>(
    `/api/saude/documentos${query ? `?${query}` : ""}`,
    { method: "GET" },
  );
  return data.documents;
}

export async function excluirDocumento(id: string): Promise<void> {
  await apiRequest(`/api/saude/documentos/${id}`, { method: "DELETE" });
}

// Mesma lista de `healthDocumentMimeSchema` em lib/schemas/documento-saude.ts.
export const HEALTH_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/heic",
  "image/heif",
];

// As extensões vão junto porque alguns navegadores não reconhecem esses dois tipos.
export const HEALTH_DOCUMENT_ACCEPT = [...HEALTH_DOCUMENT_MIME_TYPES, ".heic", ".heif"].join(",");

const MIME_BY_EXTENSION = new Map([
  ["pdf", "application/pdf"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["png", "image/png"],
  ["webp", "image/webp"],
  ["gif", "image/gif"],
  ["avif", "image/avif"],
  ["heic", "image/heic"],
  ["heif", "image/heif"],
]);

const mimeByName = (name: string) =>
  MIME_BY_EXTENSION.get(name.toLowerCase().split(".").pop() ?? "");

// Alguns navegadores não informam o tipo de HEIC e HEIF. O servidor confere o tipo
// enviado, então ele é completado pela extensão. Tipo informado nunca é trocado.
export function withDocumentType(file: File): File {
  const type = file.type ? undefined : mimeByName(file.name);
  return type ? new File([file], file.name, { type, lastModified: file.lastModified }) : file;
}

export function validateDocumentFile(file: File): void {
  const type = file.type || mimeByName(file.name) || "";
  const isAllowed = HEALTH_DOCUMENT_MIME_TYPES.includes(type);
  const typeByName = mimeByName(file.name);
  const extensionMatches =
    type === "application/pdf"
      ? typeByName === "application/pdf"
      : typeByName?.startsWith("image/") === true;
  if (!isAllowed || !extensionMatches) {
    throw new Error(
      "Formato não aceito. Envie PDF ou imagem JPG, PNG, WEBP, GIF, AVIF, HEIC ou HEIF.",
    );
  }
  if (file.size > MAX_HEALTH_DOCUMENT_BYTES) {
    throw new Error("O arquivo deve ter no máximo 10 MB.");
  }
}

type FrontendDocumentRouter = {
  healthDocument: FileRoute<{
    input: {
      animalId: string;
      registroSaudeId?: string;
      tipoDocumento: TipoDocumentoSaude;
    };
    output: { documentId: string; uploadedBy: string; animalId: string };
    errorShape: { message: string };
  }>;
};

const uploader = genUploader<FrontendDocumentRouter>({
  url: "/api/uploadthing",
  package: "uploadthing/client",
  fetch: uploadThingFetch,
});

type DocumentUploadFiles = (
  endpoint: "healthDocument",
  options: {
    files: File[];
    input: { animalId: string; registroSaudeId?: string; tipoDocumento: TipoDocumentoSaude };
    onUploadProgress: (event: { totalProgress: number }) => void;
  },
) => Promise<{ serverData?: { documentId: string; animalId: string } | null }[]>;

export interface NovoDocumento {
  animalId: string;
  tipoDocumento: TipoDocumentoSaude;
  registroSaudeId?: string;
  file: File;
}

export async function uploadDocumento(
  input: NovoDocumento,
  onProgress?: (progress: number) => void,
  uploadFiles: DocumentUploadFiles = uploader.uploadFiles,
): Promise<{ documentId: string; animalId: string }> {
  validateDocumentFile(input.file);
  try {
    const uploaded = await uploadFiles("healthDocument", {
      files: [withDocumentType(input.file)],
      input: {
        animalId: input.animalId,
        tipoDocumento: input.tipoDocumento,
        ...(input.registroSaudeId ? { registroSaudeId: input.registroSaudeId } : {}),
      },
      onUploadProgress: ({ totalProgress }: { totalProgress: number }) =>
        onProgress?.(totalProgress),
    });
    const server = uploaded[0]?.serverData;
    if (!server?.documentId) {
      throw new Error("A persistência do documento não foi confirmada.");
    }
    return { documentId: server.documentId, animalId: server.animalId };
  } catch (error) {
    if (error instanceof Error && error.message.includes("não foi confirmada")) {
      throw error;
    }
    throw new Error("Não foi possível enviar o documento. Tente novamente.", {
      cause: error,
    });
  }
}
