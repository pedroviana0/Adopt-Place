import { apiRequest, type ApiError } from "./api";
import { getSessao, revalidarSessao, setSessao } from "./sessao";

// Conta e aceite legal (spec 013, contrato A2 e A5). O token dos links chega aqui
// por parâmetro e só vai no corpo do pedido: nunca em URL, log ou medição.

export interface VersoesLegais {
  termos: string;
  privacidade: string;
}

export function fetchVersoesLegais(): Promise<VersoesLegais> {
  return apiRequest<VersoesLegais>("/api/legal/versoes", { method: "GET" });
}

/** Só se envia com as três marcações feitas pela pessoa. */
export async function registrarAceite(versoes: VersoesLegais): Promise<void> {
  await apiRequest("/api/legal/aceites", {
    method: "POST",
    json: {
      versaoTermos: versoes.termos,
      versaoPrivacidade: versoes.privacidade,
      aceitaTermos: true,
      cientePrivacidade: true,
      maiorDeIdade: true,
    },
  });
}

export async function confirmarEmail(token: string): Promise<void> {
  await apiRequest("/api/conta/confirmar-email", { method: "POST", json: { token } });
}

export async function reenviarConfirmacao(): Promise<void> {
  await apiRequest("/api/conta/reenviar-confirmacao", { method: "POST" });
}

export async function pedirNovaSenha(email: string): Promise<void> {
  await apiRequest("/api/conta/esqueci-senha", { method: "POST", json: { email } });
}

export async function redefinirSenha(token: string, password: string): Promise<void> {
  await apiRequest("/api/conta/redefinir-senha", { method: "POST", json: { token, password } });
}

export async function trocarSenha(senhaAtual: string, novaSenha: string): Promise<void> {
  await apiRequest("/api/conta/trocar-senha", { method: "POST", json: { senhaAtual, novaSenha } });
}

export const codigoDoErro = (erro: unknown): string | undefined =>
  (erro as ApiError | null)?.code ?? undefined;

export type Trava = "EMAIL_NOT_CONFIRMED" | "TERMS_PENDING";

/** O que falta para publicar animal ou pedir adoção (contrato A6), se for esse o erro. */
export function travaDoErro(erro: unknown): Trava | null {
  const codigo = codigoDoErro(erro);
  return codigo === "EMAIL_NOT_CONFIRMED" || codigo === "TERMS_PENDING" ? codigo : null;
}

/** Fica fixa até um novo pedido: o aceite registra a versão que estava na tela. */
export const versoesLegaisQuery = {
  queryKey: ["legal-versoes"],
  queryFn: fetchVersoesLegais,
  staleTime: Infinity,
} as const;

// "Agora não" na tela de aceite: vale até recarregar a página, sair ou trocar de conta.
let aceiteAdiadoPor: string | null = null;

export function adiarAceite(usuarioId: string): void {
  aceiteAdiadoPor = usuarioId;
}

/** Quem sai e entra de novo começa outro acesso, mesmo que seja a mesma conta. */
export function esquecerAdiamento(): void {
  aceiteAdiadoPor = null;
}

/**
 * O servidor recusou por pendência da conta: a sessão passa a dizer isso já, e o aviso fica
 * até uma leitura mostrar que a pendência acabou. O
 * aceite é adiado antes, senão a tela dele tomaria o lugar da página e do que já foi feito
 * nela; o aviso da própria página leva até lá.
 */
export function receberTrava(trava: Trava): void {
  const sessao = getSessao();
  if (sessao) {
    if (trava === "TERMS_PENDING") adiarAceite(sessao.usuarioId);
    setSessao({
      ...sessao,
      ...(trava === "TERMS_PENDING" ? { aceitePendente: true } : { emailConfirmado: false }),
    });
  }
  void revalidarSessao();
}

/** O aceite é pedido uma vez por acesso; depois disso, só a faixa lembra. */
export function devePedirAceite(sessao: { usuarioId: string; aceitePendente: boolean }): boolean {
  return sessao.aceitePendente && aceiteAdiadoPor !== sessao.usuarioId;
}

export const MUITAS_TENTATIVAS = "Muitas tentativas. Aguarde alguns minutos e tente de novo.";

export const ANCORA_TROCAR_EMAIL = "trocar-email";

/** Onde cada perfil troca o e-mail. O administrador não tem tela de perfil. */
export function perfilDaConta(tipoPerfil: string): "/meu-perfil" | "/dashboard/perfil" | null {
  if (tipoPerfil === "ADOTANTE") return "/meu-perfil";
  if (tipoPerfil === "ORGANIZACAO" || tipoPerfil === "ACOLHEDOR") return "/dashboard/perfil";
  return null;
}
