import { descreverBanco, lerVariavel } from "./ambiente";

import { executar } from "./comum";

// npm run backup:host
// Diz para que banco este terminal aponta, sem conectar e sem mostrar a
// conexao. Para conferir antes de qualquer comando que escreve.
executar(async () => {
  for (const nome of ["DATABASE_URL", "RESTORE_DATABASE_URL"] as const) {
    const url = lerVariavel(nome);
    console.log(`${nome}: ${url ? descreverBanco(url) : "nao definida neste terminal"}`);
  }
});
