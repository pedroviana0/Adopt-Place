import { afterEach, describe, expect, it, vi } from "vitest";

// No desenho pelo servidor a sessão nunca é conhecida; aqui, já se sabe que não há ninguém.
vi.mock("../../frontend/src/lib/data/hooks", async (importar) => ({
  ...(await importar<object>()),
  useSessaoConhecida: () => true,
}));

import { ConfirmacoesDaConclusao } from "../../frontend/src/components/app/ConcluirAdocao";
import { DadosDoAdotante } from "../../frontend/src/components/app/DadosDoAdotante";
import { OrientacaoAdocao } from "../../frontend/src/components/app/PedirAdocao";
import { pedeIdadeMinima } from "../../frontend/src/lib/animal-taxonomy";
import {
  concluirAdocao,
  criarSolicitacao,
  decidirSolicitacao,
  type AcessoAdotante,
} from "../../frontend/src/lib/data/solicitacoes";
import { renderComponente, renderRota } from "../../frontend/src/lib/render-de-teste";
import { Route as PerfilAdotante } from "../../frontend/src/routes/adotantes.$adotanteId";

afterEach(() => vi.unstubAllGlobals());

const texto = (html: string) =>
  html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const nada = () => undefined;

describe("pedir adoção", () => {
  it("mostra os sete pontos, com a confirmação desmarcada e o envio travado", async () => {
    const html = await renderComponente(OrientacaoAdocao, {
      enviando: false,
      onEnviando: nada,
      onEnviar: async () => undefined,
      onFechar: nada,
    });
    for (const ponto of [
      "Tempo de vida",
      "Porte",
      "Custos",
      "Vacina",
      "Castração",
      "Microchip",
      "A adoção é gratuita",
    ]) {
      expect(html).toContain(`>${ponto}</dt>`);
    }
    expect(html).toContain('aria-checked="false"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Enviar pedido/);
  });
});

describe("corpo dos pedidos", () => {
  it("pedir e concluir levam as confirmações do contrato", async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    await criarSolicitacao("a1");
    await concluirAdocao("s1");
    const enviados = fetch.mock.calls.map(([url, init]) => [url, JSON.parse(String(init.body))]);
    expect(enviados).toEqual([
      ["/api/solicitacoes", { animalId: "a1", orientacaoConfirmada: true }],
      [
        "/api/solicitacoes/gerenciadas/s1",
        { documentoConferido: true, contratoAssinado: true },
      ],
    ]);
  });
});

describe("desfazer aprovação", () => {
  it("manda a decisão do contrato, com a observação só se houver", async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    await decidirSolicitacao("s1", "DESFAZER_APROVACAO");
    await decidirSolicitacao("s1", "DESFAZER_APROVACAO", "A família mudou de cidade.");
    expect(fetch.mock.calls.map(([, init]) => [init.method, JSON.parse(String(init.body))])).toEqual([
      ["PATCH", { decision: "DESFAZER_APROVACAO" }],
      ["PATCH", { decision: "DESFAZER_APROVACAO", observacoes: "A família mudou de cidade." }],
    ]);
  });
});

describe("concluir adoção", () => {
  it("pede as duas confirmações, sem campo de arquivo", async () => {
    const html = await renderComponente(ConfirmacoesDaConclusao, {
      documento: false,
      contrato: false,
      onDocumento: nada,
      onContrato: nada,
    });
    expect(html.match(/role="checkbox"/g)).toHaveLength(2);
    expect(html).not.toContain('aria-checked="true"');
    expect(html).not.toContain('type="file"');
    expect(texto(html)).toContain("não recebe cópia do documento");
  });
});

describe("dados do adotante por nível de acesso", () => {
  const base = {
    id: "x",
    nomeCompleto: "Pessoa de Teste",
    cidade: "Volta Redonda",
    estado: "RJ",
    triagemConcluida: true,
    motivoAdocao: "Companhia",
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const desenhar = async (acesso: AcessoAdotante, extra: any = {}) => {
    const adotante = { ...base, telefone: null, endereco: null, cep: null, ...extra };
    return texto(await renderComponente(DadosDoAdotante, { acesso, adotante, endereco: adotante }));
  };

  it("em análise: contato e triagem, e quando o endereço aparece", async () => {
    const t = await desenhar("ANALISE", { telefone: "24999991234" });
    expect(t).toContain("O endereço aparece depois da aprovação");
    expect(t).toContain("24999991234");
    expect(t).toContain("Companhia");
  });

  it("completo: endereço, e nenhum aviso, mesmo com resposta em branco", async () => {
    const t = await desenhar("COMPLETO", {
      telefone: "24999991234",
      endereco: "Rua de Teste, 1",
      cep: "27200-000",
      planoEmGravidez: null,
    });
    expect(t).toContain("Rua de Teste, 1");
    expect(t).toContain("Plano em caso de gravidez —");
    expect(t).not.toMatch(/ocultada|não está mais disponível|depois da aprovação/);
  });

  it("reduzido: explica a falta e não mostra saúde como resposta em branco", async () => {
    const t = await desenhar("REDUZIDO");
    expect(t).toContain("porque o pedido foi recusado");
    expect(t).toContain("Companhia");
    expect(t).not.toMatch(/Telefone —|gravidez|alérgico/);
  });

  it("expirado: só a explicação, sem dizer que a triagem não foi feita", async () => {
    const t = await desenhar("EXPIRADO", { triagemConcluida: false, motivoAdocao: null });
    expect(t).toContain("mais de 90 dias");
    expect(t).not.toMatch(/não concluiu a triagem|Compromissos/);
  });
});

describe("perfil do adotante", () => {
  const perfil = (dados: () => Promise<unknown>) =>
    renderRota(
      PerfilAdotante,
      "/adotantes/$adotanteId",
      "/adotantes/x",
      ["perfil-adotante", "x", null],
      dados,
    ).then(texto);
  const publico = { id: "x", nome: "Pessoa", municipio: "Resende", uf: "RJ", triagemConcluida: true };

  it("público mostra só o que o servidor mandou", async () => {
    const t = await perfil(async () => ({ access: "PUBLIC", ...publico }));
    expect(t).toContain("Só o básico é público");
    expect(t).toContain("Resende/RJ");
  });

  it("restrito e expirado, com triagem e endereço nulos, não quebra", async () => {
    const t = await perfil(async () => ({
      access: "RESTRICTED",
      acesso: "EXPIRADO",
      ...publico,
      enderecoAnalise: null,
      triagem: null,
    }));
    expect(t).toContain("A triagem não está mais disponível");
  });

  it("separa perfil inexistente de falha do servidor", async () => {
    const erro = (code: string) => async () => {
      throw Object.assign(new Error("Falha de teste"), { code });
    };
    expect(await perfil(erro("NOT_FOUND"))).toContain("Perfil não encontrado");
    expect(await perfil(erro("INTERNAL"))).toContain("Falha de teste");
  });
});

it("idade mínima vale para cachorro e gato", () => {
  const especies = ["Cachorro", "Gato", "Coelho"].map((nome) => ({ id: nome, nome, racas: [] }));
  expect(["Cachorro", "Gato", "Coelho", ""].map((id) => pedeIdadeMinima(especies, id))).toEqual([
    true,
    true,
    false,
    false,
  ]);
});
