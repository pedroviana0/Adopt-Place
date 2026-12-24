import { UTApi } from "uploadthing/server";

const POR_PAGINA = 500;

export type ArquivoRemoto = {
  key: string;
  name: string;
  customId: string | null;
  size: number;
  uploadedAt: number;
  status: string;
};

type Pagina = { files: readonly ArquivoRemoto[]; hasMore: boolean };
export type ListarPagina = (opcoes: { limit: number; offset: number }) => Promise<Pagina>;

export function paginasDoUploadThing(token: string): ListarPagina {
  const api = new UTApi({ token });
  return (opcoes) => api.listFiles(opcoes);
}

/** Lista nomes, chaves e metadados. O conteudo dos arquivos nao e baixado. */
export async function listarArquivos(
  listarPagina: ListarPagina,
): Promise<ArquivoRemoto[]> {
  // Por chave: um arquivo enviado durante a listagem desloca as paginas e
  // faria o mesmo item aparecer duas vezes.
  const porChave = new Map<string, ArquivoRemoto>();

  for (let offset = 0; ; offset += POR_PAGINA) {
    const pagina = await listarPagina({ limit: POR_PAGINA, offset });
    for (const { key, name, customId, size, uploadedAt, status } of pagina.files) {
      porChave.set(key, { key, name, customId, size, uploadedAt, status });
    }
    if (!pagina.hasMore) return [...porChave.values()];
    if (pagina.files.length === 0) {
      throw new Error("O UploadThing devolveu uma pagina vazia no meio da lista.");
    }
  }
}
