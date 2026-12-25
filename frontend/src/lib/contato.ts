import { z } from "zod";

/**
 * Canal de contato da equipe, ou `null` enquanto não houver um válido. É o único lugar das
 * telas que lê a variável; o servidor usa a mesma nos e-mails. Com `null`, a tela não mostra
 * link nem diz para entrar em contato.
 */
export function contatoDaEquipe(): string | null {
  const lido = z.string().trim().email().safeParse(import.meta.env.VITE_CONTATO_EMAIL);
  return lido.success ? lido.data : null;
}
