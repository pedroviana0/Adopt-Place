import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

import { Prisma, TipoPerfil } from "@prisma/client";
import { hash } from "bcryptjs";

import { emailSchema, passwordSchema } from "../lib/schemas/common";
import { executar } from "./executar";

const senhaDeAdminSchema = passwordSchema.min(
  12,
  "A senha de administrador deve ter pelo menos 12 caracteres.",
);

async function perguntar(texto: string, oculta = false): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error("Sem terminal interativo: defina ADMIN_EMAIL e ADMIN_PASSWORD.");
  }
  // Na senha, o que o terminal ecoaria vai para uma saida que descarta tudo.
  const semEco = new Writable({ write: (_parte, _codificacao, pronto) => pronto() });
  if (oculta) process.stdout.write(texto);
  const leitor = createInterface({
    input: process.stdin,
    output: oculta ? semEco : process.stdout,
    terminal: true,
  });
  const interrompido = new AbortController();
  leitor.once("SIGINT", () => interrompido.abort());
  try {
    return await leitor.question(oculta ? "" : texto, { signal: interrompido.signal });
  } finally {
    leitor.close();
    if (oculta) process.stdout.write("\n");
  }
}

async function lerSenha(): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const senha = await perguntar("Senha (nao aparece na tela): ", true);
  if (senha !== (await perguntar("Repita a senha: ", true))) {
    throw new Error("As senhas nao conferem.");
  }
  return senha;
}

// npm run admin:criar
// E-mail e senha perguntados na tela, ou lidos de ADMIN_EMAIL e ADMIN_PASSWORD.
executar(async (prisma) => {
  if (process.argv.length > 2) {
    throw new Error("Este comando nao aceita argumentos: eles ficam no historico do terminal.");
  }

  const email = emailSchema.safeParse(process.env.ADMIN_EMAIL || (await perguntar("E-mail: ")));
  if (!email.success) throw new Error(email.error.issues[0].message);

  const existente = "Ja existe uma conta com este e-mail. Nada foi alterado.";
  if (await prisma.usuario.findUnique({ where: { email: email.data }, select: { id: true } })) {
    throw new Error(existente);
  }

  const senha = senhaDeAdminSchema.safeParse(await lerSenha());
  if (!senha.success) throw new Error(senha.error.issues[0].message);

  try {
    await prisma.usuario.create({
      data: {
        email: email.data,
        senhaHash: await hash(senha.data, 12),
        tipoPerfil: TipoPerfil.ADMIN,
      },
      select: { id: true },
    });
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
      throw new Error(existente);
    }
    throw erro;
  }
  console.log("Administrador criado.");
});
