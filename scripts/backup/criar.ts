import { exigirVariavel, lerVariavel } from "./ambiente";

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { descreverBanco } from "../../prisma/endereco-do-banco";
import { listarArquivos, paginasDoUploadThing } from "./arquivos";
import { conectar, copiarBanco } from "./banco";
import { cifrar, decifrar, lerChave } from "./cifra";
import { executar, type Copia } from "./comum";

// npm run backup:criar -- [pasta] [--sem-arquivos]
executar(async () => {
  const argumentos = process.argv.slice(2);
  const semArquivos = argumentos.includes("--sem-arquivos");
  const pasta = argumentos.find((a) => !a.startsWith("--")) ?? "backups";
  const chave = lerChave(lerVariavel("BACKUP_ENCRYPTION_KEY"));
  const url = exigirVariavel("DATABASE_URL");
  const token = semArquivos ? null : exigirVariavel("UPLOADTHING_TOKEN");

  console.log(`Origem: ${descreverBanco(url)}`);
  const prisma = conectar(url);
  let banco;
  try {
    banco = await copiarBanco(prisma);
  } finally {
    await prisma.$disconnect();
  }
  if (banco.tabelas.length === 0) throw new Error("O banco de origem nao tem tabelas.");
  const arquivos = token ? await listarArquivos(paginasDoUploadThing(token)) : null;

  const criadaEm = new Date().toISOString();
  const copia: Copia = { formato: 1, criadaEm, banco, arquivos };
  const conteudo = Buffer.from(JSON.stringify(copia), "utf8");

  mkdirSync(pasta, { recursive: true });
  const destino = join(pasta, `adoptplace-${criadaEm.replace(/[:.]/g, "-")}.apbk`);
  const parcial = `${destino}.parcial`;
  writeFileSync(parcial, cifrar(conteudo, chave), { flag: "wx" });
  if (!decifrar(readFileSync(parcial), chave).equals(conteudo)) {
    throw new Error("O arquivo gravado nao confere com o conteudo copiado.");
  }
  renameSync(parcial, destino);

  for (const t of banco.tabelas) console.log(`  ${t.nome}: ${t.total}`);
  console.log(`Arquivos listados: ${arquivos?.length ?? "nao incluidos"}`);
  console.log(`Copia cifrada: ${destino}`);
});
