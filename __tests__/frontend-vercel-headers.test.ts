import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { lerBackendOrigin, regrasDeRota } from "../frontend/backend-origin";

const FRONTEND = join(__dirname, "..", "frontend");

// SEC-01 no frontend: o next.config.ts so cobre a API. As paginas sao servidas
// pelo projeto Vercel do frontend, que le estes cabecalhos de vercel.json.
describe("frontend vercel.json", () => {
  const config = JSON.parse(readFileSync(join(FRONTEND, "vercel.json"), "utf8"));

  it("has the region and the security headers on every path, and nothing else", () => {
    expect(config).toEqual({
      $schema: "https://openapi.vercel.sh/vercel.json",
      regions: ["gru1"],
      headers: [
        {
          source: "/(.*)",
          headers: [
            { key: "X-Frame-Options", value: "DENY" },
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            // geolocation=(self): o Feels calcula distancia.
            { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
            { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
            {
              key: "Content-Security-Policy",
              value:
                "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
            },
          ],
        },
      ],
    });
  });

  // A Vercel recusa o deploy quando encontra dois arquivos de configuracao.
  it("is the only Vercel config file of the frontend", () => {
    for (const extensao of ["ts", "js", "mjs", "cjs", "mts", "toml"]) {
      expect(existsSync(join(FRONTEND, `vercel.${extensao}`))).toBe(false);
    }
  });
});

describe("frontend backend route (BACKEND_ORIGIN)", () => {
  // `proxy` so com `to`: outra opcao faria o Nitro repassar pela funcao.
  it("sends /api to the configured backend", () => {
    const esperado = { "/api/**": { proxy: { to: "https://api.exemplo.com/api/**" } } };
    expect(regrasDeRota({ VERCEL: "1", BACKEND_ORIGIN: "https://api.exemplo.com" })).toEqual(esperado);
    expect(regrasDeRota({ BACKEND_ORIGIN: "https://api.exemplo.com" })).toEqual(esperado);
  });

  it("accepts the address of a Vercel project", () => {
    expect(lerBackendOrigin("https://adoptplace-api.vercel.app")).toBe("https://adoptplace-api.vercel.app");
  });

  it("is required on Vercel and optional elsewhere", () => {
    expect(() => regrasDeRota({ VERCEL: "1" })).toThrow(/BACKEND_ORIGIN/);
    expect(() => regrasDeRota({ VERCEL: "1", BACKEND_ORIGIN: "" })).toThrow(/BACKEND_ORIGIN/);
    expect(regrasDeRota({})).toEqual({});
  });

  it.each([
    ["missing", undefined],
    ["http", "http://api.exemplo.com"],
    ["trailing slash", "https://api.exemplo.com/"],
    ["path", "https://api.exemplo.com/api"],
    ["query", "https://api.exemplo.com?x=1"],
    ["credentials", "https://user:pass@api.exemplo.com"],
    ["surrounding space", " https://api.exemplo.com"],
    ["no scheme", "api.exemplo.com"],
    ["route capture", "https://$1.exemplo.com"],
    ["wildcard", "https://**"],
    ["localhost", "https://localhost"],
    ["IP address", "https://127.0.0.1"],
    ["line break", "https://api.exemplo.com\n"],
  ])("rejects an invalid BACKEND_ORIGIN: %s", (_caso, valor) => {
    expect(() => lerBackendOrigin(valor)).toThrow(/BACKEND_ORIGIN/);
  });
});
