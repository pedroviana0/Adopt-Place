import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// SEC-01 no frontend: o next.config.ts so cobre a API. A pagina que o avaliador
// abre no inspetor e servida pelo projeto Vercel do frontend, que le estes
// cabecalhos do frontend/vercel.json.
type VercelJson = {
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

const config = JSON.parse(
  readFileSync(join(__dirname, "..", "frontend", "vercel.json"), "utf8"),
) as VercelJson;

describe("frontend security headers (vercel.json)", () => {
  const regra = config.headers.find((h) => h.source === "/(.*)");
  const byKey = Object.fromEntries((regra?.headers ?? []).map((h) => [h.key, h.value]));

  it("covers every path of the frontend", () => {
    expect(regra).toBeDefined();
  });

  it("blocks clickjacking and MIME sniffing", () => {
    expect(byKey["X-Frame-Options"]).toBe("DENY");
    expect(byKey["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    expect(byKey["Strict-Transport-Security"]).toContain("max-age=");
  });

  it("keeps geolocation available to the app itself (Feels distance)", () => {
    expect(byKey["Permissions-Policy"]).toContain("geolocation=(self)");
  });

  it("keeps the /api rewrite to the backend", () => {
    expect(config.rewrites).toContainEqual({
      source: "/api/:path*",
      destination: "https://adoptplace-api.vercel.app/api/:path*",
    });
  });
});
