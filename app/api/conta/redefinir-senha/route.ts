import { NextResponse } from "next/server";

import { lerCorpo, tokenInvalido } from "@/lib/api/conta-http";
import { redefinirSenha } from "@/lib/conta/conta";
import { redefinirSenhaSchema } from "@/lib/schemas/conta";

export async function POST(request: Request) {
  const corpo = await lerCorpo(request, redefinirSenhaSchema);
  if ("response" in corpo) return corpo.response;

  return (await redefinirSenha(corpo.data.token, corpo.data.password))
    ? NextResponse.json({ success: true })
    : tokenInvalido();
}
