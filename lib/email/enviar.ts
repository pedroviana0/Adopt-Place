import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { descreverErro } from "@/lib/log-seguro";

export type ConteudoDeEmail = { assunto: string; texto: string; html: string };
export type Email = ConteudoDeEmail & { para: string };

// Curto: no reenvio de confirmacao, a pessoa espera por esta resposta.
const PRAZO_MS = 5_000;

/** Fora de producao o e-mail vira um arquivo em `.caixa-local/`, fora do git. */
async function guardarNaCaixaLocal({ para, assunto, texto }: Email): Promise<void> {
  const pasta = path.join(process.cwd(), ".caixa-local");
  await mkdir(pasta, { recursive: true });
  const nome = `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}.txt`;
  await writeFile(path.join(pasta, nome), `Para: ${para}\nAssunto: ${assunto}\n\n${texto}\n`);
}

async function entregarAoResend({ para, assunto, texto, html }: Email): Promise<void> {
  const chave = process.env.RESEND_API_KEY;
  const remetente = process.env.EMAIL_REMETENTE;
  if (!chave || !remetente) {
    throw Object.assign(new Error("Envio nao configurado"), { code: "SEM_CONFIGURACAO" });
  }

  const resposta = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: remetente, to: [para], subject: assunto, text: texto, html }),
    signal: AbortSignal.timeout(PRAZO_MS),
  });
  // So o status: o corpo da recusa pode repetir o endereco.
  if (!resposta.ok) {
    throw Object.assign(new Error("Envio recusado"), { code: `HTTP_${resposta.status}` });
  }
}

/** Nunca lanca: falha de envio e registrada, sem endereco nem token, e vira `false`. */
export async function enviarEmail(email: Email): Promise<boolean> {
  try {
    if (process.env.NODE_ENV === "production") await entregarAoResend(email);
    else await guardarNaCaixaLocal(email);
    return true;
  } catch (erro) {
    console.error("Falha ao enviar e-mail", descreverErro(erro));
    return false;
  }
}
