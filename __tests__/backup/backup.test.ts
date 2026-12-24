import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { descreverBanco } from "@/scripts/backup/ambiente";
import { listarArquivos, type ArquivoRemoto } from "@/scripts/backup/arquivos";
import { comparar, resumir, type CopiaBanco } from "@/scripts/backup/banco";
import { cifrar, decifrar, lerChave } from "@/scripts/backup/cifra";

describe("cifra da cópia de segurança", () => {
  const chave = randomBytes(32);
  const conteudo = Buffer.from("conteúdo de teste".repeat(50), "utf8");

  it("abre com a mesma chave e não deixa o conteúdo legível no arquivo", () => {
    const arquivo = cifrar(conteudo, chave);
    expect(arquivo.includes(Buffer.from("teste"))).toBe(false);
    expect(decifrar(arquivo, chave).equals(conteudo)).toBe(true);
  });

  it("gera arquivos diferentes para o mesmo conteúdo", () => {
    expect(cifrar(conteudo, chave).equals(cifrar(conteudo, chave))).toBe(false);
  });

  it("falha com a chave errada", () => {
    expect(() => decifrar(cifrar(conteudo, chave), randomBytes(32))).toThrow(/chave errada/);
  });

  it("falha se um byte do arquivo mudar, em qualquer região", () => {
    const original = cifrar(conteudo, chave);
    for (const posicao of [8, 20, original.length - 1]) {
      const alterado = Buffer.from(original);
      alterado[posicao] ^= 1;
      expect(() => decifrar(alterado, chave)).toThrow(/arquivo alterado/);
    }
    expect(() => decifrar(original.subarray(0, -1), chave)).toThrow(/arquivo alterado/);
  });

  it("recusa arquivo que não é cópia", () => {
    expect(() => decifrar(Buffer.from("qualquer coisa".repeat(10)), chave)).toThrow(/nao e uma copia/);
  });

  it("só aceita chave de 32 bytes em base64", () => {
    expect(lerChave(chave.toString("base64")).equals(chave)).toBe(true);
    for (const invalida of [undefined, "", "senha-simples", randomBytes(16).toString("base64")]) {
      expect(() => lerChave(invalida)).toThrow(/BACKUP_ENCRYPTION_KEY/);
    }
  });
});

describe("comparação de totais", () => {
  const banco = (tabelas: Record<string, string[]>): CopiaBanco => ({
    versaoPostgres: "17",
    migrations: [],
    sequencias: [],
    tabelas: Object.entries(tabelas).map(([nome, linhas]) => ({
      nome,
      colunas: ["id"],
      total: linhas.length,
      resumo: resumir(linhas),
      linhas,
    })),
  });

  it("ignora a ordem das linhas", () => {
    expect(comparar(banco({ A: ["1", "2"] }), banco({ A: ["2", "1"] }))).toEqual([
      { tabela: "A", naCopia: 2, noBanco: 2, mesmoConteudo: true },
    ]);
  });

  it("acusa total, conteúdo e tabela diferentes", () => {
    const diferencas = comparar(
      banco({ A: ["1"], B: ["1"], C: [] }),
      banco({ A: ["1", "2"], B: ["9"] }),
    );
    expect(diferencas.map((d) => d.mesmoConteudo)).toEqual([false, false, false]);
    expect(diferencas[2]).toMatchObject({ tabela: "C", naCopia: 0, noBanco: null });
  });
});

describe("lista de arquivos", () => {
  const arquivo = (n: number): ArquivoRemoto => ({
    key: `k${n}`,
    name: `n${n}`,
    customId: null,
    size: n,
    uploadedAt: n,
    status: "Uploaded",
  });

  it("percorre todas as páginas sem repetir arquivo", async () => {
    const listarPagina = vi
      .fn()
      .mockResolvedValueOnce({ files: [arquivo(1), arquivo(2)], hasMore: true })
      .mockResolvedValueOnce({ files: [arquivo(2), arquivo(3)], hasMore: false });
    expect((await listarArquivos(listarPagina)).map((a) => a.key)).toEqual(["k1", "k2", "k3"]);
    expect(listarPagina.mock.calls.map(([o]) => o.offset)).toEqual([0, 500]);
  });

  it("falha em vez de devolver lista incompleta", async () => {
    const listarPagina = vi.fn().mockResolvedValue({ files: [], hasMore: true });
    await expect(listarArquivos(listarPagina)).rejects.toThrow(/pagina vazia/);
  });
});

describe("ambiente dos scripts", () => {
  it("ignora variável que aparece depois do início, como a do .env que o Prisma carrega", async () => {
    vi.resetModules();
    vi.stubEnv("DATABASE_URL", undefined);
    const { exigirVariavel } = await import("@/scripts/backup/ambiente");
    vi.stubEnv("DATABASE_URL", "postgresql://outro/banco");
    expect(() => exigirVariavel("DATABASE_URL")).toThrow(/Defina DATABASE_URL/);
    vi.unstubAllEnvs();
  });

  // Importar o Prisma antes desfaria a proteção acima.
  it.each(["host", "criar", "restaurar", "conferir"])("%s.ts importa o ambiente primeiro", (nome) => {
    const codigo = readFileSync(join(__dirname, "..", "..", "scripts", "backup", `${nome}.ts`), "utf8");
    expect(codigo).toMatch(/^import \{[^}]+\} from "\.\/ambiente";/);
  });

  it("nunca mostra usuário nem senha do banco", () => {
    expect(descreverBanco("postgresql://usuario:segredo@host:5432/base?sslmode=require")).toBe(
      "host:5432/base",
    );
  });

  it.each([
    "postgresql://usuario:12/segredo@host/base",
    "postgresql://usuario:12#segredo@host/base",
    "postgresql://usuario:12?segredo@host/base",
    "postgresql://usuario:a@segredo/b@host/base",
    "postgresql://usuario:a@segredo/b?c@host/base",
    "postgresql://usuario:a@segredo/b#c@host/base",
    "postgresql://usuario:a@segredo@host/base",
    "postgresql://usuario:segredo/x@host/base",
    "postgresql://host/base",
    "postgresql://usuario:segredo@host",
    "usuario:segredo@host/base",
    "mysql://usuario:segredo@host/base",
    "segredo",
    "postgresql://usuario:x@host/base?host=segredo",
    "postgresql://usuario:x@host/base?sslmode=require&port=1&schema=segredo",
    "postgresql://usuario:x@host/base?segredo",
  ])("recusa endereço ambíguo sem repetir nada dele: %s", (url) => {
    let mensagem = "";
    try {
      mensagem = `ACEITOU ${descreverBanco(url)}`;
    } catch (erro) {
      mensagem = (erro as Error).message;
    }
    expect(mensagem).toMatch(/^Endereco do banco invalido/);
    expect(mensagem).not.toContain("segredo");
  });

  it("aceita os parâmetros usados com o Neon", () => {
    expect(
      descreverBanco(
        "postgresql://usuario:x@host/base?sslmode=require&channel_binding=require&connect_timeout=15&pgbouncer=true",
      ),
    ).toBe("host/base");
  });

  it("aceita senha com caracteres especiais escapados", () => {
    expect(descreverBanco("postgresql://usuario:a%40b%2Fc@host/base")).toBe("host/base");
  });
});
