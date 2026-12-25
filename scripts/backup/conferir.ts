import { lerVariavel } from "./ambiente";

import { writeFileSync } from "node:fs";

import { descreverBanco } from "../../prisma/endereco-do-banco";
import { comparar, conectar, copiarBanco } from "./banco";
import { abrirCopia, executar, mostrarComparacao } from "./comum";

// npm run backup:conferir -- <copia.apbk> [--lista destino.json]
// Abre a copia, mostra os totais e, com RESTORE_DATABASE_URL, compara com o banco.
executar(async () => {
  const argumentos = process.argv.slice(2);
  const posicaoLista = argumentos.indexOf("--lista");
  const destinoLista = posicaoLista >= 0 ? argumentos[posicaoLista + 1] : undefined;
  if (posicaoLista >= 0 && !destinoLista) throw new Error("Informe o destino depois de --lista.");

  const copia = abrirCopia(argumentos[0]);
  console.log(`Copia de ${copia.criadaEm}, Postgres ${copia.banco.versaoPostgres}`);
  console.log(`Arquivos listados: ${copia.arquivos?.length ?? "nao incluidos"}`);

  if (destinoLista) {
    if (!copia.arquivos) throw new Error("Esta copia nao tem a lista de arquivos.");
    writeFileSync(destinoLista, JSON.stringify(copia.arquivos, null, 2), { flag: "wx" });
    console.log(`Lista SEM cifra em ${destinoLista}. Apague depois de usar.`);
  }

  const url = lerVariavel("RESTORE_DATABASE_URL");
  if (!url) {
    for (const t of copia.banco.tabelas) console.log(`  ${t.nome}: ${t.total}`);
    return;
  }

  console.log(`Comparando com ${descreverBanco(url)}`);
  const prisma = conectar(url);
  try {
    const diferencas = comparar(copia.banco, await copiarBanco(prisma));
    mostrarComparacao(diferencas);
    if (diferencas.some((d) => d.naCopia !== d.noBanco)) {
      throw new Error("Os totais por tabela nao batem.");
    }
    if (diferencas.some((d) => !d.mesmoConteudo)) {
      throw new Error("Os totais batem, mas o conteudo de alguma tabela e diferente.");
    }
  } finally {
    await prisma.$disconnect();
  }
});
