import { afterEach, describe, expect, it, vi } from "vitest";

import { ContaDesativada } from "../../frontend/src/components/app/conta/ContaDesativada";
import { Rodape } from "../../frontend/src/components/app/Rodape";
import { contatoDaEquipe } from "../../frontend/src/lib/contato";
import { renderComponente } from "../../frontend/src/lib/render-de-teste";

const configurar = (valor: string | undefined) => vi.stubEnv("VITE_CONTATO_EMAIL", valor);
afterEach(() => vi.unstubAllEnvs());

describe("contato da equipe", () => {
  it("com endereço válido, rodapé e conta desativada levam a ele", async () => {
    configurar(" contato@example.com ");
    expect(contatoDaEquipe()).toBe("contato@example.com");
    for (const tela of [Rodape, ContaDesativada]) {
      expect(await renderComponente(tela, {})).toContain('href="mailto:contato@example.com"');
    }
  });

  it.each([undefined, "", "  ", "contato", "a@b", "javascript:alert(1)", "a@example.com?bcc=b@c.co"])(
    "%j: nenhum link nem promessa de contato",
    async (valor) => {
      configurar(valor);
      expect(contatoDaEquipe()).toBeNull();
      expect(await renderComponente(Rodape, {})).not.toMatch(/mailto|Fale com/);
      const desativada = await renderComponente(ContaDesativada, {});
      expect(desativada).toContain("Esta conta está desativada.");
      expect(desativada).not.toMatch(/mailto|equipe|administrador|contato/i);
    },
  );
});
