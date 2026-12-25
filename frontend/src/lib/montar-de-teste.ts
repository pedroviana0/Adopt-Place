// Apoio dos testes de tela em __tests__/frontend; o site não importa este arquivo.
// Fica aqui para importar React, router e query pelo nome público e receber as mesmas
// cópias que as telas usam. Monta com o React do navegador sobre um DOM mínimo, para ver
// a tela mudar depois de montada; clique, foco e medidas não funcionam nele.
import { createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";

class No extends EventTarget {
  filhos: No[] = [];
  parentNode: No | null = null;
  atributos = new Map<string, string>();
  style = { setProperty() {}, removeProperty() {} };
  namespaceURI = "http://www.w3.org/1999/xhtml";
  constructor(
    readonly nodeType: number,
    readonly nodeName: string,
    public nodeValue = "",
  ) {
    super();
  }
  get tagName() {
    return this.nodeName;
  }
  get ownerDocument() {
    return documento;
  }
  get firstChild(): No | null {
    return this.filhos[0] ?? null;
  }
  get lastChild(): No | null {
    return this.filhos.at(-1) ?? null;
  }
  get nextSibling(): No | null {
    const irmaos = this.parentNode?.filhos ?? [];
    return irmaos[irmaos.indexOf(this) + 1] ?? null;
  }
  get textContent(): string {
    return this.nodeType === 1 ? this.filhos.map((f) => f.textContent).join("") : this.nodeValue;
  }
  set textContent(texto: string) {
    this.filhos = texto ? [new No(3, "#text", texto)] : [];
  }
  insertBefore(filho: No, antes: No | null) {
    filho.parentNode?.removeChild(filho);
    this.filhos.splice(antes ? this.filhos.indexOf(antes) : this.filhos.length, 0, filho);
    filho.parentNode = this;
    return filho;
  }
  appendChild(filho: No) {
    return this.insertBefore(filho, null);
  }
  removeChild(filho: No) {
    this.filhos = this.filhos.filter((f) => f !== filho);
    filho.parentNode = null;
    return filho;
  }
  setAttribute(nome: string, valor: unknown) {
    this.atributos.set(nome, String(valor));
  }
  getAttribute(nome: string) {
    return this.atributos.get(nome) ?? null;
  }
  removeAttribute(nome: string) {
    this.atributos.delete(nome);
  }
}

const documento = Object.assign(new No(9, "#document"), {
  visibilityState: "visible",
  activeElement: null,
  defaultView: null as unknown,
  createElement: (nome: string) => new No(1, nome.toUpperCase()),
  createElementNS: (_: string, nome: string) => new No(1, nome),
  createTextNode: (texto: string) => new No(3, "#text", texto),
  createComment: (texto: string) => new No(8, "#comment", texto),
});

/** O que o teste liga em `window` e `document` antes de montar. */
export function navegadorMinimo() {
  const janela = Object.assign(new EventTarget(), {
    document: documento,
    location: { origin: "http://localhost", href: "http://localhost/" },
    HTMLIFrameElement: class {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    scrollTo() {},
  });
  documento.defaultView = janela;
  return { window: janela, document: documento, self: globalThis, scrollTo() {} };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Props = Record<string, any>;
/** As propriedades que o React deu ao elemento: o DOM mínimo não dispara eventos por elas. */
const propsDe = (no: No): Props => {
  const chave = Object.keys(no).find((k) => k.startsWith("__reactProps"));
  return chave ? (no as unknown as Record<string, Props>)[chave] : {};
};
const todos = (no: No): No[] => [no, ...no.filhos.flatMap(todos)];

/** Monta uma tela no endereço dado e devolve o texto que está nela a cada momento. */
export async function montar(component: ComponentType, path: string, url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const raiz = createRootRoute();
  const router = createRouter({
    routeTree: raiz.addChildren([
      createRoute({ path, component, getParentRoute: () => raiz } as never),
    ]),
    history: createMemoryHistory({ initialEntries: [url] }),
    isServer: false,
  });
  await router.load();
  const caixa = new No(1, "DIV");
  const root = createRoot(caixa as unknown as HTMLElement);
  root.render(createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })));
  const desmontar = async () => {
    root.unmount();
    // O React termina a limpeza logo depois, e ainda procura por window.
    await new Promise((pronto) => setTimeout(pronto, 20));
  };
  /** Preenche os campos pelo nome e envia o formulário da tela. */
  const enviar = async (valores: Record<string, string>) => {
    const nos = todos(caixa);
    for (const [name, value] of Object.entries(valores)) {
      const campo = nos.find((n) => n.nodeName === "INPUT" && propsDe(n).name === name)!;
      await propsDe(campo).onChange({ type: "change", target: { name, value } });
    }
    const form = nos.find((n) => n.nodeName === "FORM")!;
    await propsDe(form).onSubmit({ preventDefault() {}, persist() {} });
  };
  return { client, router, enviar, texto: () => caixa.textContent, desmontar };
}
