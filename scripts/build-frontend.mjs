import { spawn, spawnSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * `npm run build` do frontend com limite de tempo.
 *
 * O `vite build` as vezes gera o pacote inteiro e nao encerra. So nesse caso
 * este script encerra o processo e aceita o resultado. As duas provas precisam
 * valer juntas:
 * 1. o Nitro imprimiu MARCA_DE_FIM, o que ele so faz depois de gravar tudo;
 * 2. os arquivos que a Vercel publica existem. A pasta e apagada antes do
 *    build, entao nao ha como confundir com o resultado de um build anterior.
 *
 * Codigo de saida diferente de zero e falha sempre, mesmo depois da marca.
 */

const MARCA_DE_FIM = "You can deploy this build using";
const LIMITE_MS = 10 * 60 * 1000;
const ESPERA_APOS_FIM_MS = 30 * 1000;

const frontend = join(dirname(fileURLToPath(import.meta.url)), "..", "frontend");
const saida = join(frontend, ".vercel", "output");
const ehWindows = process.platform === "win32";

function problemaNaSaida() {
  try {
    if (JSON.parse(readFileSync(join(saida, "config.json"), "utf8")).version !== 3) {
      return "config.json nao e do formato esperado";
    }
    if (statSync(join(saida, "functions", "__server.func", "index.mjs")).size === 0) {
      return "a funcao do servidor esta vazia";
    }
    if (readdirSync(join(saida, "static", "assets")).length === 0) {
      return "nenhum arquivo em static/assets";
    }
    return null;
  } catch (erro) {
    return erro instanceof Error ? erro.message : String(erro);
  }
}

rmSync(saida, { recursive: true, force: true });

const build = spawn("npm run build", {
  cwd: frontend,
  shell: true,
  // Grupo proprio no Linux, para encerrar tambem os processos filhos.
  detached: !ehWindows,
  stdio: ["ignore", "pipe", "pipe"],
});

function encerrarBuild() {
  if (ehWindows) spawnSync("taskkill", ["/pid", String(build.pid), "/T", "/F"]);
  else {
    try {
      process.kill(-build.pid, "SIGKILL");
    } catch {
      // Ja encerrou.
    }
  }
}

function concluir(codigo, mensagem) {
  if (codigo === 0) {
    const problema = problemaNaSaida();
    if (problema) {
      codigo = 1;
      mensagem = `Build incompleto: ${problema}`;
    }
  }
  console.log(mensagem);
  process.exit(codigo);
}

let texto = "";
let terminou = false;

function acompanhar(destino) {
  return (pedaco) => {
    destino.write(pedaco);
    if (terminou) return;
    texto = (texto + pedaco).slice(-4096);
    if (!texto.includes(MARCA_DE_FIM)) return;
    terminou = true;
    clearTimeout(limite);
    setTimeout(() => {
      // O build pode ja ter saido e deixado um filho segurando a saida: nesse
      // caso o `close` nao vem, e quem manda e o codigo com que ele saiu.
      const codigo = build.exitCode ?? (build.signalCode ? 1 : 0);
      encerrarBuild();
      concluir(
        codigo,
        codigo === 0
          ? "Aviso: build completo, mas o processo nao encerrou sozinho. Encerrado aqui."
          : `Build falhou (codigo ${codigo}) e deixou um processo aberto.`,
      );
    }, ESPERA_APOS_FIM_MS);
  };
}

const limite = setTimeout(() => {
  encerrarBuild();
  concluir(1, `Build sem terminar em ${LIMITE_MS / 60_000} minutos.`);
}, LIMITE_MS);

build.stdout.on("data", acompanhar(process.stdout));
build.stderr.on("data", acompanhar(process.stderr));
build.on("error", (erro) => concluir(1, `Build nao iniciou: ${erro.message}`));
// `close`, e nao `exit`: espera a saida inteira ser lida, para o erro nao sumir do log.
build.on("close", (codigo) =>
  concluir(codigo ?? 1, codigo === 0 ? "Build concluido." : `Build falhou (codigo ${codigo}).`),
);
