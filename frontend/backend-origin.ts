// Encaminhamento de /api para o backend, decidido no build pela variavel
// BACKEND_ORIGIN: cada ambiente (producao, demo, preview) tem a sua.
//
// Por que nao em vercel.ts: a Vercel valida esse arquivo antes do build sem
// calcular os valores, e recusa um destino montado a partir de variavel. Aqui o
// Nitro grava o endereco pronto em .vercel/output/config.json, como regra de
// rota da propria Vercel: o pedido nao passa pela funcao do frontend. A regra
// so continua assim com `proxy: { to }` puro; qualquer opcao a mais faz o Nitro
// repassar pela funcao. scripts/conferir-rotas-vercel.mjs confere isso no CI.

type Ambiente = Record<string, string | undefined>;

export function lerBackendOrigin(valor: string | undefined): string {
  let origem: string | undefined;
  try {
    const url = new URL(valor ?? "");
    if (url.protocol === "https:") origem = url.origin;
  } catch {
    // Cai na mensagem abaixo.
  }

  // Comparar com a origem recusa barra final, caminho, query e credencial.
  if (!origem || origem !== valor) {
    throw new Error(
      "BACKEND_ORIGIN ausente ou invalida. Use só a origem do backend, com https e sem barra no fim, por exemplo https://api.exemplo.com",
    );
  }

  return origem;
}

/**
 * Na Vercel (VERCEL=1, definida por ela em todo build) a variavel e obrigatoria:
 * melhor falhar que publicar um site sem /api. Fora dela, sem a variavel, o
 * build sai sem a regra; em desenvolvimento quem encaminha e o proxy do Vite.
 */
export function regrasDeRota(ambiente: Ambiente): Record<string, { proxy: { to: string } }> {
  if (!ambiente.VERCEL && !ambiente.BACKEND_ORIGIN) return {};
  return { "/api/**": { proxy: { to: `${lerBackendOrigin(ambiente.BACKEND_ORIGIN)}/api/**` } } };
}
