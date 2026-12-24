# AdoptPlace — Harness do Projeto (contexto canônico p/ IA)

> **Este é o arquivo-fonte de contexto do projeto.** Leia-o inteiro antes de qualquer tarefa.
> Ele define o produto, a arquitetura, as fronteiras de escopo e os guardrails que a IA
> deve respeitar. Substitui o modelo de governança antigo (`ARTHUR-CONTEXT.md`, histórico).
> _Atualizado: 2026-12-24._

---

## 1. O produto

**AdoptPlace** conecta animais resgatados a famílias que querem adotar, a partir da região de
**Volta Redonda/RJ**. Três públicos: **adotantes**, **ONGs/organizações** e **acolhedores
independentes**. Funções prontas: vitrine pública, Feels, cadastro e triagem do adotante, favoritos,
solicitações, gestão de animais, central de saúde, documentos, lar temporário, painel, perfis
públicos e chat.

Nasceu como **TCC (IFRJ Pinheiral, 2026)**, apresentado em 02/12/2026. Desde então é um **produto
real**: o trabalho atual prepara o sistema para as primeiras ONGs e para dados de pessoas de verdade.

---

## 2. Papel, dono e governança

- **Sócios:** Pedro (`pedroviana0`, dono do repositório e quem dirige este ciclo) e Arthur
  (`thurreis7`). A IA atua em frontend, backend e infraestrutura.
- **Pedro não programa.** Explique decisões técnicas em linguagem simples.
- **Fluxo: branch + PR**, nunca commit direto na `main`. **Todo merge na `main` publica o site**, por
  isso cada merge depende do ok do Pedro no chat.
  - **Por que PR:** com commit direto, a `main` já ficou quebrada no meio de uma feature. Entre
    `5917f28` e `ff4a13a`, o backend recusava `cidade`/`estado` e os formulários ainda os enviavam.
    Cada metade estava correta sozinha; o que quebra é a fronteira.
  - **Granularidade:** PR pequeno, um assunto. Commits pequenos.
- **Ações em produção, contas, gastos e segredos** exigem ok do Pedro. Logins e pagamentos são dele.
  Segredo nunca aparece em conversa, log ou arquivo rastreado.
- **O repositório é público.** Não registre aqui falha ainda aberta, dado de ONG nem assunto comercial.
- **Autoria:** trailer `Co-Authored-By` da IA que escreveu o commit.

---

## 3. Arquitetura

Dois apps no mesmo repositório, com fronteira clara:

| Camada | Onde | Stack |
|---|---|---|
| **Backend** | `app/api/**`, `lib/` (queries/schemas Zod), `prisma/` | Next.js App Router, NextAuth, uploadthing, Prisma/PostgreSQL |
| **Frontend** | `frontend/` (app próprio, `package.json` próprio) | Vite + TanStack Start (SSR via nitro, preset **vercel**), Tailwind v4, shadcn |

- **Contrato entre eles:** o frontend chama `/api/*`; em dev, `frontend/vite.config.ts` faz
  **proxy** de `/api` → `http://localhost:3000` (backend), pra cookie de auth ficar first-party.
- **O backend é a fonte da verdade dos contratos.** Antes de consumir um endpoint no frontend,
  leia o `route.ts` + schema/queries reais em `lib/`. Nunca inventar endpoint/campo/enum.
- **`legacy/`** = frontend antigo. **Não usar, não editar.**
- **Decisão registrada:** manter o split e **manter o Prisma** (é só o ORM; não é o que gera
  custo). Convergir num app só está fora do ciclo atual.

---

## 4. Mapa de pastas (e o que NÃO tocar)

```
app/                 Backend Next.js (rotas de API, páginas legadas do backend)
  api/**             Endpoints — fonte da verdade dos contratos
lib/                 Queries, schemas (Zod), auth, integrações            [backend]
prisma/              schema.prisma (23 models), migrations, data/municipios.csv [backend]
__tests__/           Testes de backend (Vitest, mockam o Prisma)          [backend]
frontend/            App de UI (Vite + TanStack Start)
  src/routes/        Rotas/páginas (file-based). routeTree.gen.ts é GERADO
  src/components/ui/ Componentes shadcn (button, input, glass-card, …)
  src/components/app/ Componentes de produto (Navbar, cards, mensagens…)
  src/lib/data/      Camada que fala com /api (sessao, animais, favoritos…)
  src/styles.css     Tokens de tema (Teal & Amber) + @font-face
  public/fonts/      Fontes self-hospedadas (Inter, Poppins)
specs/               Uma pasta por feature (001–012)
  README.md          ÍNDICE das specs + regra de continuidade + modelo de ENTREGA
  00N-*/spec.md      O que se quer e por quê (promessa)
  00N-*/ENTREGA.md   O que foi entregue, o que não foi, decisões e armadilhas (fato)
CLAUDE.md            ESTE arquivo (harness canônico)
```

**Nunca editar sem pedido explícito:** `legacy/`, `frontend/src/routeTree.gen.ts` (gerado),
arquivos `.env` / segredos, migrations já aplicadas.

---

## 5. Portão de qualidade (OBRIGATÓRIO antes de todo commit)

Na raiz, `npx tsc --noEmit` e `npm test`. Em `frontend/`:

```bash
cd frontend
npx tsc --noEmit          # type-check — precisa passar
npm run build             # build — precisa passar
```

- **`routeTree.gen.ts`:** se o build regenerar **e você NÃO adicionou rota nova**, **reverter**
  (`git checkout -- frontend/src/routeTree.gen.ts`). Se **adicionou** rota, **commitar** o arquivo.
- **ESLint/CRLF:** o `eslint` local acusa `Delete ␍` em quase todo arquivo por causa do
  `core.autocrlf=true` (Windows). É artefato do working tree — o conteúdo versionado é LF/limpo.
  Não "consertar" isso em massa; focar só em erros reais de código.
- Backend: testes com `npm test`. O Vitest simula o Prisma, com uma exceção:
  `__tests__/seed/organization-search-seed.test.ts` consulta o banco da `DATABASE_URL`.

---

## 6. Dados & Prisma

- PostgreSQL via Prisma (`DATABASE_URL`). Provider-agnóstico: funciona com qualquer Postgres.
- **Host recomendado (custo zero):** **Neon** — grátis e **acorda sozinho** ao conectar (evita o
  problema do Supabase free, que **pausa após ~7 dias** parado e exige despausar no painel).
- Migrar host = trocar `DATABASE_URL` (sem mexer em código).
- **Nunca** rodar seed/reset/migration destrutivo contra o banco de produção. Dados de teste só
  em banco de desenvolvimento com dados fictícios. O branch `dev` do Neon é cópia da produção: não serve
  para teste, seed nem reset.

---

## 7. Deploy

Runbook em `DEPLOY.md`. A `main` publica automaticamente na **Vercel**.

| Peça | Serviço | Observação |
|---|---|---|
| Banco | **Neon** (sa-east-1) | Postgres. Produção e desenvolvimento em bancos separados |
| Backend (Next) | **Vercel** (gru1) | API + NextAuth + Prisma |
| Frontend (Vite/TanStack) | **Vercel** (gru1, preset nitro `vercel`) | rewrite `/api/*` → backend, mesma origem |
| Arquivos | **UploadThing** | fotos e documentos |

- **Mesma origem resolve o auth:** front e back em origens diferentes quebram o cookie first-party.
  Em dev quem resolve é o proxy do Vite; em produção, o rewrite `/api`.
- **Migration antes do merge** quando o código novo lê tabela ou coluna nova.
- **Rodar local:** dois terminais, `npm run dev` (backend :3000) e `npm --prefix frontend run dev`
  (front :8080). O `.env` é git-ignored; as variáveis estão em `.env.example`.
- A spec 012 separa produção e demonstração e define as variáveis de cada ambiente.

---

## 8. Identidade visual & design

**Norte estético:** **teal & âmbar** + linguagem **"liquid glass" inspirada na Apple** —
translucidez, blur, profundidade, densidade de função com elegância. **Com disciplina:** vidro é
o acento (cards/overlays/topbar sobre imagem ou profundidade), nunca em tudo; texto sempre legível
(contraste **WCAG AA**). Direção atual = **refinar** o teal/âmbar, não repensar.

- **Cores:** tokens em `frontend/src/styles.css` (`:root` claro + `.dark`). Primária **teal**
  `oklch(0.511 0.086 186.4)`, acento **âmbar** `oklch(0.769 0.165 70.1)`; tokens semânticos
  (success/warning/info/selection), foco acessível e sombras já existem. **Usar tokens semânticos**
  (`bg-primary`, `text-accent`…), nunca cor hardcoded.
- **Tipografia:** corpo **Inter**, títulos **Poppins** (self-hospedadas em `public/fonts`).
- **Fundo de página (padrão `page-canvas`):** o fundo é **da página**, nunca por seção — aplique
  `page-canvas` no container raiz da rota e deixe as seções **transparentes, sem `border-b`**.
  Fundo por seção cria degrau/emenda entre blocos (erro corrigido em `c94e37b`).
- **Navbar:** sólida no topo, **vidro após o primeiro scroll**. O blur fica sempre aplicado e só a
  opacidade do fundo transiciona (`--navbar-glass`); animar `backdrop-filter` a partir de `none`
  trava em `blur(0px)`.
- **Alpha em cor:** o modificador `/opacidade` do Tailwind sobre token em `var()`
  (ex.: `bg-background/60`) **não emite alpha** aqui. Crie um token explícito com alpha
  (padrão dos `--canvas-wash-*` e `--navbar-glass`).
- **Componentes:** shadcn em `components/ui`. `glass-card.tsx` é a base do visual Glass (usado na
  tela de login). Acessibilidade que o projeto já tem (foco visível, skip-link) deve ser mantida.
- **Logo oficial:** wordmark **"AP"** (gato no A, cachorro no P; preto + laranja) em
  `frontend/public/logo.png` e `frontend/public/favicon.png`. Usada na navbar, rodapé e login
  (num "chip" branco arredondado, pra funcionar no claro e no escuro). Fonte da arte:
  `arthur-hideo-tcc-main/logo tcc.jpeg` (fora do repo).
- **A definir com o mantenedor:** tom em 3–5 palavras, público nº 1, voz PT-BR.

---

## 9. Fluxo por tarefa

1. Sincronizar: `git checkout main && git fetch origin && git reset --hard origin/main`.
2. **Cumprir a regra de continuidade da seção 9.2** — ler o `ENTREGA.md` da spec anterior.
3. Abrir a branch da feature (`git checkout -b 00N-nome-curto`). **Nunca trabalhar na `main`.**
4. Ler contratos reais (backend) antes de consumir no frontend.
5. Implementar (usar tokens/semântica; não mover/criar/remover função sem pedido).
6. **Portão da seção 5** (`tsc` + `npm test` no backend; `tsc` + `build` no frontend; regra do
   `routeTree`).
7. Commit **na branch** (msg convencional PT + `Co-Authored-By: Claude`), push, e PR ao fechar a
   feature. Commit direto na `main` **não é mais o fluxo** — ver seção 2.
8. Preencher o `ENTREGA.md` da spec com o que aquela fatia entregou, e registrar decisões
   relevantes na memória do projeto.

---

## 9.1 Armadilha conhecida: actions vs. rotas HTTP

`lib/actions/*.ts` (Server Actions, legado) e `app/api/**/route.ts` (o que o frontend
realmente chama) **às vezes duplicam a mesma regra**. Ex.: `POST /api/solicitacoes`
reimplementa `createAdoptionRequest` em vez de chamá-la. Ao adicionar efeito colateral
(notificação, log, etc.), **instrumente a rota HTTP** — ou os dois — e **valide E2E**;
só mexer na action pode não ter efeito nenhum em produção.

**Três caminhos gravam `Animal.status` (spec 009).** `completeAdoption` (rota de solicitações, ao
concluir a adoção), `updateAnimal` (rota de gestão: formulário e select de status) e
`updateAnimalStatus` (action sem rota HTTP hoje) levam o animal a `ADOTADO` por caminhos diferentes.
Regra que dependa do status, como zerar o lar temporário na adoção, precisa estar **nos três** (`FOSTER_RESET_ON_ADOPTION` em `lib/lar-temporario.ts`). Um quarto caminho
precisa dela também.

---

## 9.2 Regra de continuidade entre specs (OBRIGATÓRIA)

**Toda spec tem dois documentos**, em `specs/00N-nome/`:

- **`spec.md`** — o que se quer e por quê. É **promessa**.
- **`ENTREGA.md`** — o que realmente aconteceu: o que foi entregue, o que **não** foi, as decisões
  que não se reabrem, as armadilhas descobertas e onde o código vive. É **fato**.

O índice de todas as specs, com estado e links, está em **`specs/README.md`**.

### A regra

> **Antes de escrever a primeira linha de código de uma spec N, leia o `ENTREGA.md` da spec N-1.**
> Em seguida, analise o que a spec N exige e confronte com o que a anterior de fato entregou.
> **Se ainda restar dúvida sobre por que o sistema é como é, leia também o `ENTREGA.md` da N-2.**
>
> Duas para trás é o **piso, não o teto**: o que se exige de fato é **entender tudo que já foi
> entregue até o momento**. O índice em `specs/README.md` existe para tornar isso barato.

### Por que isto é restrição, e não sugestão

Cada spec desta base herdou da anterior decisões que **não estão escritas no código** e que custam
caro para redescobrir — quando não são silenciosamente revertidas por quem não sabia:

- A **005** trocou a estratégia de geolocalização inteira **depois de medir** que o pressuposto
  original era falso. Quem mexer em distância sem ler a 005 reintroduz chamada de API externa no
  caminho de leitura do feed — que é exatamente o que SC-002 daquela spec proíbe.
- A **004** abandonou o verde oliva da própria `spec.md` depois de uma reversão completa (PR #115).
  Quem ler só a spec aplica oliva num sistema teal.
- A **003** decidiu que a raiz é service-only e que `legacy/` não se toca. Quem não ler edita o
  frontend morto.
- A **001** fixou os estados canônicos e a recusa automática das demais solicitações. Quem não ler
  inventa um estado novo.

### Ordem de autoridade quando as fontes divergem

> **código real > `ENTREGA.md` > `CLAUDE.md` > `spec.md`**

O `spec.md` descreve o que se pretendia; o `ENTREGA.md` descreve o que existe. Ao encontrar
divergência, **não escolha em silêncio**: registre no `ENTREGA.md` da spec corrente e traga ao
mantenedor.

### Ao abrir uma spec nova

Criar o `ENTREGA.md` **junto com** o `spec.md`, já com estado `EM ANDAMENTO` e as ondas em aberto —
não no fim. Modelo pronto em `specs/README.md`. Preencher a cada onda concluída, com o hash do
commit: **sem hash não é registro, é lembrança.**

---

## 10. Estado atual (handoff) — atualizado 2026-12-24

**Specs 001 a 012 mergeadas** (a 012 até o PR #158); TCC apresentado em 02/12/2026.

> **Em andamento:** spec **013**, contas e confiança.
>
> **Última entrega:** spec **012** (segurança e ambientes), código em produção desde 2026-12-24. Sessão só por
> `getServerSession`, `/api` encaminhada por `BACKEND_ORIGIN`, seed com três travas e CI em todo PR.
> Falta criar a produção separada da demonstração. Ver `specs/012-seguranca-e-ambientes/ENTREGA.md`.
>
> **Entrega anterior:** spec **011** (reforma visual do painel `/dashboard`), PR #139, mergeado em
> 2026-10-17 (`2f0b35a`) depois da homologação H1–H12 no branch Neon `dev`. Sem migration.
> Só frontend: view-model em `frontend/src/lib/dashboard-visual.ts`, seções em
> `frontend/src/components/app/dashboard/`, cor de estado por `tone.ts` (classes por extenso) e os pares
> `--primary-muted`, `--destructive-muted`, `--brand-muted`. Ver `specs/011-reforma-visual-painel/ENTREGA.md`.
>
> **Entrega anterior:** spec **009** (lar temporário e status sem `RESGATADO`), PR #137, virada em
> produção em 2026-10-17 (migration antes do merge). Ver `specs/009-lar-temporario-status/ENTREGA.md`.
>
> **Entrega anterior:** spec **010** (fuso horário), PR #135, homologada. Toda data que sai de input
> ou vai para a tela no frontend passa por `frontend/src/lib/date.ts` (fuso `America/Sao_Paulo`);
> não use `toISOString().slice`, `new Date("AAAA-MM-DD")` nem `toLocaleDateString` sem `timeZone`.
> "Atrasado" na Central de Saúde é contado por **dia** (spec 002, reafirmado na 010).
>
> **Entrega anterior:** branch **`008-correcoes-upload-triagem`**. Catálogo de gestão completo,
> contratos de erro de upload e confirmação de veracidade da triagem estão concluídos. Para os
> uploads funcionarem no deploy, ainda é necessário substituir `UPLOADTHING_TOKEN` no backend da
> Vercel pelo token V7 completo e redeployar; o diagnóstico está em
> `specs/008-correcoes-upload-triagem/ENTREGA.md`.

### O que existe e funciona
- **Jornada de adoção completa:** vitrine pública (filtros + paginação), cadastro (3 tipos),
  login/sessão, triagem, favoritos, solicitação + acompanhamento, chat pós-aprovação.
- **Gestão:** CRUD de animais + fotos + relacionamentos, Central de Saúde (agenda/cuidados/
  registros/alertas), documentos internos, dashboard operacional, análise/decisão de solicitações,
  admin de contas.
- **Adoções concluídas:** `/dashboard/adotados` (fecha US6/FR-048-050).
- **Notificações in-app:** model `Notificacao`, `GET/POST /api/notificacoes`, sino na navbar.
  Eventos: solicitação recebida (responsável), aprovada/recusada e adoção concluída (adotante).
- **Identidade:** teal + âmbar-de-marca (`--brand` = laranja da logo), Inter/Poppins/Fredoka
  self-hospedadas, logo oficial (navbar/rodapé/login/favicon), login e navbar em Glass,
  home com hero estilo landing que **cabe na viewport**, fundo contínuo `page-canvas`.
- **Feels — descoberta por swipe (spec 005, concluída):** `/feels`, exclusiva de adotante.
  Curtir grava favorito e **não** abre solicitação nem notifica ninguém; pular vive em
  `sessionStorage` e some ao fechar a aba. Ordena por distância real; raio opcional de
  25/50/100/200 km, padrão **qualquer distância**. O feed nomeia as cidades alcançadas.
  Cartão com carrossel (arraste vertical, duplo clique, espaço, ↑ ↓, botões) e setas ← →
  decidindo sem exigir clique antes. Componente base em `components/ui/tinder-like-swipe.tsx`.
- **Localização por município:** model `Municipio` com os 5.571 municípios do IBGE e centroide
  (`prisma/data/municipios.csv`, seed idempotente à parte do `clearTestData`). **A coordenada de
  todo mundo vem do centroide do município.** O provedor de CEP (`lib/cep/`) serve só para validar
  o CEP e devolver o código IBGE — ver seção 11.
- **Cadastro por CEP:** cidade e UF são **derivadas pelo servidor**, não digitadas. Cadastro e
  perfil aceitam `cep` (+ `municipioId` só quando o provedor está fora do ar).
- **Regra de publicação:** animal só vai para `DISPONIVEL` com **no mínimo 2 fotos**. Imposta na
  transição, e a exclusão de foto é barrada enquanto o animal está anunciado.
- **Status sem `RESGATADO` (spec 009):** `StatusAnimal` = `EM_CUIDADOS`, `DISPONIVEL`,
  `EM_PROCESSO_ADOCAO`, `ADOTADO`. `EM_CUIDADOS` significa **"não anunciado"** (fora da vitrine), e
  é o default. A migration converte `RESGATADO` → `EM_CUIDADOS`.
- **Lar temporário (spec 009):** model `LarTemporario` + `Animal.situacaoLT`/`larTemporarioId`,
  aba `/dashboard/lares-temporarios`, badges e cards no painel. **LT existe só na gestão da ONG:**
  nenhuma query pública ou de adotante seleciona LT ou tratamento (garantido por
  `__tests__/queries/lt-privacy.test.ts`); acolhedor não usa LT; `ADOTADO` zera o LT.
  "Em tratamento" = cuidado `PENDENTE` originado de `MEDICAMENTO_TRATAMENTO`, regra única em
  `inTreatmentWhere`.
- **Migration antes do merge (spec 009):** a 009 traz migration que remove valor de enum. Na
  virada, `migrate deploy` e `scripts/verify-009-migration.ts` rodam na produção **antes** do merge
  do PR (`specs/009-lar-temporario-status/quickstart.md` §4). Com deploy automático a partir da
  `main`, a ordem inversa põe no ar código que lê colunas que ainda não existem.

### Ambiente (roda sem Docker)
Banco **Neon** (nuvem) — hoje com **7 contas de teste e 36 animais** DISPONIVEL (o seed da 009
cria **37 animais e 2 LTs** da `organizacao.teste`, mais a Seninha em tratamento), espalhados por
Volta Redonda, Barra Mansa, Resende e Angra dos Reis (0, 8, 37 e 58 km do adotante de teste), com
2 fotos cada. Dois terminais na raiz — **PowerShell usa `;`, não `&&`**:

```
cd "…\adopt-place-git"; npm run dev                    # backend :3000
cd "…\adopt-place-git"; npm --prefix frontend run dev  # front   :8080
```

`.env` local é git-ignored. Senha: a `SEED_DEMO_PASSWORD` usada no seed; a do administrador é sorteada.
`adotante.aprovado@` · `adotante.pendente@` · `organizacao.teste@` · `organizacao.resende@` ·
`acolhedor.teste@` · `acolhedor.angra@` · `admin.teste@` (`example.com`).

> **Rodar `npm run prisma:seed` recria as contas e desloga a sessão do navegador.** Tela em
> "Carregando…" logo após um seed é isso, não defeito.
>
> **Não rode `npm run build` no frontend com o `vite dev` de pé:** o build recria `.output` embaixo
> do watcher e derruba o dev server. O mesmo vale no backend: `npm run build` e `npm run dev`
> disputam o `.next`.
>
> **Servidor duplicado é a causa raiz mais cara desta base.** Next e Vite caem em outra porta em
> silêncio quando a padrão está ocupada, e o estrago não se parece com a causa: o navegador fica na
> porta antiga servindo código velho ("minha alteração não funcionou"), o proxy do frontend aponta
> para `:3000` fixo e não encontra um backend em `:3002`, e dois processos Next escrevendo no mesmo
> `.next` corrompem o cache — deu **500 com `Unexpected end of JSON input` em `/api/animais`**, o
> endpoint público da vitrine.
>
> Por isso existe `scripts/porta-livre.mjs`, ligado como `predev` nos dois `package.json`: o
> `npm run dev` **falha alto** se a porta já estiver ocupada, em vez de subir em outra. Se aparecer
> essa mensagem, ou o servidor que você quer já está no ar, ou sobrou um processo órfão — a
> mensagem diz como encontrá-lo e encerrá-lo.
>
> **Órfãos são comuns aqui:** encerrar o terminal que iniciou o servidor nem sempre mata o processo
> filho. Ele continua segurando a porta e servindo código antigo.
>
> **Servidor de dev órfão de sessão anterior (2026-08-09).** Com `:3000`/`:8080` já ocupados, o
> Next e o Vite **não falham**: sobem em `:3002`/`:8081` e avisam só numa linha do log. Dois
> `next dev` no mesmo `.next` corrompem o manifesto e a API passa a devolver **500** com
> `SyntaxError: Unexpected end of JSON input` em `loadManifest` — parece defeito de código, e não
> é. Cura: matar os `node.exe` cujo command line aponta para `adopt-place-git`, apagar `.next`,
> subir o backend, **esperar ele responder** e só então subir o frontend. Receita em
> `specs/006-perfis-publicos/HANDOFF.md`, §8.

### Próximo passo combinado

1. **Spec 012:** separar produção e demonstração (`DEPLOY.md`).
2. **Spec 013:** contas e confiança (em andamento).

### Lacunas conhecidas (abertas por decisão ou por fazer)
- Homologação manual da feature 004: teclado, zoom 200%, contraste AA.
- `fotoUrl` de organização/acolhedor ainda não existe no schema; a **spec 006 reverte** essa
  decisão, porque o perfil público precisa de imagem.
- Papel errado: resolvido em `/feels` (explica em vez de redirecionar); **as demais rotas seguem
  com o defeito F3 da ROUTES-01**.
- SSR real de sessão e chat em tempo real: **fora de escopo** por decisão (chat usa polling).
- Precisão de rua (Nominatim) fora de escopo: dentro de uma mesma cidade todos os animais ficam
  equidistantes. Ver seção 11.
- **PR #116 foi fechado** (era obsoleto, substituído pelo #117). Conferido em 2026-08-09.
- **Busca sem acento não sai de graça:** o `mode: "insensitive"` do Prisma resolve caixa e só
  caixa. Medido no Neon: `nome contains "sao paulo"` devolve **0**, `nomeNormalizado contains
  "sao paulo"` devolve **4**. Vale para qualquer busca textual futura, não só a da 006.

---

## 11. Armadilha conhecida: a API de CEP não é fonte de coordenada

Medido em 2026-08-08, antes de construir a localização. **As APIs de CEP gratuitas não
geocodificam endereço.** Quatro CEPs de zonas opostas de São Paulo — Bela Vista, Santana, Capão
Redondo e Itaquera, separados por dezenas de quilômetros — devolvem a coordenada **idêntica**
`-23.5475, -46.63611`. O mesmo entre bairros de Volta Redonda. O campo `location` da BrasilAPI é o
centroide do município.

O centroide da nossa tabela diverge do que a API devolve em **0,5 a 1,9 km**, medido em cinco
cidades de portes diferentes — ruído diante de raios de 25 km ou mais.

**Consequência de desenho, que não deve ser revertida sem nova medição:**

- A coordenada vem **sempre** de `Municipio`, offline. Nenhum caminho de leitura chama serviço
  externo, e o custo de API por swipe é zero.
- O provedor de CEP existe para **validar o CEP, preencher o endereço e devolver o código IBGE**,
  que é a chave de junção com a tabela.
- A interface `lib/cep/provider.ts` tem duas implementações reais porque as semânticas de erro são
  **opostas**: BrasilAPI responde **404** para CEP inexistente, ViaCEP responde **HTTP 200** com
  `{"erro":"true"}` no corpo. Tratar só o status faria CEP digitado errado virar "serviço fora do
  ar" — que pede a ação contrária.
- Precisão de rua exigiria Nominatim (política de uso restritiva) ou provedor pago. Fora de escopo.
  Enquanto for assim, **animais da mesma cidade ficam equidistantes**.

### Corolário para dados de teste

Se todos os responsáveis estiverem na mesma cidade, **todos os cartões mostram a mesma distância** e
a ordenação some da tela. O seed espalha os responsáveis de propósito. Pelo mesmo motivo, ao gerar
dados de teste, mantenha **espécie, sexo e cidade em ciclos que não se alinham** — com períodos
alinhados, uma cidade acaba só com machos, ou só com gatos, e o filtro parece quebrado.
