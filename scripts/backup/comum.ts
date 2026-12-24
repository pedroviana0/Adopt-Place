import { existsSync, readFileSync } from "node:fs";

import { lerVariavel } from "./ambiente";
import type { ArquivoRemoto } from "./arquivos";
import type { CopiaBanco, Diferenca } from "./banco";
import { decifrar, lerChave } from "./cifra";

export type Copia = {
  formato: 1;
  criadaEm: string;
  banco: CopiaBanco;
  /** null quando a copia foi feita com --sem-arquivos. */
  arquivos: ArquivoRemoto[] | null;
};

export function abrirCopia(caminho: string | undefined): Copia {
  if (!caminho || !existsSync(caminho)) {
    throw new Error("Informe o caminho de uma copia (.apbk) existente.");
  }
  const chave = lerChave(lerVariavel("BACKUP_ENCRYPTION_KEY"));
  const copia = JSON.parse(decifrar(readFileSync(caminho), chave).toString("utf8")) as Copia;
  if (copia.formato !== 1) throw new Error("Formato de copia desconhecido.");
  return copia;
}

export function mostrarComparacao(diferencas: Diferenca[]): void {
  for (const d of diferencas) {
    const situacao =
      d.naCopia !== d.noBanco ? "TOTAL DIFERENTE" : d.mesmoConteudo ? "igual" : "conteudo diferente";
    console.log(`  ${d.tabela}: copia ${d.naCopia ?? "-"}, banco ${d.noBanco ?? "-"} (${situacao})`);
  }
}

export function executar(tarefa: () => Promise<void>): void {
  tarefa().catch((erro: unknown) => {
    // Erro do Prisma pode trazer valor de linha (CPF, e-mail) na mensagem:
    // mostra so os codigos.
    const { code, meta, name, message } = erro as {
      code?: string;
      meta?: { code?: string };
      name?: string;
      message?: string;
    };
    const ehPrisma = name?.startsWith("PrismaClient") ?? false;
    console.error(
      ehPrisma
        ? `Falha no banco (${name} ${code ?? ""} ${meta?.code ?? ""}).`
        : `Falha: ${message ?? "erro desconhecido"}`,
    );
    process.exitCode = 1;
  });
}
