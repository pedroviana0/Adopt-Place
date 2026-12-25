import { NextResponse } from "next/server";

import { lerCorpo, senhaFraca, tokenInvalido } from "@/lib/api/conta-http";
import { redefinirSenha } from "@/lib/conta/conta";
import { redefinirSenhaSchema } from "@/lib/schemas/conta";

export async function POST(request: Request) {
  const corpo = await lerCorpo(request, redefinirSenhaSchema);
  if ("response" in corpo) return corpo.response;

  const resultado = await redefinirSenha(corpo.data.token, corpo.data.password);
  if (resultado === "token-invalido") return tokenInvalido();
  if (resultado === "senha-fraca") return senhaFraca("password");
  return NextResponse.json({ success: true });
}
