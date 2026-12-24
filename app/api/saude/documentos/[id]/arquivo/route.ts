import type { NextResponse } from "next/server";

import {
  requireActiveResponsible,
  responsibleApiError,
} from "@/lib/api/responsible-http";
import { getHealthDocumentFile } from "@/lib/queries/documentos-saude";
import { idSchema } from "@/lib/schemas/common";
import { healthDocumentMimeSchema } from "@/lib/schemas/documento-saude";
import { openStoredFile, StorageError } from "@/lib/uploadthing-storage";

type RouteContext = { params: Promise<{ id: string }> };

const PRIVATE_CACHE = "private, no-store";

// Teto da transferencia inteira. O prazo de 15 s do armazenamento so cobre o
// comeco da resposta.
export const maxDuration = 60;

function withoutCache(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", PRIVATE_CACHE);
  return response;
}

const fileError = (status: number, code: string, message: string) =>
  withoutCache(responsibleApiError(status, code, message));

// O nome vem de quem enviou o arquivo. `filename` leva so ASCII sem aspas nem
// barra; `filename*` (RFC 5987) leva o nome completo codificado.
function contentDisposition(type: "inline" | "attachment", fileName: string): string {
  const ascii = fileName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(fileName.toWellFormed()).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

// Contrato 1 da spec 012: entrega o arquivo do documento so ao responsavel pelo
// animal. O endereco do armazenamento nunca sai do servidor.
export async function GET(request: Request, context: RouteContext) {
  const current = await requireActiveResponsible();
  if ("response" in current) return withoutCache(current.response);

  const parsedId = idSchema.safeParse((await context.params).id);
  if (!parsedId.success) {
    return fileError(400, "VALIDATION_ERROR", "Identificador invalido");
  }

  const document = await getHealthDocumentFile(parsedId.data, current.context);
  if (!document) {
    return fileError(404, "NOT_FOUND", "Documento nao encontrado");
  }

  try {
    // O navegador abre isto na origem do site: so tipo da lista abre na tela.
    // Qualquer outro (HTML, SVG, registro antigo) e so baixado, como binario.
    const opensInline = healthDocumentMimeSchema.safeParse(document.mimeType).success;
    const body = await openStoredFile(document.urlArquivo, request.signal);

    // Sem Content-Length: o corpo segue em partes, conforme chega.
    return new Response(body, {
      headers: {
        "Content-Type": opensInline ? document.mimeType : "application/octet-stream",
        "Content-Disposition": contentDisposition(
          opensInline ? "inline" : "attachment",
          document.nomeArquivo,
        ),
        "Cache-Control": PRIVATE_CACHE,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    console.error("Falha ao abrir documento de saude", parsedId.data, error.message);
    return fileError(502, "STORAGE_ERROR", "Nao foi possivel abrir o arquivo agora");
  }
}
