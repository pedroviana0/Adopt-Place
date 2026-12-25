import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "frontend/src/styles.css"), "utf8");

/** Luminância relativa (WCAG) de um token `oklch(L C H)`. */
function luminancia(tema: string, token: string): number {
  const bloco = css.split(`\n${tema} {`)[1].split("\n}")[0];
  const [L, C, H] = new RegExp(`--${token}: oklch\\(([\\d. ]+)\\)`).exec(bloco)![1].split(" ").map(Number);
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const canal = (x: number) => Math.min(1, Math.max(0, x));
  return (
    0.2126 * canal(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
    0.7152 * canal(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
    0.0722 * canal(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  );
}

describe.each([":root", ".dark"])("contraste do vermelho no tema %s", (tema) => {
  const contraste = (x: string, y: string) => {
    const [menor, maior] = [luminancia(tema, x), luminancia(tema, y)].sort((p, q) => p - q);
    return (maior + 0.05) / (menor + 0.05);
  };

  it.each(["background", "card", "popover", "muted", "secondary"])("texto de erro sobre %s", (fundo) => {
    expect(contraste("destructive-text", fundo)).toBeGreaterThanOrEqual(4.5);
  });

  it("texto do botão de excluir", () => {
    expect(contraste("destructive-foreground", "destructive")).toBeGreaterThanOrEqual(4.5);
  });
});
