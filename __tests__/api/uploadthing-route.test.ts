import { expect, it, vi } from "vitest";

const createRouteHandler = vi.hoisted(() => vi.fn((_options: unknown) => ({ GET: vi.fn(), POST: vi.fn() })));

vi.mock("uploadthing/next", async (importActual) => ({
  ...(await importActual<typeof import("uploadthing/next")>()),
  createRouteHandler,
}));

it("nao deixa o pacote registrar no log a URL assinada de cada envio", async () => {
  await import("@/app/api/uploadthing/route");
  expect(createRouteHandler).toHaveBeenCalledWith(
    expect.objectContaining({ config: { logLevel: "Warning" } }),
  );
}, 30_000);
