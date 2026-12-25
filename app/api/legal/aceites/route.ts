import { NextResponse } from "next/server";

import { apiError } from "@/lib/api/adopter-context";
import { exigirConta, lerCorpo } from "@/lib/api/conta-http";
import { aceitesAtuais, exigirVersoesAtuais, LegalDesatualizadoError } from "@/lib/legal";
import { prisma } from "@/lib/prisma";
import { aceiteSchema } from "@/lib/schemas/legal";

export async function POST(request: Request) {
  const atual = await exigirConta();
  if ("response" in atual) return atual.response;

  const corpo = await lerCorpo(request, aceiteSchema);
  if ("response" in corpo) return corpo.response;

  try {
    exigirVersoesAtuais(corpo.data);
  } catch (error) {
    if (error instanceof LegalDesatualizadoError) return apiError(409, error.code, error.message);
    throw error;
  }

  // Aceitar de novo a mesma versao mantem a data do primeiro aceite.
  await prisma.aceiteLegal.createMany({
    data: aceitesAtuais().map((aceite) => ({ ...aceite, usuarioId: atual.usuario.id })),
    skipDuplicates: true,
  });
  return NextResponse.json({ success: true });
}
