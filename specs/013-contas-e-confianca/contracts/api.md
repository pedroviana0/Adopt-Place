# Contratos da spec 013

Fonte comum de `backend` e `frontend`. Erros no formato atual: `{ "error": { "code", "message", "fieldErrors"? } }`.

## Fatia A

### A1. Banco
- `Usuario`: `emailConfirmadoEm DateTime?`, `versaoSessao Int @default(0)`.
- `TokenConta`: `usuarioId`, `tipo` (`CONFIRMAR_EMAIL` | `REDEFINIR_SENHA`), `tokenHash` único, `expiraEm`, `usadoEm?`, `criadoEm`.
- `AceiteLegal`: `usuarioId`, `documento` (`TERMOS` | `PRIVACIDADE` | `MAIORIDADE`), `versao`, `aceitoEm`. Único por usuário, documento e versão.
- `Organizacao`: `cnpj` passa a aceitar nulo; `responsavelCpf String? @unique`; `instagram String?`.

### A2. Versões e aceite
- `GET /api/legal/versoes` → 200 `{ "termos": "x", "privacidade": "x" }`. Pública.
- `POST /api/legal/aceites` `{ versaoTermos, versaoPrivacidade, aceitaTermos: true, cientePrivacidade: true, maiorDeIdade: true }` → 200. Versão diferente da atual: 409 `TERMS_OUTDATED`.

### A3. `POST /api/cadastro/[tipo]`
- Campos novos nos três: `aceitaTermos`, `cientePrivacidade`, `maiorDeIdade` (só `true` passa), `versaoTermos`, `versaoPrivacidade`.
- Organização: `semCnpj` (padrão `false`). `false`: `cnpj` obrigatório, `responsavelCpf` recusado. `true`: `responsavelCpf` e `instagram` obrigatórios, `cnpj` recusado.
- CPF de responsável repetido: 409 `CPF_ALREADY_EXISTS`, campo `responsavelCpf`. Conta e aceites na mesma transação.
- Versão diferente da atual: 409 `TERMS_OUTDATED`, igual a A2. Nada é gravado.
- Resposta 201 sem mudança. O e-mail de confirmação sai depois da resposta.

### A4. `GET /api/session`
`user` ganha `emailConfirmado: boolean` e `aceitePendente: boolean`. Para administrador, `aceitePendente` é sempre `false`.

### A5. Conta
| Rota | Entrada | Resposta |
|---|---|---|
| `POST /api/conta/confirmar-email` | `{ token }`, sem login | 200; inválido, vencido ou usado: 400 `TOKEN_INVALID` |
| `POST /api/conta/reenviar-confirmacao` | logado | 202; acima de 3 por hora: 429 `TOO_MANY_REQUESTS`; já confirmado: 409 `ALREADY_CONFIRMED` |
| `POST /api/conta/esqueci-senha` | `{ email }` | **sempre** 202 com o mesmo corpo, também acima do limite. O trabalho roda depois da resposta |
| `POST /api/conta/redefinir-senha` | `{ token, password }` | 200; 400 `TOKEN_INVALID`. Confirma também o e-mail |
| `POST /api/conta/trocar-senha` | `{ senhaAtual, novaSenha }`, logado | 200; 400 `WRONG_PASSWORD`. Mesmo limite de tentativas do login: 429 `TOO_MANY_REQUESTS`. A pessoa entra de novo |

- Prazos: confirmação 24 horas, senha 1 hora. Token novo invalida os anteriores do mesmo tipo.
- Links: `/confirmar-email#token=…` e `/redefinir-senha#token=…`. O token vai depois do `#`, que não chega a log nem a `Referer`.
- A base do link vem de variável (`APP_URL`), nunca do cabeçalho `Host`.
- Administrador troca a senha por `/esqueci-senha`; não ganha tela de perfil nesta fatia.

### A5b. `GET` e `PATCH /api/perfil`
- **E-mail diferente do atual** (três perfis): exige `senhaAtual`; ausente ou errada, 400 `WRONG_PASSWORD`, com o limite de A5.
  A troca zera `emailConfirmadoEm`, invalida os tokens abertos e envia a confirmação ao endereço novo. O endereço antigo recebe
  um aviso da troca, sem o endereço novo. E-mail igual ao atual não pede senha.
- **Organização, leitura**: `cnpj` pode ser `null`; entram `responsavelCpf` e `instagram`. O CPF só aparece aqui, para a própria conta.
- **Organização, edição**: `instagram` é editável. `cnpj` pode ser informado uma vez, quando for `null`; repetido, 409
  `CNPJ_ALREADY_EXISTS`; já preenchido, é recusado. `responsavelCpf` não se edita. Incluir o CNPJ mantém o CPF gravado.

### A6. Travas
Publicar animal (transição para `DISPONIVEL`) e `POST /api/solicitacoes`: 403 `EMAIL_NOT_CONFIRMED` ou 403 `TERMS_PENDING`. Vale na rota e na action.

### A7. Páginas (frontend)
`/confirmar-email`, `/esqueci-senha`, `/redefinir-senha`, `/termos`, `/privacidade`, `/quem-somos`, faixa "confirme seu e-mail" com reenvio, tela de aceite pendente.

### A8. Variáveis
| Nome | Onde | Uso |
|---|---|---|
| `RESEND_API_KEY`, `EMAIL_REMETENTE` | backend | envio real |
| `APP_URL` | backend | base dos links |
| `EMAIL_SOCIOS` | backend | lista separada por vírgula; usada na fatia C |

## Fatia B

### B1. Banco
- `SolicitacaoAdocao`: `decididaEm?`, `orientacaoConfirmadaEm?`, `documentoConferidoEm?`, `contratoAssinadoEm?`, `conferidoPorUsuarioId?`. Pedidos antigos já decididos recebem `decididaEm = dataAtualizacao`.
- `Animal`: `idadeMinimaConfirmadaEm?`.

### B2. Dados do adotante para o responsável
Regra única, usada no detalhe do pedido e no perfil restrito. Com vários pedidos, vale o de maior acesso.

| Pedido | `acesso` | O que vem |
|---|---|---|
| `EM_ANALISE` | `ANALISE` | nome, telefone, cidade, UF, triagem |
| `APROVADA`, `CONCLUIDA` | `COMPLETO` | o mesmo, mais endereço e CEP |
| `RECUSADA` há até 90 dias | `REDUZIDO` | nome, cidade, UF, triagem sem saúde (`planoEmGravidez`, `alergicosNaCasa`, detalhe) |
| `RECUSADA` há mais de 90 dias | `EXPIRADO` | nome, cidade, UF; `triagem: null` |

Campo fora do nível vem `null`. Administrador e o próprio adotante continuam com acesso completo
(`acesso: "COMPLETO"`).

Formato, sem mudar o que já existe:
- **Detalhe do pedido:** `request.adotante` continua plano e ganha `acesso`, `endereco` e `cep`. `telefone`, `endereco`, `cep` e os campos da triagem são `null` fora do nível. Em `EXPIRADO`, todos os campos da triagem vêm `null`.
- **Perfil restrito:** `profile.acesso` ao lado de `access: "RESTRICTED"`. `enderecoAnalise` é `null` fora de `COMPLETO`, e `triagem` é `null` em `EXPIRADO`. O perfil não ganha telefone.
- A tela decide o aviso por `acesso`, nunca pelo `null`: campo não respondido também é `null`.
- O servidor busca no banco só os campos do nível, em vez de buscar tudo e apagar depois. O prazo de 90 dias conta de `decididaEm`.

### B3. Outras mudanças
- `POST /api/solicitacoes`: `{ animalId, orientacaoConfirmada: true }`; sem ela, 400.
- Concluir (rota atual de `solicitacoes/gerenciadas/[id]`): exige `documentoConferido: true` e `contratoAssinado: true`; sem elas, 400.
- Publicar animal: `idadeMinimaConfirmada: true` na primeira vez; sem ela, 409 `MIN_AGE_CONFIRMATION_REQUIRED`. O DTO de gestão traz `idadeMinimaConfirmada`. Vale para as espécies de `CANONICAL_SPECIES_NAMES` ("Cachorro" e "Gato"), comparadas pelo nome no banco, nunca pelo que o navegador envia. A tela mostra a confirmação sempre que receber esse código.
- `GET /api/perfis/adotante/[id]` público: `nome` é o primeiro nome.
- Responsável desativado: animal responde 404; pedido novo, 409 `ANIMAL_UNAVAILABLE`; favorito some da lista e volta com a reativação. O adotante com pedido em andamento continua vendo o próprio pedido.

## Fatia C

### C1. Banco
- `Denuncia`: `protocolo` único e impossível de adivinhar, `alvoTipo` (`ANIMAL` | `FOTO` | `PERFIL_ORGANIZACAO` | `PERFIL_ACOLHEDOR` | `CONVERSA`), `alvoId`, `motivo`, `texto`, `denuncianteNome`, `denuncianteEmail`, `denuncianteUsuarioId?`, `status` (`ABERTA` | `ACEITA` | `NEGADA` | `CONTESTADA`), `venceEm`, `decididaEm?`, `decisaoMotivo?`, `decididaPorUsuarioId?`, `marcadaMaFe`, `criadaEm`.
- `Animal.ocultoEm?`, `FotoAnimal.ocultaEm?`, `Organizacao.fotoOcultaEm?`, `AcolhedorIndependente.fotoOcultaEm?`.
- `Usuario.desativadoEm?`, `Usuario.desativadoMotivo?`.
- `FotoAnimal.chaveArquivo?`, `Organizacao.fotoChave?`, `AcolhedorIndependente.fotoChave?`.
- `ExclusaoArquivo`: `chave` única, `tentativas`, `ultimaTentativaEm?`, `criadaEm`.
- `RegistroAdocao`: `animalNome`, `adotanteNome`, `adotanteTelefone`, `adotadoEm`, `organizacaoId?`, `acolhedorId?`, `criadoEm`. Sem vínculo com a conta excluída.
- `ContaExcluida`: `usuarioId` único e `excluidaEm`. Serve para refazer exclusões depois de restaurar uma cópia.

### C2. Denúncia
- `POST /api/denuncias` `{ alvoTipo, alvoId, motivo, texto, nome, email }` → 201 `{ protocolo, venceEm }`. Logado: nome e e-mail vêm da conta.
- `GET /api/denuncias/[protocolo]` → 200 `{ status, motivo, criadaEm, venceEm, decisaoMotivo }`. Sem dados do alvo nem do denunciante.
- `POST /api/denuncias/[protocolo]/contestacao` → decisão contestada volta para a fila.
- Limite: 5 por hora por e-mail, 429. `IMAGEM_INTIMA` e `ABUSO_MENOR` nunca são bloqueados.

| Motivo | Prazo | Esconde na hora |
|---|---|---|
| `IMAGEM_INTIMA` | 2 horas | sim |
| `ABUSO_MENOR` | imediato (vence em 2 horas) | sim |
| `VIOLENCIA_MULHER` | 6 horas | não |
| `GOLPE`, `MAUS_TRATOS` | 24 horas | não |
| `CONTA_FALSA`, `MENOR_DE_IDADE`, `COBRANCA`, `ANIMAL_SILVESTRE`, `APARECO_NA_FOTO`, `OUTRO` | 2 dias úteis | não |

### C3. Administração
- `GET /api/admin/denuncias?status=`; `PATCH /api/admin/denuncias/[id]` `{ decisao: "ACEITA" | "NEGADA", motivo, ocultarConteudo?, maFe? }`.
- `GET /api/admin/usuarios/[id]`: dados de RF-24. `PATCH`: `{ ativo, motivo }`; `motivo` obrigatório ao desativar.

### C4. Conta
- `POST /api/conta/exclusao` `{ senha }` → 200. Organização ou acolhedor com animais: 409 `MANUAL_DELETION_REQUIRED`, com o canal de contato.
- `GET /api/conta/dados` → JSON para baixar, `private, no-store`.
- `GET /api/adocoes/registros` → registros mínimos do próprio responsável.
