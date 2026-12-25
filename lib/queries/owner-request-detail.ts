import { acessoAoAdotante, lerAdotante } from "@/lib/acesso-adotante";
import { prisma } from "@/lib/prisma";

type TipoPerfil = "ORGANIZACAO" | "ACOLHEDOR";

export async function getOwnerRequestDetail(
  solicitacaoId: string,
  responsavelId: string,
  tipoPerfil: TipoPerfil,
) {
  const ownership =
    tipoPerfil === "ORGANIZACAO"
      ? { organizacaoId: responsavelId }
      : { acolhedorId: responsavelId };

  // Ownership is applied before any private screening field is selected.
  const request = await prisma.solicitacaoAdocao.findFirst({
    where: { id: solicitacaoId, animal: ownership },
    select: {
      id: true,
      status: true,
      dataSolicitacao: true,
      dataAtualizacao: true,
      observacoes: true,
      adotanteId: true,
      animal: { select: { id: true, nome: true } },
    },
  });
  if (!request) return null;

  const acesso = await acessoAoAdotante(request.adotanteId, ownership);
  const adotante = acesso && (await lerAdotante(request.adotanteId, acesso));
  if (!adotante) return null;

  return {
    id: request.id,
    status: request.status,
    dataSolicitacao: request.dataSolicitacao.toISOString(),
    dataAtualizacao: request.dataAtualizacao.toISOString(),
    observacoes: request.observacoes,
    animal: request.animal,
    adotante: { ...adotante.identidade, acesso, ...adotante.contato, ...adotante.triagem },
  };
}

export type OwnerRequestDetail = NonNullable<
  Awaited<ReturnType<typeof getOwnerRequestDetail>>
>;
