import { NextResponse } from "next/server";

import { exigirConta, lerCorpo, muitasTentativas, senhaErrada, senhaFraca } from "@/lib/api/conta-http";
import { conferirSenha, senhaFracaParaAdmin, trocarSenha } from "@/lib/conta/conta";
import { ipDoVisitante } from "@/lib/login-rate-limit";
import { trocarSenhaSchema } from "@/lib/schemas/conta";

export async function POST(request: Request) {
  const atual = await exigirConta();
  if ("response" in atual) return atual.response;

  const corpo = await lerCorpo(request, trocarSenhaSchema);
  if ("response" in corpo) return corpo.response;

  const { senhaAtual, novaSenha } = corpo.data;
  if (senhaFracaParaAdmin(atual.usuario.tipoPerfil, novaSenha)) return senhaFraca("novaSenha");
  const senha = await conferirSenha(atual.usuario, senhaAtual, ipDoVisitante(request.headers));
  if (senha === "bloqueada") return muitasTentativas();
  if (senha === "errada" || !(await trocarSenha(atual.usuario, novaSenha))) return senhaErrada();

  return NextResponse.json({ success: true });
}
