import type { SessaoUsuario } from "../domain/types";

// Real session consumption for the auth flow (Issue #22 / tasks T027-T028).
//
// Session state now comes from the backend contract AUTH-SESSION-01
// (`GET /api/session`) over the same-origin/proxy boundary defined in T019.
// There is NO localStorage persistence for the auth flow anymore: the browser's
// secure, HTTP-only NextAuth cookie is the only source of truth and the session
// value is cached in memory for the current page life only.
//

// Mesmo texto de lib/auth-credentials.ts. A tela mostra o dela: ver ContaDesativada.
export const INACTIVE_MESSAGE =
  "Conta desativada. Entre em contato com o administrador";
export const SESSAO_INDISPONIVEL_MESSAGE =
  "Não foi possível verificar sua conta agora. Tente de novo.";
const INVALID_CREDENTIALS_MESSAGE = "E-mail ou senha inválidos";

type SessionDTO = {
  user: {
    id: string;
    email: string;
    tipoPerfil: SessaoUsuario["tipoPerfil"];
    ativo: boolean;
    adotanteId: string | null;
    organizacaoId: string | null;
    acolhedorId: string | null;
    emailConfirmado?: boolean;
    aceitePendente?: boolean;
  };
  expires: string;
};

const listeners = new Set<() => void>();
let cachedSessao: SessaoUsuario | null = null;
let bootstrapped = false;
// A última leitura falhou sem resposta sobre a sessão: não se sabe se há uma ou não.
let indisponivel = false;
let bootstrapPromise: Promise<SessaoUsuario | null> | null = null;

function emit(): void {
  for (const l of listeners) l();
}

function mapSession(dto: SessionDTO): SessaoUsuario {
  const u = dto.user;
  return {
    usuarioId: u.id,
    tipoPerfil: u.tipoPerfil,
    // SessionDTO intentionally excludes name/photo. Display name falls back to
    // the e-mail until the profile contract (Issue #30) provides a real name;
    // no name/photo endpoint is invented here.
    nome: u.email,
    email: u.email,
    fotoUrl: null,
    adotanteId: u.adotanteId ?? undefined,
    organizacaoId: u.organizacaoId ?? undefined,
    acolhedorId: u.acolhedorId ?? undefined,
    // Spec 013. Sem o campo (API ainda na versão anterior), nenhum aviso aparece:
    // quem decide de fato é o servidor, ao publicar ou pedir adoção.
    emailConfirmado: u.emailConfirmado ?? true,
    aceitePendente: u.aceitePendente ?? false,
  };
}

type Leitura = { sessao: SessaoUsuario | null; desativada: boolean };

// Só 401 e 403 dizem que não há sessão. Falha de rede ou do servidor não diz nada
// sobre ela, então vira erro, e quem chamou oferece nova tentativa.
async function lerSessao(): Promise<Leitura> {
  if (typeof window === "undefined") return { sessao: null, desativada: false };
  try {
    const res = await fetch("/api/session", {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    if (res.status === 200) {
      return { sessao: mapSession((await res.json()) as SessionDTO), desativada: false };
    }
    if (res.status === 401 || res.status === 403) {
      return { sessao: null, desativada: res.status === 403 };
    }
  } catch {
    // Rede ou corpo ilegível: mesmo tratamento do erro do servidor, logo abaixo.
  }
  throw new Error(SESSAO_INDISPONIVEL_MESSAGE);
}

function marcarIndisponivel(): void {
  indisponivel = true;
  emit();
}

async function getCsrfToken(): Promise<string> {
  const res = await fetch("/api/auth/csrf", {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  const data = (await res.json()) as { csrfToken?: string };
  if (!data.csrfToken) throw new Error(INVALID_CREDENTIALS_MESSAGE);
  return data.csrfToken;
}

export function subscribeSessao(l: () => void): () => void {
  listeners.add(l);
  // Lazy bootstrap on first subscription (mirrors the old lazy storage read,
  // now an async fetch of the real session). Depois de uma falha, a nova tentativa
  // é da pessoa: repetir a cada tela aberta martelaria um servidor já em apuros.
  if (!indisponivel) ensureSessaoLoaded().catch(() => undefined);
  return () => listeners.delete(l);
}

export function getSessao(): SessaoUsuario | null {
  return cachedSessao;
}

/** Verdadeiro quando a leitura falhou e não há sessão conhecida para mostrar. */
export function sessaoIndisponivel(): boolean {
  return indisponivel && cachedSessao === null;
}

export function setSessao(s: SessaoUsuario | null): void {
  cachedSessao = s;
  bootstrapped = true;
  indisponivel = false;
  emit();
}

// Ensures the real session has been fetched at least once; returns the current
// value. Used by the protected-route guard and the reactive hook bootstrap.
// Rejeita se não der para saber; a próxima chamada tenta de novo.
export function ensureSessaoLoaded(): Promise<SessaoUsuario | null> {
  if (bootstrapped) return Promise.resolve(cachedSessao);
  if (!bootstrapPromise) {
    bootstrapPromise = lerSessao()
      .then(({ sessao }) => {
        setSessao(sessao);
        return sessao;
      })
      .catch((erro: unknown) => {
        marcarIndisponivel();
        throw erro;
      })
      .finally(() => {
        bootstrapPromise = null;
      });
  }
  return bootstrapPromise;
}

// Forces a fresh read from the backend (e.g. right after login).
export async function refreshSessao(): Promise<SessaoUsuario | null> {
  const { sessao } = await lerSessao();
  setSessao(sessao);
  return sessao;
}

/**
 * Relê a sessão sem derrubar ninguém: se a leitura falhar, fica a que já estava.
 * Para atualizar os avisos da conta depois de confirmar o e-mail ou aceitar os termos.
 */
export async function revalidarSessao(): Promise<void> {
  const { sessao } = await lerSessao().catch(() => ({ sessao: null }));
  if (sessao && cachedSessao?.usuarioId === sessao.usuarioId) setSessao(sessao);
}

export async function login(
  email: string,
  senha: string,
): Promise<SessaoUsuario> {
  const csrfToken = await getCsrfToken();
  const callbackUrl = `${window.location.origin}/`;
  const body = new URLSearchParams({
    email,
    password: senha,
    csrfToken,
    callbackUrl,
  });
  const res = await fetch("/api/auth/callback/credentials", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Auth-Return-Redirect": "1",
      Accept: "application/json",
    },
    body: body.toString(),
  });
  // NextAuth returns `{ url }` (200) even on failure; the error is encoded in the
  // URL query. Invalid credentials must not reveal whether the account exists.
  let url = "";
  try {
    const data = (await res.json()) as { url?: string };
    url = data.url ?? "";
  } catch {
    // ignore body parse errors; handled by the status/url checks below
  }
  if (!res.ok || /[?&]error=/.test(url)) {
    throw new Error(INVALID_CREDENTIALS_MESSAGE);
  }
  let leitura: Leitura;
  try {
    leitura = await lerSessao();
  } catch (erro) {
    // O login passou, só não deu para ler a conta: a próxima leitura parte do zero. A
    // conta que estava antes na tela já não é a de quem entrou.
    cachedSessao = null;
    bootstrapped = false;
    marcarIndisponivel();
    throw erro;
  }
  setSessao(leitura.sessao);
  if (!leitura.sessao) {
    throw new Error(leitura.desativada ? INACTIVE_MESSAGE : SESSAO_INDISPONIVEL_MESSAGE);
  }
  return leitura.sessao;
}

export async function logout(): Promise<void> {
  try {
    const csrfToken = await getCsrfToken();
    const callbackUrl = `${window.location.origin}/`;
    await fetch("/api/auth/signout", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Auth-Return-Redirect": "1",
        Accept: "application/json",
      },
      body: new URLSearchParams({ csrfToken, callbackUrl }).toString(),
    });
  } catch {
    // Even if the network signout call fails, clear local session below.
  } finally {
    setSessao(null);
  }
}
