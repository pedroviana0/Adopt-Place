import { z } from "zod";

import type { ConteudoDeEmail } from "./enviar";

/**
 * Endereco publico do site. Vem so de APP_URL: o cabecalho Host e escolhido por
 * quem faz o pedido e nao pode decidir para onde o link aponta.
 */
function baseDoSite(): string {
  const base = process.env.APP_URL;
  if (base) return new URL(base).origin;
  if (process.env.NODE_ENV === "production") {
    throw Object.assign(new Error("APP_URL ausente"), { code: "SEM_APP_URL" });
  }
  return "http://localhost:8080";
}

// O token vai depois do #, que o navegador nao envia ao servidor nem em Referer.
const linkCom = (caminho: string, token: string) => `${baseDoSite()}${caminho}#token=${token}`;

function montar(
  assunto: string,
  abertura: string,
  botao: string,
  link: string,
  fecho: string,
): ConteudoDeEmail {
  return {
    assunto,
    texto: `Olá!\n\n${abertura}\n\n${link}\n\n${fecho}\n\nAdoptPlace`,
    html: `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.5">
<p>Olá!</p>
<p>${abertura}</p>
<p><a href="${link}" style="display:inline-block;background:#0f766e;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none">${botao}</a></p>
<p>Se o botão não abrir, copie este endereço no navegador:<br>${link}</p>
<p>${fecho}</p>
<p>AdoptPlace</p>
</body></html>`,
  };
}

export function emailDeConfirmacao(token: string): ConteudoDeEmail {
  return montar(
    "Confirme seu e-mail no AdoptPlace",
    "Falta um passo para usar sua conta por completo: confirmar que este e-mail é seu.",
    "Confirmar e-mail",
    linkCom("/confirmar-email", token),
    "O link vale por 24 horas. Se você não criou uma conta no AdoptPlace, ignore esta mensagem.",
  );
}

export function emailDeRedefinicao(token: string): ConteudoDeEmail {
  return montar(
    "Redefinir sua senha do AdoptPlace",
    "Recebemos um pedido para criar uma senha nova para a sua conta.",
    "Criar senha nova",
    linkCom("/redefinir-senha", token),
    "O link vale por 1 hora e só funciona uma vez. Se não foi você, ignore esta mensagem: sua senha continua a mesma.",
  );
}

/** Vai para o endereco antigo. Nao diz qual e o novo. */
export function emailDeAvisoDeTroca(): ConteudoDeEmail {
  // O mesmo nome serve ao frontend, que so le variaveis VITE_*. Sem canal
  // definido, o texto nao promete contato.
  const contato = z.string().trim().email().safeParse(process.env.VITE_CONTATO_EMAIL);
  const aviso = [
    "O e-mail da sua conta no AdoptPlace foi trocado. Este endereço não entra mais na conta.",
    `Se foi você, não precisa fazer nada. ${
      contato.success
        ? `Se não foi, escreva o quanto antes para ${contato.data}.`
        : "Se não foi, alguém sabe a sua senha: troque-a em todos os serviços em que você usa a mesma."
    }`,
  ];
  return {
    assunto: "O e-mail da sua conta foi trocado",
    texto: `Olá!\n\n${aviso.join("\n\n")}\n\nAdoptPlace`,
    html: `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.5">
<p>Olá!</p>
${aviso.map((paragrafo) => `<p>${paragrafo}</p>`).join("\n")}
<p>AdoptPlace</p>
</body></html>`,
  };
}
