import { NextResponse } from "next/server";

import { enviarRedefinicao } from "@/lib/conta/tokens";
import { depoisDaResposta } from "@/lib/depois-da-resposta";
import { cabeNoIp, ipDoVisitante } from "@/lib/login-rate-limit";
import { esqueciSenhaSchema } from "@/lib/schemas/conta";

// A resposta e sempre a mesma e sai antes de qualquer consulta: nem o corpo nem
// o tempo dizem se o e-mail tem conta.
export async function POST(request: Request) {
  const parsed = esqueciSenhaSchema.safeParse(await request.json().catch(() => null));
  const ip = ipDoVisitante(request.headers);
  if (parsed.success) {
    depoisDaResposta(async () => {
      if (await cabeNoIp("esqueci-senha", ip)) await enviarRedefinicao(parsed.data.email);
    });
  }

  return NextResponse.json({ success: true }, { status: 202 });
}
