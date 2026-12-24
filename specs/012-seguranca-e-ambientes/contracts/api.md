# Contratos da spec 012

Fonte comum para `backend`, `frontend` e `infra`. Mudou aqui, avise os três.

## 1. `GET /api/saude/documentos/[id]/arquivo` (nova)

| Situação | Resposta |
|---|---|
| Sem sessão | 401 `UNAUTHENTICATED` |
| Conta desativada | 403 `INACTIVE_ACCOUNT` |
| Perfil que não é organização nem acolhedor | 403 `FORBIDDEN` |
| Id inválido | 400 `VALIDATION_ERROR` |
| Documento inexistente **ou de outro responsável** | 404 `NOT_FOUND` (não revela que existe) |
| Armazenamento fora do ar | 502 `STORAGE_ERROR` |
| Certo | 200, corpo em streaming |

- Erros no formato atual de `responsibleApiError`: `{ "error": { "code", "message" } }`.
- Cabeçalhos do 200: `Content-Type` do registro e `Content-Disposition: inline` para PDF e imagens
  da lista aceita no envio. Outro tipo sai como `application/octet-stream` e `attachment`: é baixado,
  nunca aberto no site. Nome do arquivo escapado, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.
- O corpo é repassado em streaming, sem juntar o arquivo na memória. Na Vercel, o limite de 4,5 MB
  vale para resposta sem streaming, e o documento vai até 10 MB.
- O servidor só busca o endereço gravado no banco, e só se o host for do UploadThing.

## 2. `openHref` nos documentos

Listagem e detalhe passam a devolver `openHref: "/api/saude/documentos/{id}/arquivo"`. O campo
continua com o mesmo nome e tipo. `urlArquivo` e `chaveArquivo` não saem em resposta nenhuma, nem no
retorno do upload `healthDocument`.

## 3. `GET /api/animais/[id]`

- `EM_CUIDADOS`: 404 `NOT_FOUND`, igual a animal inexistente.
- `relacionados` não inclui animal `EM_CUIDADOS`.
- Demais status: sem mudança no formato.

## 4. Login

- A resposta ao bloqueio é **igual** à de credencial inválida. O frontend não muda.
- Por e-mail: 8 falhas em 15 minutos. Por IP: 50 falhas em 15 minutos.
- A chave é gravada com HMAC, nunca o e-mail ou o IP em claro. Registros vencidos são apagados.
- O incremento é atômico no banco. Login certo limpa a contagem do e-mail, não a do IP.
- **A conferir antes de ligar o limite por IP:** o que `x-forwarded-for` traz quando a chamada passa
  pelo rewrite do frontend. A documentação da Vercel diz que o cabeçalho é sobrescrito quando
  há proxy na frente e não trata do nosso caso. Se vier o IP do proxy, todos dividiriam a mesma
  contagem. Sem IP confiável, vale só o limite por e-mail.

## 5. Variáveis de ambiente

| Nome | Onde | Uso |
|---|---|---|
| `BACKEND_ORIGIN` | build do frontend | origem do backend, `https://`, sem barra no fim. Obrigatória |
| `VITE_MODO_DEMO` | build do frontend, só na demo | `true` liga a lista de contas e a faixa |
| `VITE_DEMO_PASSWORD` | build do frontend, só na demo | senha das contas de demonstração |
| `SEED_DEMO_PASSWORD` | quem roda o seed | obrigatória, mínimo de 12 caracteres |
| `PERMITIR_SEED_DEMO` | quem roda o seed | precisa ser `true` |
| `SEED_APAGAR_CADASTROS` | quem roda o seed | só quando a demo tem usuários fora de `@example.com`: o servidor e o banco exatos, como o seed mostra ao recusar |

A senha da conta de administrador da demo é sorteada pelo seed e não é exibida.

## 6. Marca de demo

Model `ConfiguracaoAmbiente` (`id` fixo `"ambiente"`, `demo Boolean @default(false)`). A linha não é
criada por migration. Só o script `marcar-banco-demo` a cria, e ele recusa banco que já tenha
usuários com e-mail fora de `@example.com`. O seed conta esses usuários de novo a cada execução: a marca
diz o que o banco era, e a contagem diz o que ele é agora.
