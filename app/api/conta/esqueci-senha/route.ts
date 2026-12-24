import { NextResponse } from "next/server";

import { enviarRedefinicao } from "@/lib/conta/tokens";
import { depoisDaResposta } from "@/lib/depois-da-resposta";
import { esqueciSenhaSchema } from "@/lib/schemas/conta";

// A resposta e sempre a mesma e sai antes de qualquer consulta: nem o corpo nem
// o tempo dizem se o e-mail tem conta.
export async function POST(request: Request) {
  const parsed = esqueciSenhaSchema.safeParse(await request.json().catch(() => null));
  if (parsed.success) depoisDaResposta(() => enviarRedefinicao(parsed.data.email));

  return NextResponse.json({ success: true }, { status: 202 });
}
