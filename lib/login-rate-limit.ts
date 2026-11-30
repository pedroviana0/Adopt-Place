// Limite de tentativas de login por e-mail (revisao de seguranca da banca).
//
// Fica em memoria: na Vercel cada instancia da funcao tem a sua contagem, entao
// e uma barreira de melhor esforco contra forca bruta, nao uma garantia global.
// Para a escala do TCC basta; um limite global pediria Redis/Upstash.

export const MAX_FALHAS = 8;
export const JANELA_MS = 15 * 60 * 1000;
const MAX_CHAVES = 5000;

type Registro = { falhas: number; desde: number };

const registros = new Map<string, Registro>();

function vigente(chave: string, agora: number): Registro | undefined {
  const registro = registros.get(chave);
  if (registro && agora - registro.desde > JANELA_MS) {
    registros.delete(chave);
    return undefined;
  }
  return registro;
}

export function loginBloqueado(chave: string, agora = Date.now()): boolean {
  return (vigente(chave, agora)?.falhas ?? 0) >= MAX_FALHAS;
}

export function registrarFalha(chave: string, agora = Date.now()): void {
  const registro = vigente(chave, agora);
  if (registro) {
    registro.falhas += 1;
    return;
  }
  // Teto de memoria: descarta a chave mais antiga (ordem de insercao do Map).
  if (registros.size >= MAX_CHAVES) {
    const maisAntiga = registros.keys().next().value;
    if (maisAntiga !== undefined) registros.delete(maisAntiga);
  }
  registros.set(chave, { falhas: 1, desde: agora });
}

export function limparFalhas(chave: string): void {
  registros.delete(chave);
}

export function resetarLimiteDeLogin(): void {
  registros.clear();
}
