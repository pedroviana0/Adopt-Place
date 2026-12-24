// React do próprio frontend: ver a nota em dashboard-render.test.ts.
import { readFileSync } from "node:fs";
import { createElement } from "../../frontend/node_modules/react";
import { renderToStaticMarkup } from "../../frontend/node_modules/react-dom/server";
import { describe, expect, it } from "vitest";

import ContasDemo from "../../frontend/src/components/app/demo/ContasDemo";
import { CONTAS_DEMO } from "../../frontend/src/components/app/demo/contas-demo";
import FaixaDemo from "../../frontend/src/components/app/demo/FaixaDemo";

const render = (senha: string | undefined) =>
  renderToStaticMarkup(createElement(ContasDemo, { senha, onEntrar: async () => {} }));

describe("modo demonstração (spec 012, RF-02)", () => {
  it("lista as contas e a senha recebida do build", () => {
    const html = render("senha-ficticia-do-teste");
    for (const { email } of CONTAS_DEMO) expect(html).toContain(email);
    expect(html).toContain("senha-ficticia-do-teste");
  });

  it("nunca oferece a conta de administrador", () => {
    expect(CONTAS_DEMO.some(({ email, papel }) => /admin/i.test(`${email} ${papel}`))).toBe(false);
  });

  it("sem senha configurada, explica o que falta e não lista contas", () => {
    for (const senha of [undefined, ""]) {
      const html = render(senha);
      expect(html).toContain('role="alert"');
      expect(html).toContain("VITE_DEMO_PASSWORD");
      expect(html).not.toContain("@example.com");
    }
  });

  it("a faixa avisa que os dados são fictícios", () => {
    expect(renderToStaticMarkup(createElement(FaixaDemo))).toContain("fictícios");
  });

  it("login e raiz só importam a demonstração de forma condicional", () => {
    for (const rota of ["login", "__root"]) {
      const codigo = readFileSync(`frontend/src/routes/${rota}.tsx`, "utf8");
      expect(codigo).not.toMatch(/^import .*app\/demo\//m);
      expect(codigo).toMatch(
        /import\.meta\.env\.VITE_MODO_DEMO === "true"\s*\?\s*lazy\(\(\) => import\("[^"]*app\/demo\//,
      );
      expect(codigo).not.toContain("@example.com");
    }
  });
});
