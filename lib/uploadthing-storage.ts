// Leitura de arquivo guardado no UploadThing, feita pelo servidor.
//
// O endereco vem sempre do banco, nunca do navegador. Mesmo assim o host e
// conferido antes de cada busca, inclusive nos redirecionamentos: um registro
// adulterado nao pode fazer o servidor buscar outro site ou a rede interna.

const MAX_REDIRECTS = 3;
const RESPONSE_TIMEOUT_MS = 15_000;

export class StorageError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "StorageError";
  }
}

// `<app>.ufs.sh` e o endereco atual; `utfs.io` e o dos arquivos antigos.
function isUploadThingHost(hostname: string): boolean {
  return hostname === "utfs.io" || /^[a-z0-9-]+\.ufs\.sh$/.test(hostname);
}

function parseStorageUrl(value: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    throw new StorageError("Endereco de armazenamento invalido");
  }
  if (
    url.protocol !== "https:" ||
    url.port !== "" ||
    url.username !== "" ||
    url.password !== "" ||
    !isUploadThingHost(url.hostname)
  ) {
    throw new StorageError("Endereco fora do armazenamento permitido");
  }
  return url;
}

/**
 * Devolve o corpo em streaming, sem juntar o arquivo na memoria. O prazo vale
 * ate o armazenamento comecar a responder; `signal` cancela a transferencia
 * quando quem pediu fecha a pagina.
 */
export async function openStoredFile(
  storedUrl: string,
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  let url = parseStorageUrl(storedUrl);
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), RESPONSE_TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await fetch(url, {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.any([signal, deadline.signal]),
      });

      if (response.ok && response.body) return response.body;

      await response.body?.cancel();
      const location = response.headers.get("location");
      if (response.status < 300 || response.status >= 400 || !location) {
        throw new StorageError(`Armazenamento respondeu ${response.status}`);
      }
      url = parseStorageUrl(location, url);
    }
    throw new StorageError("Redirecionamentos demais no armazenamento");
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError("Armazenamento fora do ar", { cause: error });
  } finally {
    clearTimeout(timer);
  }
}
