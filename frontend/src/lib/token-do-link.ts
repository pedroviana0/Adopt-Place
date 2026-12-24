import { useEffect, useState } from "react";

/** Lê `#token=…`. O token vai depois do `#` porque essa parte não chega a servidor. */
export function lerToken(hash: string): string | null {
  return new URLSearchParams(hash.replace(/^#/, "")).get("token")?.trim() || null;
}

/**
 * Token do link recebido por e-mail: `undefined` enquanto a página carrega e
 * `null` quando o endereço veio sem ele. Logo depois da leitura, sai da barra de
 * endereço e do histórico, para não ficar à vista nem ser copiado junto do link.
 */
export function useTokenDoLink(): string | null | undefined {
  const [token, setToken] = useState<string | null>();

  useEffect(() => {
    const ler = () => {
      const lido = lerToken(window.location.hash);
      if (lido) {
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname + window.location.search,
        );
      }
      // Uma segunda leitura já sem token não apaga o que foi lido na primeira.
      setToken((atual) => lido ?? atual ?? null);
    };
    ler();
    window.addEventListener("hashchange", ler);
    return () => window.removeEventListener("hashchange", ler);
  }, []);

  return token;
}
