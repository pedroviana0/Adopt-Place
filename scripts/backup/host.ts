import { exigirVariavel, lerVariavel } from "./ambiente";

import { descreverBanco } from "../../prisma/endereco-do-banco";
import { executar } from "./comum";

// npm run backup:host
// Diz para que banco este terminal aponta, sem conectar e sem mostrar a
// conexao. Para conferir antes de qualquer comando que escreve; por isso falha
// se DATABASE_URL faltar, caso em que o Prisma usaria a do `.env`.
executar(async () => {
  console.log(`DATABASE_URL: ${descreverBanco(exigirVariavel("DATABASE_URL"))}`);
  const destino = lerVariavel("RESTORE_DATABASE_URL");
  if (destino) console.log(`RESTORE_DATABASE_URL: ${descreverBanco(destino)}`);
});
