import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

// Formato do arquivo: marca (6) + iv (12) + etiqueta de autenticacao (16) + dados.
// AES-256-GCM: chave errada ou arquivo alterado falha ao abrir, em vez de
// devolver lixo. A marca entra na autenticacao, entao tambem nao pode mudar.
const MARCA = Buffer.from("APBK1\n", "ascii");
const TAMANHO_IV = 12;
const TAMANHO_ETIQUETA = 16;

export function lerChave(valor: string | undefined): Buffer {
  const texto = valor?.trim() ?? "";
  const chave = Buffer.from(texto, "base64");

  if (chave.length !== 32 || chave.toString("base64") !== texto) {
    throw new Error(
      "BACKUP_ENCRYPTION_KEY ausente ou invalida: use 32 bytes em base64 (openssl rand -base64 32).",
    );
  }

  return chave;
}

export function cifrar(conteudo: Buffer, chave: Buffer): Buffer {
  const iv = randomBytes(TAMANHO_IV);
  const cifra = createCipheriv("aes-256-gcm", chave, iv);
  cifra.setAAD(MARCA);
  const dados = Buffer.concat([cifra.update(gzipSync(conteudo)), cifra.final()]);
  return Buffer.concat([MARCA, iv, cifra.getAuthTag(), dados]);
}

export function decifrar(arquivo: Buffer, chave: Buffer): Buffer {
  const inicioDados = MARCA.length + TAMANHO_IV + TAMANHO_ETIQUETA;

  if (
    arquivo.length <= inicioDados ||
    !arquivo.subarray(0, MARCA.length).equals(MARCA)
  ) {
    throw new Error("O arquivo nao e uma copia de seguranca do AdoptPlace.");
  }

  const iv = arquivo.subarray(MARCA.length, MARCA.length + TAMANHO_IV);
  const etiqueta = arquivo.subarray(MARCA.length + TAMANHO_IV, inicioDados);
  const decifra = createDecipheriv("aes-256-gcm", chave, iv, {
    authTagLength: TAMANHO_ETIQUETA,
  });
  decifra.setAAD(MARCA);
  decifra.setAuthTag(etiqueta);

  let compactado: Buffer;
  try {
    compactado = Buffer.concat([
      decifra.update(arquivo.subarray(inicioDados)),
      decifra.final(),
    ]);
  } catch {
    throw new Error("Nao foi possivel abrir a copia: chave errada ou arquivo alterado.");
  }

  return gunzipSync(compactado);
}
