import { createRouteHandler } from "uploadthing/next";

import { uploadRouter } from "@/lib/upload-router";

export const { GET, POST } = createRouteHandler({
  router: uploadRouter,
  // No nivel padrao (Info), o pacote escreve no log, a cada envio, a URL
  // assinada, a chave e o nome do arquivo.
  config: { logLevel: "Warning" },
});
