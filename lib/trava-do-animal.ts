import type { Prisma, StatusAnimal } from "@prisma/client";

/**
 * Segura a linha do animal ate o fim da transacao, sem mudar nada, e so se ele
 * ainda estiver no status dado. Quem muda pedido e animal juntos comeca sempre
 * pelo animal: de dois pedidos ao mesmo tempo, o segundo espera e ve o resultado
 * do primeiro.
 */
export async function travarAnimal(
  tx: Prisma.TransactionClient,
  id: string,
  status: StatusAnimal,
): Promise<boolean> {
  const { count } = await tx.animal.updateMany({ where: { id, status }, data: { status } });
  return count === 1;
}
