import { existsSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

// SEC-01 no frontend: o next.config.ts so cobre a API. As paginas sao servidas
// pelo projeto Vercel do frontend, que le estes cabecalhos de frontend/vercel.ts.
async function carregar(backendOrigin: string | undefined) {
  vi.resetModules();
  vi.stubEnv("BACKEND_ORIGIN", backendOrigin);
  return (await import("../frontend/vercel")).config;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("frontend security headers (vercel.ts)", () => {
  async function cabecalhos() {
    const { headers } = await carregar("https://api.exemplo.com");
    const regra = headers.find((h) => h.source === "/(.*)");
    return Object.fromEntries((regra?.headers ?? []).map((h) => [h.key, h.value]));
  }

  it("blocks clickjacking and MIME sniffing on every path", async () => {
    const byKey = await cabecalhos();
    expect(byKey["X-Frame-Options"]).toBe("DENY");
    expect(byKey["Content-Security-Policy"]).toBe(
      "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
    );
    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    expect(byKey["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(byKey["Strict-Transport-Security"]).toBe("max-age=31536000; includeSubDomains");
  });

  it("keeps geolocation available to the app itself (Feels distance)", async () => {
    expect((await cabecalhos())["Permissions-Policy"]).toContain("geolocation=(self)");
  });
});

describe("frontend backend rewrite (vercel.ts)", () => {
  it("sends /api to the configured backend, in the Sao Paulo region", async () => {
    const config = await carregar("https://api.exemplo.com");
    expect(config.rewrites).toEqual([
      { source: "/api/:path*", destination: "https://api.exemplo.com/api/:path*" },
    ]);
    expect(config.regions).toEqual(["gru1"]);
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["http", "http://api.exemplo.com"],
    ["trailing slash", "https://api.exemplo.com/"],
    ["path", "https://api.exemplo.com/api"],
    ["query", "https://api.exemplo.com?x=1"],
    ["credentials", "https://user:pass@api.exemplo.com"],
    ["surrounding space", " https://api.exemplo.com"],
    ["no scheme", "api.exemplo.com"],
  ])("fails the build when BACKEND_ORIGIN is invalid: %s", async (_caso, valor) => {
    await expect(carregar(valor)).rejects.toThrow(/BACKEND_ORIGIN/);
  });

  // A Vercel recusa o deploy quando encontra os dois arquivos.
  it("is the only Vercel config file of the frontend", () => {
    expect(existsSync(join(__dirname, "..", "frontend", "vercel.json"))).toBe(false);
  });
});
