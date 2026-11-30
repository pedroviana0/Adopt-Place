# Revisão de segurança · AdoptPlace (reta final do TCC)

Data: 29/11/2026. Banca: 02/12/2026. Escopo: revisão estática do código do repositório `pedroviana0/Adopt-Place` (backend Next.js, API, Prisma, NextAuth; frontend Vite). Sem teste contra alvo ao vivo. Objetivo: que uma tentativa de acesso ou inspeção pelo navegador, na banca, seja negada.

## Resumo

O sistema está **bem construído** do ponto de vista de segurança. A autorização é consistente, não há segredo no git, não há SQL cru, e os dados públicos são escolhidos campo a campo. Foram achados dois pontos de endurecimento, nenhum deles crítico, e os dois já têm correção nesta branch (`security/hardening-banca`).

## O que já estava certo (mostrar na banca como validado)

| Ponto | Evidência |
|---|---|
| Autorização em profundidade | mutação de animal confere o dono dentro da action (`ownsAnimal`), não só na rota. Trocar o id de outro dono dá 403 |
| Sem IDOR | rotas `gerenciados`, `saude`, `lares-temporarios` passam pelo contexto do responsável e checam posse no banco |
| Senha com bcrypt | `lib/auth-credentials.ts` usa `compare` do bcryptjs; o hash nunca sai em resposta |
| Sem SQL cru | nenhum `$queryRaw`/`$executeRaw`; só Prisma tipado, sem injeção |
| Sem mass assignment | todo corpo passa por schema Zod `.strict()`; campos como `ativo` e `status` não entram por request solto |
| Sem segredo no git | só `.env.example`; `.gitignore` cobre `.env` e `.env.*` |
| Dados públicos sem PII | `/api/animais/[id]`, `/api/metrics` e perfis públicos usam `select` explícito; não expõem contato, e-mail, CPF nem coordenada |
| Upload validado | `lib/upload-router.ts` confere sessão, conta ativa, perfil, tipo de imagem, extensão e tamanho (4 MB), e o dono do animal |
| Sessão própria só | `/api/session` devolve apenas os dados do próprio usuário logado |
| Sem log sensível | nenhum `console.log` de senha, token, hash ou e-mail |

## Achados e correções

### SEC-01 · Faltam cabeçalhos de segurança (gravidade média, alta visibilidade)
O `next.config.ts` estava vazio. Sem `X-Frame-Options`/CSP, a página pode ser aberta dentro de um `<iframe>` de outro site (clickjacking); sem `X-Content-Type-Options`, o navegador adivinha o tipo do conteúdo. É o primeiro ponto que um avaliador vê pelo inspetor (aba Network, cabeçalhos da resposta).

**Correção (feita):** `next.config.ts` passa a enviar, em toda rota, `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` e `Strict-Transport-Security`. Teste em `__tests__/next-config.test.ts`.

**Como provar na banca:** abra o inspetor, aba Network, clique na requisição da página e mostre os cabeçalhos. Ou tente embutir o site num `<iframe>`: o navegador recusa.

### SEC-02 · Login revela quais e-mails existem (gravidade baixa a média)
Em `authorizeCredentials`, quando o e-mail não existia, a função retornava sem chamar o bcrypt; quando existia, chamava (operação lenta). Essa diferença de tempo deixa alguém descobrir quais e-mails estão cadastrados (enumeração de usuário). A conta inativa também respondia com mensagem distinta.

**Correção (feita):** a comparação bcrypt roda sempre, contra um hash descartável quando o e-mail não existe. O tempo de resposta fica igual ao de uma senha errada de conta real. Teste novo em `__tests__/actions/auth-credentials.test.ts`.

**Fica anotado (decisão de produto, não mexi):** a conta inativa ainda responde com mensagem própria (`INACTIVE_ACCOUNT_MESSAGE`), o que confirma que aquele e-mail existe. É uma escolha de UX. Se quiserem fechar também isso, troquem por uma mensagem genérica de "e-mail ou senha inválidos".

## Recomendações sem correção automática (avaliar depois da banca)

1. **Limite de tentativas de login (rate limit).** Hoje nada trava força bruta de senha. Para a banca, o risco é baixo (ambiente controlado). Depois, um limite por IP e por e-mail resolve.
2. **CSP completa.** A CSP atual só trava o `frame-ancestors`. Uma política de `script-src`/`style-src` fecharia XSS, mas precisa de ajuste fino com o Next e o uploadthing para não quebrar a tela. Fica para depois do TCC.

## O que roda para validar

```powershell
npm install
npx tsc --noEmit
npm test
```

Os testes `SEC-01` e `SEC-02` passam junto com a suíte existente.
