import { type NextRequest, NextResponse } from "next/server";

import { getServerSession, handlers } from "@/lib/auth";

// O NextAuth responderia /session so com o cookie. Aqui ela passa pelo mesmo
// ponto das outras rotas, que confere a conta no banco.
const comSessaoConferida =
  (responder: (request: NextRequest) => Promise<Response>) =>
  async (request: NextRequest): Promise<Response> => {
    if (!request.nextUrl.pathname.endsWith("/session")) return responder(request);

    const session = await getServerSession();
    return NextResponse.json(session?.user.ativo ? session : null, {
      headers: { "Cache-Control": "private, no-store" },
    });
  };

export const GET = comSessaoConferida(handlers.GET);
export const POST = comSessaoConferida(handlers.POST);
