import { NextResponse } from "next/server";

import { apiError } from "@/lib/api/adopter-context";
import { exigirConta, muitasTentativas } from "@/lib/api/conta-http";
import { enviarConfirmacao } from "@/lib/conta/tokens";

export async function POST() {
  const atual = await exigirConta();
  if ("response" in atual) return atual.response;

  const { id, email, emailConfirmadoEm } = atual.usuario;
  if (emailConfirmadoEm) {
    return apiError(409, "ALREADY_CONFIRMED", "Este e-mail ja foi confirmado.");
  }
  // Aqui a pessoa espera o envio: ela esta logada, entao a resposta nao revela se
  // a conta existe, e quem nao vai receber o e-mail precisa saber.
  const resultado = await enviarConfirmacao(id, email);
  if (resultado === "limite") return muitasTentativas();
  if (resultado === "indisponivel") {
    return apiError(503, "EMAIL_UNAVAILABLE", "Nao foi possivel enviar o e-mail agora.");
  }
  return NextResponse.json({ success: true }, { status: 202 });
}
