import { defineConfig } from "nitro";

import { regrasDeRota } from "./backend-origin.ts";

// O preset fica em vite.config.ts; aqui so o que o tipo de la nao aceita.
export default defineConfig({
  routeRules: regrasDeRota(process.env),
});
