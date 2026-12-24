import { NextResponse } from "next/server";

import { apiError } from "@/lib/api/adopter-context";
import { exigirConta, muitasTentativas } from "@/lib/api/conta-http";
import { enviarConfirmacao } from "@/lib/conta/tokens";
import { depoisDaResposta } from "@/lib/depois-da-resposta";
import { podeEnviar } from "@/lib/login-rate-limit";

export async function POST() {
  const atual = await exigirConta();
  if ("response" in atual) return atual.response;

  const { id, email, emailConfirmadoEm } = atual.usuario;
  if (emailConfirmadoEm) {
    return apiError(409, "ALREADY_CONFIRMED", "Este e-mail ja foi confirmado.");
  }
  if (!(await podeEnviar("confirmacao", id))) return muitasTentativas();

  depoisDaResposta(() => enviarConfirmacao(id, email));
  return NextResponse.json({ success: true }, { status: 202 });
}
