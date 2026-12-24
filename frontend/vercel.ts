// Configuracao do projeto Vercel do frontend. A Vercel executa este arquivo no
// inicio do build e usa o export `config` como se fosse o vercel.json; so pode
// existir um dos dois. `vite build` e `vite dev` nao leem este arquivo.
//
// O endereco do backend muda por ambiente (producao, demo, preview), por isso
// vem de BACKEND_ORIGIN. Sem ela, ou com valor invalido, o build falha: melhor
// que publicar um site cujo /api aponta para o ambiente errado.

function lerBackendOrigin(valor: string | undefined): string {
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

export const config = {
  regions: ["gru1"],
  rewrites: [
    {
      source: "/api/:path*",
      destination: `${lerBackendOrigin(process.env.BACKEND_ORIGIN)}/api/:path*`,
    },
  ],
  headers: [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        {
          key: "Content-Security-Policy",
          value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
        },
      ],
    },
  ],
};
