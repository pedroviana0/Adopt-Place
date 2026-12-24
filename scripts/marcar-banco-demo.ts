import { marcarBancoDemo } from "../prisma/demo-guard";
import { executar } from "./executar";

// npm run demo:marcar
executar(async (prisma) => {
  await marcarBancoDemo(prisma);
  console.log("Banco marcado como demonstracao.");
});
