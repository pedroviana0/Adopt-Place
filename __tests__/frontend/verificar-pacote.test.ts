import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

// Spec 012 (SC-02): exercita o verificador com pacotes de mentira. A conferência do
// pacote de verdade é feita no CI, depois do build.
const SCRIPT = "frontend/scripts/verificar-pacote.mjs";
const SENHA = "senha-ficticia-do-teste";
const LIMPO = {
  "static/assets/index.js": "console.log('cliente')",
  "functions/__server.func/index.mjs": "console.log('servidor')",
};
const DEMO = {
  ...LIMPO,
  "static/assets/ContasDemo.js": `["organizacao.teste@example.com","${SENHA}"]`,
  "static/assets/FaixaDemo.js": '"data-faixa-demo"',
};

let pasta: string | undefined;
afterEach(() => {
  if (pasta) rmSync(pasta, { recursive: true, force: true });
  pasta = undefined;
});

function verificar(arquivos: Record<string, string>, args: string[] = [], senha = SENHA) {
  pasta = mkdtempSync(join(tmpdir(), "pacote-"));
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    mkdirSync(dirname(join(pasta, nome)), { recursive: true });
    writeFileSync(join(pasta, nome), conteudo);
  }
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [SCRIPT, "--dir", pasta, ...args],
    {
      encoding: "utf8",
      env: { ...process.env, VITE_DEMO_PASSWORD: senha, SEED_DEMO_PASSWORD: "" },
    },
  );
  return { status, saida: stdout + stderr };
}

describe("verificar-pacote", () => {
  it("aprova pacote de produção sem demonstração", () => {
    expect(verificar(LIMPO).status).toBe(0);
  });

  it.each([
    ["e-mail no cliente", "static/assets/a.js", "adotante.aprovado@example.com"],
    ["e-mail no servidor", "functions/__server.func/a.mjs", "adotante.aprovado@example.com"],
    ["faixa", "static/assets/a.js", "data-faixa-demo"],
    ["senha", "functions/__server.func/a.mjs", SENHA],
  ])("reprova produção com %s", (_caso, nome, conteudo) => {
    const { status, saida } = verificar({ ...LIMPO, [nome]: conteudo });
    expect(status).toBe(1);
    expect(saida).toContain(nome);
    expect(saida).not.toContain(SENHA);
  });

  it("acha a senha escapada como no JavaScript gerado", () => {
    const senha = 'com"aspas\\e-barra';
    const texto = `const s=${JSON.stringify(senha)}`;
    expect(texto).not.toContain(senha);
    expect(verificar({ ...LIMPO, "static/assets/a.js": texto }, [], senha).status).toBe(1);
  });

  it("acha senha aposentada pelo hash, nos dois modos", () => {
    const antiga = "Aposentada@123";
    const sha256 = createHash("sha256").update(antiga).digest("hex");
    const hash = ["--hash", `${antiga.length}:${sha256}`];
    for (const texto of [`"${antiga}"`, `"Senha: ${antiga}."`, `"a\\n${antiga}"`, `x=${antiga}`]) {
      const { status, saida } = verificar({ ...LIMPO, "static/assets/a.js": texto }, hash);
      expect(status, texto).toBe(1);
      expect(saida).toContain("senha aposentada");
      expect(saida).not.toContain(antiga);
    }
    const naDemo = { ...DEMO, "static/assets/a.js": `"${antiga}"` };
    expect(verificar(naDemo, ["--demo", ...hash]).status).toBe(1);
    expect(verificar(LIMPO, hash).status).toBe(0);
  });

  it("recusa hash fora do formato, em vez de ignorar", () => {
    expect(verificar(LIMPO, ["--hash", "abc"]).status).not.toBe(0);
  });

  it("reprova pacote ausente ou sem um dos lados", () => {
    expect(verificar({}).status).toBe(1);
    expect(verificar({ "static/assets/index.js": "" }).status).toBe(1);
    expect(verificar({ "functions/__server.func/index.mjs": "" }).status).toBe(1);
  });

  it("aprova a demonstração completa e reprova a incompleta", () => {
    expect(verificar(DEMO, ["--demo"]).status).toBe(0);
    expect(verificar(LIMPO, ["--demo"]).status).toBe(1);
    expect(verificar(DEMO, ["--demo"], "").status).toBe(1);
  });

  it("reprova conta de administrador na demonstração", () => {
    const { status } = verificar({ ...DEMO, "static/assets/a.js": "admin.teste@example.com" }, [
      "--demo",
    ]);
    expect(status).toBe(1);
  });
});
