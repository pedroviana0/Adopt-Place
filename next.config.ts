import type { NextConfig } from "next";

// SEC-01 (revisao de seguranca da banca, 29/11/2026): cabecalhos de seguranca
// em toda resposta. Sem eles, a pagina pode ser embutida num iframe de outro
// site (clickjacking) e o navegador adivinha o tipo do conteudo. Cada cabecalho
// aqui fecha um teste que um avaliador faz pelo inspetor do navegador.
export const securityHeaders = [
  // Bloqueia abrir o app dentro de um <iframe> de outra origem (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  // O navegador respeita o Content-Type e nao tenta adivinhar (MIME sniffing).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Nao vaza a URL completa (com ids) para sites externos no cabecalho Referer.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Desliga APIs do navegador que o app nao usa.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Forca HTTPS por um ano, inclusive subdominios. So tem efeito sob HTTPS (producao).
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  // Reforca o X-Frame-Options em navegadores que preferem CSP.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
