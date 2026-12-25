import { after } from "next/server";

import { descreverErro } from "@/lib/log-seguro";

/**
 * Agenda trabalho para depois que a resposta saiu. A pessoa nao espera pelo
 * envio de e-mail, e o tempo da resposta nao conta se havia algo a fazer.
 */
export function depoisDaResposta(tarefa: () => Promise<unknown>): void {
  after(async () => {
    try {
      await tarefa();
    } catch (erro) {
      console.error("Falha em tarefa depois da resposta", descreverErro(erro));
    }
  });
}
