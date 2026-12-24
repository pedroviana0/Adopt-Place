// Confere o pacote gerado por `npm run build` (spec 012, SC-02).
//
//   node scripts/verificar-pacote.mjs          produção: nada de demonstração
//   node scripts/verificar-pacote.mjs --demo   demonstração: lista e faixa presentes, sem administrador
//
// Lê todos os arquivos de texto, do cliente e do servidor. Se VITE_DEMO_PASSWORD ou
// SEED_DEMO_PASSWORD estiver no ambiente, procura também o valor, sem mostrá-lo.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: opcoes } = parseArgs({
  options: { demo: { type: "boolean", default: false }, dir: { type: "string" } },
});

const frontend = join(dirname(fileURLToPath(import.meta.url)), "..");
const pastas = (
  opcoes.dir ? [opcoes.dir] : [join(frontend, ".vercel/output"), join(frontend, ".output")]
).filter((pasta) => existsSync(pasta));

const BINARIOS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".avif",
  ".gif",
  ".ico",
  ".woff",
  ".woff2",
  ".gz",
  ".br",
]);
const EMAIL_DEMO = /[a-z0-9._+-]+@example\.com/gi;
const EMAIL_ADMIN = /\badmin[a-z0-9._+-]*@example\.com/i;
const MARCA_FAIXA = "data-faixa-demo";
// Texto que só existe no componente da lista de contas.
const MARCA_CONTAS = "VITE_DEMO_PASSWORD";
const senhas = ["VITE_DEMO_PASSWORD", "SEED_DEMO_PASSWORD"]
  .map((nome) => ({ nome, valor: process.env[nome] }))
  .filter(({ valor }) => valor);

const falhas = [];
const achados = { emails: new Set(), faixa: false, senha: false };
const lados = { cliente: 0, servidor: 0 };

for (const pasta of pastas) {
  for (const entrada of readdirSync(pasta, { recursive: true, withFileTypes: true })) {
    if (!entrada.isFile() || BINARIOS.has(extname(entrada.name).toLowerCase())) continue;
    const caminho = join(entrada.parentPath, entrada.name);
    const nome = relative(pasta, caminho).replaceAll("\\", "/");
    const texto = readFileSync(caminho, "utf8");
    if (/\.m?js$/.test(nome)) {
      if (/^(static|public)\//.test(nome)) lados.cliente += 1;
      else lados.servidor += 1;
    }

    for (const [email] of texto.matchAll(EMAIL_DEMO)) {
      achados.emails.add(email.toLowerCase());
      if (!opcoes.demo) falhas.push(`${nome}: e-mail de demonstração`);
    }
    if (EMAIL_ADMIN.test(texto)) falhas.push(`${nome}: conta de administrador`);
    if (texto.includes(MARCA_FAIXA)) {
      achados.faixa = true;
      if (!opcoes.demo) falhas.push(`${nome}: faixa de demonstração`);
    }
    if (!opcoes.demo && texto.includes(MARCA_CONTAS)) falhas.push(`${nome}: lista de contas`);
    for (const { nome: variavel, valor } of senhas) {
      if (!texto.includes(valor)) continue;
      if (variavel === "VITE_DEMO_PASSWORD") achados.senha = true;
      if (!opcoes.demo) falhas.push(`${nome}: valor de ${variavel}`);
    }
  }
}

// Sem isto, um pacote vazio ou pela metade passaria como limpo.
if (lados.cliente === 0 || lados.servidor === 0) {
  falhas.push("pacote ausente ou incompleto: rode `npm run build` antes");
}
if (opcoes.demo) {
  if (achados.emails.size === 0) falhas.push("a lista de contas não está no pacote");
  if (!achados.faixa) falhas.push("a faixa não está no pacote");
  if (!process.env.VITE_DEMO_PASSWORD) falhas.push("VITE_DEMO_PASSWORD não está definida");
  else if (!achados.senha) falhas.push("a senha de VITE_DEMO_PASSWORD não está no pacote");
}

const modo = opcoes.demo ? "demonstração" : "produção";
if (falhas.length > 0) {
  console.error(`Pacote de ${modo} reprovado:`);
  for (const falha of new Set(falhas)) console.error(`- ${falha}`);
  process.exit(1);
}
console.log(
  `Pacote de ${modo} aprovado (${lados.cliente} scripts do cliente, ${lados.servidor} do servidor).`,
);
