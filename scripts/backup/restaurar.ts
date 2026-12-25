import { exigirVariavel } from "./ambiente";

import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";

import { descreverBanco } from "../../prisma/endereco-do-banco";
import { conectar, examinarDestino, restaurarBanco } from "./banco";
import { abrirCopia, executar, mostrarComparacao } from "./comum";

// npm run backup:restaurar -- <copia.apbk>
// O destino vem de RESTORE_DATABASE_URL, nunca de DATABASE_URL: ninguem
// restaura por engano no banco que o sistema esta usando.
executar(async () => {
  const copia = abrirCopia(process.argv[2]);
  const url = exigirVariavel("RESTORE_DATABASE_URL");
  console.log(`Copia de ${copia.criadaEm}. Destino: ${descreverBanco(url)}`);

  const prisma = conectar(url);
  try {
    const { semTabelas } = await examinarDestino(prisma);
    if (semTabelas) {
      const doCodigo = readdirSync(join("prisma", "migrations"), { withFileTypes: true })
        .filter((item) => item.isDirectory())
        .map((item) => item.name)
        .sort();
      if (doCodigo.join() !== copia.banco.migrations.join()) {
        throw new Error(
          "Restauracao recusada: as migrations deste codigo nao sao as da copia. Use o codigo da data da copia.",
        );
      }
      execFileSync(
        process.execPath,
        [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
        { env: { ...process.env, DATABASE_URL: url }, stdio: "inherit" },
      );
    }

    mostrarComparacao(await restaurarBanco(prisma, copia.banco));
    console.log("Restauracao concluida: totais e conteudo iguais aos da copia.");
  } finally {
    await prisma.$disconnect();
  }
});
