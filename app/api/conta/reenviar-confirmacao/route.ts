import { NextResponse } from "next/server";

import { apiError } from "@/lib/api/adopter-context";
import { exigirConta, muitasTentativas } from "@/lib/api/conta-http";
import { enviarConfirmacao } from "@/lib/conta/tokens";
import { descreverErro } from "@/lib/log-seguro";
import { devolverEnvio, podeEnviar } from "@/lib/login-rate-limit";

export async function POST() {
  const atual = await exigirConta();
  if ("response" in atual) return atual.response;

  const { id, email, emailConfirmadoEm } = atual.usuario;
  if (emailConfirmadoEm) {
    return apiError(409, "ALREADY_CONFIRMED", "Este e-mail ja foi confirmado.");
  }
  if (!(await podeEnviar("confirmacao", id))) return muitasTentativas();

  // Aqui a pessoa espera o envio: ela esta logada, entao a resposta nao revela se
  // a conta existe, e quem nao vai receber o e-mail precisa saber.
  const enviado = await enviarConfirmacao(id, email).catch((erro: unknown) => {
    console.error("Falha ao reenviar a confirmacao", descreverErro(erro));
    return false;
  });
  if (!enviado) {
    await devolverEnvio("confirmacao", id);
    return apiError(503, "EMAIL_UNAVAILABLE", "Nao foi possivel enviar o e-mail agora.");
  }
  return NextResponse.json({ success: true }, { status: 202 });
}
