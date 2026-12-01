import { NextResponse } from "next/server";

import { requireActiveAdopter } from "@/lib/api/adopter-context";
import { prisma } from "@/lib/prisma";
import {
  getAdopterFavorites,
  toFavoriteDTO,
} from "@/lib/queries/favorites";

export async function GET() {
  const current = await requireActiveAdopter();
  if ("response" in current) {
    return current.response;
  }

  const favorites = await getAdopterFavorites(current.adotanteId);

  return NextResponse.json({ favorites: favorites.map(toFavoriteDTO) });
}

// Limpar favoritos: remove todos os favoritos do adotante da sessao (nunca de
// outro, o id vem do servidor) e devolve quantos sairam.
export async function DELETE() {
  const current = await requireActiveAdopter();
  if ("response" in current) {
    return current.response;
  }

  const { count } = await prisma.favorito.deleteMany({
    where: { adotanteId: current.adotanteId },
  });

  return NextResponse.json({ removed: count });
}
