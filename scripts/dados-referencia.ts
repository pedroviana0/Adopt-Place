import { ensureAnimalCatalog } from "../lib/animal-catalog";
import { prisma as clienteDoApp } from "../lib/prisma";
import { seedMunicipios } from "../prisma/seed-municipios";
import { executar } from "./executar";

// npm run dados:referencia
// Especies, racas e municipios. Pode rodar quantas vezes quiser, inclusive em
// producao: insere o que falta, atualiza municipio que mudou e nunca apaga.
executar(async (prisma) => {
  await ensureAnimalCatalog().finally(() => clienteDoApp.$disconnect());
  await seedMunicipios(prisma);
  console.log(
    `Especies: ${await prisma.especie.count()}. Racas: ${await prisma.raca.count()}.`,
  );
});
