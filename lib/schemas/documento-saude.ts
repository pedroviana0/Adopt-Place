import { TipoDocumentoSaude } from "@prisma/client";
import { z } from "zod";

import { idSchema, requiredTextSchema } from "./common";

export const MAX_HEALTH_DOCUMENT_BYTES = 10 * 1024 * 1024;

// Lista fechada, igual as extensoes aceitas no envio. SVG fica de fora porque
// pode conter script e o arquivo e aberto na origem do site.
const HEALTH_DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/heic",
  "image/heif",
]);

export const healthDocumentMimeSchema = z.string().refine(
  (mimeType) => HEALTH_DOCUMENT_MIME_TYPES.has(mimeType),
  "Envie uma imagem ou arquivo PDF.",
);

export const documentoSaudeMetadataSchema = z.object({
  animalId: idSchema,
  registroSaudeId: idSchema.optional(),
  tipo: z.nativeEnum(TipoDocumentoSaude),
}).strict();

export const documentoSaudeUploadSchema = documentoSaudeMetadataSchema.extend({
  nomeArquivo: requiredTextSchema.max(
    255,
    "O nome do arquivo deve ter no máximo 255 caracteres.",
  ),
  mimeType: healthDocumentMimeSchema,
  tamanhoBytes: z
    .number()
    .int()
    .positive("O arquivo deve ter conteúdo.")
    .max(MAX_HEALTH_DOCUMENT_BYTES, "O arquivo deve ter no máximo 10 MB."),
});

export const documentoSaudeFilterSchema = z
  .object({
    animalId: idSchema.optional(),
    tipo: z.nativeEnum(TipoDocumentoSaude).optional(),
  })
  .strict();

export type DocumentoSaudeMetadataInput = z.infer<
  typeof documentoSaudeMetadataSchema
>;
export type DocumentoSaudeUploadInput = z.infer<
  typeof documentoSaudeUploadSchema
>;
