import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Confere, no pacote gerado pelo build do frontend com BACKEND_ORIGIN, que /api
 * chega ao backend igual ao rewrite que existia em frontend/vercel.json
 * (`/api/:path*` -> `<backend>/api/:path*`), direto pela Vercel.
 */

const origem = process.env.BACKEND_ORIGIN;
assert.ok(origem, "Defina a mesma BACKEND_ORIGIN usada no build.");

const saida = join(dirname(fileURLToPath(import.meta.url)), "..", "frontend", ".vercel", "output");
const { routes } = JSON.parse(readFileSync(join(saida, "config.json"), "utf8"));

const posicao = routes.findIndex((rota) => /^https?:/.test(rota.dest ?? ""));
const regra = routes[posicao];
assert.deepEqual(regra, { src: "/api/(.*)", dest: `${origem}/api/$1` });
assert.equal(routes.filter((rota) => /^https?:/.test(rota.dest ?? "")).length, 1);

// Vale a primeira regra que casa: esta precisa vir antes da que entrega todo o
// resto a funcao do frontend.
const daFuncao = routes.findIndex((rota) => rota.dest === "/__server");
assert.ok(daFuncao > posicao, "A funcao do frontend atenderia /api antes do encaminhamento.");
assert.deepEqual(readdirSync(join(saida, "functions")), ["__server.func"]);

const encaminhar = (caminho) => {
  const partes = new RegExp(`^${regra.src}$`).exec(caminho);
  return partes && regra.dest.replace("$1", () => partes[1]);
};
for (const caminho of [
  "/api/animais",
  "/api/auth/callback/credentials",
  "/api/saude/documentos/abc123/arquivo",
  "/api/uploadthing",
]) {
  assert.equal(encaminhar(caminho), `${origem}${caminho}`);
}
for (const caminho of ["/", "/animais/1", "/apifalsa", "/perfil/api/x"]) {
  assert.equal(encaminhar(caminho), null);
}

console.log(`Rotas da Vercel conferidas: /api/* -> ${origem}/api/*`);
