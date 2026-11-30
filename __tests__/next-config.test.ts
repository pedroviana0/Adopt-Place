import { describe, expect, it } from "vitest";

import nextConfig, { securityHeaders } from "../next.config";

// SEC-01: garante que os cabecalhos de seguranca existem e cobrem toda rota.
describe("security headers (SEC-01)", () => {
  const byKey = Object.fromEntries(securityHeaders.map((h) => [h.key, h.value]));

  it("blocks clickjacking with X-Frame-Options and CSP frame-ancestors", () => {
    expect(byKey["X-Frame-Options"]).toBe("DENY");
    expect(byKey["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  });

  it("stops MIME sniffing and limits referrer and browser APIs", () => {
    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    expect(byKey["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(byKey["Permissions-Policy"]).toContain("geolocation=()");
    expect(byKey["Strict-Transport-Security"]).toContain("max-age=");
  });

  it("applies the headers to every path", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/:path*");
    expect(rules[0].headers).toEqual(securityHeaders);
  });
});
