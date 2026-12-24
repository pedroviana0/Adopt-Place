import { TipoPerfil } from "@prisma/client";
import type { Session } from "next-auth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/saude/documentos/[id]/arquivo/route";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const documentId = "cm00000000000000000012001";
const organizacaoId = "cm00000000000000000012002";
const acolhedorId = "cm00000000000000000012003";
const storageUrl = "https://app123.ufs.sh/f/chave-do-arquivo";

const fetchMock = vi.fn();

function signIn(tipoPerfil: TipoPerfil = TipoPerfil.ORGANIZACAO, ativo = true) {
  vi.mocked(getServerSession).mockResolvedValue({
    expires: "2099-01-01T00:00:00.000Z",
    user: { id: "user-1", tipoPerfil, ativo: true },
  } as unknown as Session);
  vi.mocked(prisma.usuario.findUnique).mockResolvedValue({
    ativo,
    tipoPerfil,
    organizacao: tipoPerfil === TipoPerfil.ORGANIZACAO ? { id: organizacaoId } : null,
    acolhedor: tipoPerfil === TipoPerfil.ACOLHEDOR ? { id: acolhedorId } : null,
  } as never);
}

function storedDocument(overrides: Record<string, unknown> = {}) {
  vi.mocked(prisma.documentoSaude.findFirst).mockResolvedValue({
    nomeArquivo: "hemograma.pdf",
    mimeType: "application/pdf",
    urlArquivo: storageUrl,
    ...overrides,
  } as never);
}

const open = (id = documentId) =>
  GET(new Request(`http://localhost/api/saude/documentos/${id}/arquivo`), {
    params: Promise.resolve({ id }),
  });

async function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  const body = await response.json();
  expect(body.error.code).toBe(code);
  expect(body.error.message).toEqual(expect.any(String));
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(JSON.stringify(body)).not.toMatch(/ufs\.sh|utfs\.io/);
  return body;
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/saude/documentos/[id]/arquivo: acesso", () => {
  it("responde 401 sem sessao, sem consultar o documento", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);
    await expectError(await open(), 401, "UNAUTHENTICATED");
    expect(prisma.documentoSaude.findFirst).not.toHaveBeenCalled();
  });

  it("responde 403 quando a conta foi desativada depois do login", async () => {
    signIn(TipoPerfil.ORGANIZACAO, false);
    await expectError(await open(), 403, "INACTIVE_ACCOUNT");
    expect(prisma.documentoSaude.findFirst).not.toHaveBeenCalled();
  });

  it.each([TipoPerfil.ADOTANTE, TipoPerfil.ADMIN])("responde 403 para %s", async (perfil) => {
    signIn(perfil);
    await expectError(await open(), 403, "FORBIDDEN");
    expect(prisma.documentoSaude.findFirst).not.toHaveBeenCalled();
  });

  it("responde 400 para id invalido", async () => {
    signIn();
    await expectError(await open("x"), 400, "VALIDATION_ERROR");
  });

  it.each([
    [TipoPerfil.ORGANIZACAO, { organizacaoId }],
    [TipoPerfil.ACOLHEDOR, { acolhedorId }],
  ])("busca so documento de animal do proprio %s e responde 404 no resto", async (perfil, dono) => {
    signIn(perfil);
    vi.mocked(prisma.documentoSaude.findFirst).mockResolvedValue(null);
    await expectError(await open(), 404, "NOT_FOUND");
    // Inexistente e alheio caem na mesma consulta: a resposta nao tem como diferir.
    expect(vi.mocked(prisma.documentoSaude.findFirst).mock.calls[0]?.[0]?.where).toEqual({
      id: documentId,
      animal: dono,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("GET /api/saude/documentos/[id]/arquivo: entrega", () => {
  it("repassa o corpo em streaming com os cabecalhos do contrato", async () => {
    signIn();
    storedDocument();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const upstream = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    });
    fetchMock.mockResolvedValue(
      new Response(upstream, { headers: { "content-type": "text/html", "set-cookie": "a=b" } }),
    );

    // A resposta chega antes de o armazenamento terminar de enviar.
    const response = await open();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toMatch(/^inline; filename="hemograma\.pdf"/);
    expect(response.headers.get("set-cookie")).toBeNull();

    controller.enqueue(new TextEncoder().encode("%PDF-"));
    controller.enqueue(new TextEncoder().encode("fim"));
    controller.close();
    expect(await response.text()).toBe("%PDF-fim");
    expect(fetchMock.mock.calls[0]?.[0].toString()).toBe(storageUrl);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ redirect: "manual", cache: "no-store" });
  });

  it("escapa o nome do arquivo no cabecalho", async () => {
    signIn();
    storedDocument({ nomeArquivo: 'laudo "ção"\r\nX-Injetado: 1;.pdf' });
    fetchMock.mockResolvedValue(new Response("ok"));

    const response = await open();
    const header = response.headers.get("content-disposition") ?? "";
    expect(response.status).toBe(200);
    expect(response.headers.get("x-injetado")).toBeNull();
    expect(header).toMatch(/^inline; filename="[\x20-\x21\x23-\x5b\x5d-\x7e]*"; filename\*=UTF-8''[\w!#$&+.^`|~%-]+$/);
    expect(header).toContain("%C3%A7%C3%A3o");
  });

  it.each(["text/html", "image/svg+xml", "application/octet-stream"])(
    "tipo %s e baixado como binario, nunca aberto no site",
    async (mimeType) => {
      signIn();
      storedDocument({ mimeType });
      fetchMock.mockResolvedValue(new Response("ok"));

      const response = await open();
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/octet-stream");
      expect(response.headers.get("content-disposition")).toMatch(/^attachment; /);
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    },
  );

  it.each([
    "http://app123.ufs.sh/f/x",
    "https://files.example/x.pdf",
    "https://ufs.sh.evil.example/f/x",
    "https://evilufs.sh/f/x",
    "https://user:senha@app123.ufs.sh/f/x",
    "https://app123.ufs.sh:8443/f/x",
    "https://127.0.0.1/f/x",
    "nao-e-url",
  ])("nao busca endereco fora do UploadThing: %s", async (urlArquivo) => {
    signIn();
    storedDocument({ urlArquivo });
    await expectError(await open(), 502, "STORAGE_ERROR");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("nao segue redirecionamento para outro host", async () => {
    signIn();
    storedDocument();
    fetchMock.mockResolvedValue(
      new Response(null, { status: 302, headers: { location: "https://outro.example/x" } }),
    );
    await expectError(await open(), 502, "STORAGE_ERROR");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("segue redirecionamento dentro do UploadThing, com limite", async () => {
    signIn();
    storedDocument({ urlArquivo: "https://utfs.io/f/x" });
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: storageUrl } }))
      .mockResolvedValueOnce(new Response("ok"));
    expect((await open()).status).toBe(200);

    fetchMock.mockReset();
    fetchMock.mockImplementation(async () =>
      new Response(null, { status: 302, headers: { location: storageUrl } }),
    );
    await expectError(await open(), 502, "STORAGE_ERROR");
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it("responde 502 quando o armazenamento falha ou nao responde", async () => {
    signIn();
    storedDocument();
    fetchMock.mockResolvedValueOnce(new Response("erro interno do provedor", { status: 500 }));
    await expectError(await open(), 502, "STORAGE_ERROR");
    fetchMock.mockResolvedValueOnce(new Response("nao existe", { status: 404 }));
    await expectError(await open(), 502, "STORAGE_ERROR");
    fetchMock.mockRejectedValueOnce(new TypeError(`fetch failed: ${storageUrl}`));
    await expectError(await open(), 502, "STORAGE_ERROR");

    expect(console.error).toHaveBeenCalledTimes(3);
    const logged = vi.mocked(console.error).mock.calls.flat().map(String).join(" ");
    expect(logged).not.toMatch(/ufs\.sh|utfs\.io|chave-do-arquivo/);
  });

  // Como o fetch real: fica pendente ate o sinal abortar.
  const waitForAbort = (_url: URL, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    });

  it("desiste em 15 segundos quando o armazenamento nao comeca a responder", async () => {
    vi.useFakeTimers();
    try {
      signIn();
      storedDocument();
      fetchMock.mockImplementation(waitForAbort);
      let settled = false;
      const pending = open().finally(() => {
        settled = true;
      });

      await vi.advanceTimersByTimeAsync(14_000);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(settled).toBe(true);
      await expectError(await pending, 502, "STORAGE_ERROR");
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancela a busca quando quem pediu fecha a pagina", async () => {
    signIn();
    storedDocument();
    fetchMock.mockImplementation(waitForAbort);
    const page = new AbortController();
    const pending = GET(
      new Request(`http://localhost/api/saude/documentos/${documentId}/arquivo`, {
        signal: page.signal,
      }),
      { params: Promise.resolve({ id: documentId }) },
    );
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());

    page.abort();
    await pending;
    expect(fetchMock.mock.calls[0]?.[1].signal.aborted).toBe(true);
  });
});
