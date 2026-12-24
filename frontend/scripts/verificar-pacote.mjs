// Confere o pacote gerado por `npm run build` (spec 012, SC-02).
//
//   node scripts/verificar-pacote.mjs          produção: nada de demonstração
//   node scripts/verificar-pacote.mjs --demo   demonstração: lista e faixa presentes, sem administrador
//
// Lê todos os arquivos de texto, do cliente e do servidor. Se VITE_DEMO_PASSWORD ou
// SEED_DEMO_PASSWORD estiver no ambiente, procura também o valor, sem mostrá-lo.
// Senhas aposentadas são procuradas por hash. `--hash tamanho:sha256` acrescenta outra.
//
// A busca por hash não acha a senha colada a outra letra ou número, partida em pedaços,
// codificada (base64, \u0040, %40) ou com espaço ou acento.
// Tamanho e SHA-256 sem sal deixam descobrir a senha por tentativa. Só servem para senha
// já trocada em todo lugar: nunca registre assim uma senha ainda secreta.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: opcoes } = parseArgs({
  options: {
    demo: { type: "boolean", default: false },
    dir: { type: "string" },
    hash: { type: "string", multiple: true, default: [] },
  },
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
// O build escapa esses caracteres de mais de um jeito, e a busca pelo valor falharia
// em silêncio. Mais seguro é não aceitar a senha.
const COM_ESCAPE = /["'`\\$]/;

// Senhas que já foram de demonstração e não podem voltar, em pacote nenhum.
const APOSENTADAS = [
  "15:73d5a4f17a39a5dbb26493a53ca9d4d0ed40a3dc8f4c52127ff23f9077ffdb61",
  ...opcoes.hash,
].map((item) => {
  const [, tamanho, sha256] = /^([1-9]\d*):([0-9a-f]{64})$/.exec(item) ?? [];
  if (!sha256) throw new Error("--hash espera tamanho:sha256");
  return { tamanho: Number(tamanho), sha256 };
});

// Testa os trechos do tamanho certo que começam e terminam em borda de palavra.
// Assim acha a senha sozinha ou dentro de outro texto sem calcular um hash por letra.
const INICIO = /(?<![A-Za-z0-9])[!-~]|(?<=\\[nrt])[!-~]/g;
const LETRA_OU_NUMERO = /[A-Za-z0-9]/;
const jaTestados = new Set();
function temAposentada(texto) {
  for (const { index } of texto.matchAll(INICIO)) {
    for (const { tamanho, sha256 } of APOSENTADAS) {
      const fim = index + tamanho;
      if (fim > texto.length || LETRA_OU_NUMERO.test(texto[fim] ?? "")) continue;
      const trecho = texto.slice(index, fim);
      if (/\s/.test(trecho) || jaTestados.has(trecho)) continue;
      if (createHash("sha256").update(trecho).digest("hex") === sha256) return true;
      jaTestados.add(trecho);
    }
  }
  return false;
}

const falhas = [];
for (const { nome, valor } of senhas) {
  if (COM_ESCAPE.test(valor)) {
    falhas.push(`${nome} não pode ter aspas, barra invertida, crase ou cifrão: troque a senha`);
  }
}
const achados = { emails: new Set(), faixa: false, senha: false };
const total = { cliente: 0, servidor: 0 };

for (const pasta of pastas) {
  const lados = { cliente: 0, servidor: 0 };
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
    if (temAposentada(texto)) falhas.push(`${nome}: senha aposentada`);
    for (const { nome: variavel, valor } of senhas) {
      if (!texto.includes(valor)) continue;
      if (variavel === "VITE_DEMO_PASSWORD") achados.senha = true;
      if (!opcoes.demo) falhas.push(`${nome}: valor de ${variavel}`);
    }
  }
  // Sem isto, um pacote vazio ou pela metade passaria como limpo.
  if (lados.cliente === 0 || lados.servidor === 0) {
    falhas.push(`pacote incompleto em ${pasta}: rode \`npm run build\` antes`);
  }
  total.cliente += lados.cliente;
  total.servidor += lados.servidor;
}

if (pastas.length === 0) falhas.push("pacote ausente: rode `npm run build` antes");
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
  `Pacote de ${modo} aprovado (${total.cliente} scripts do cliente, ${total.servidor} do servidor).`,
);
