import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Spec 012 (RF-11): de quanto em quanto tempo cada tela consulta o servidor.
describe("intervalos de consulta", () => {
  it.each([
    ["components/app/Navbar.tsx", "60_000"],
    ["components/app/NotificationBell.tsx", "60_000"],
    ["routes/_authenticated.dashboard.tsx", "60_000"],
    ["components/app/messages/ConversationDetailPage.tsx", "15_000"],
  ])("%s consulta a cada %s ms", (arquivo, intervalo) => {
    const codigo = readFileSync(`frontend/src/${arquivo}`, "utf8");
    const usados = [...codigo.matchAll(/refetchInterval: ([\d_]+)/g)].map(([, valor]) => valor);
    expect(usados).toEqual([intervalo]);
  });
});
