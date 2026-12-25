import { NextResponse } from "next/server";

import { lerCorpo, tokenInvalido } from "@/lib/api/conta-http";
import { confirmarEmail } from "@/lib/conta/conta";
import { confirmarEmailSchema } from "@/lib/schemas/conta";

export async function POST(request: Request) {
  const corpo = await lerCorpo(request, confirmarEmailSchema);
  if ("response" in corpo) return tokenInvalido();

  return (await confirmarEmail(corpo.data.token))
    ? NextResponse.json({ success: true })
    : tokenInvalido();
}
