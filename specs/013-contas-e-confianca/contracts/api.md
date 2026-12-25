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
| `POST /api/conta/confirmar-email` | `{ token }`, sem login | 200; inválido, vencido, substituído ou de e-mail já trocado: 400 `TOKEN_INVALID`. O mesmo link, repetido dentro do prazo, responde 200 sem mudar nada |
| `POST /api/conta/reenviar-confirmacao` | logado | 202 só depois que o provedor aceitou o e-mail; falha no envio: 503 `EMAIL_UNAVAILABLE`, sem contar no limite; acima de 3 por hora: 429 `TOO_MANY_REQUESTS`; já confirmado: 409 `ALREADY_CONFIRMED` |
| `POST /api/conta/esqueci-senha` | `{ email }` | **sempre** 202 com o mesmo corpo, também acima do limite. O trabalho roda depois da resposta |
| `POST /api/conta/redefinir-senha` | `{ token, password }` | 200; 400 `TOKEN_INVALID`. Confirma também o e-mail |
| `POST /api/conta/trocar-senha` | `{ senhaAtual, novaSenha }`, logado | 200; 400 `WRONG_PASSWORD`. Mesmo limite de tentativas do login: 429 `TOO_MANY_REQUESTS`. A pessoa entra de novo |

- Prazos: confirmação 24 horas, senha 1 hora. Token novo invalida os anteriores do mesmo tipo.
- Links: `/confirmar-email#token=…` e `/redefinir-senha#token=…`. O token vai depois do `#`, que não chega a log nem a `Referer`.
- A base do link vem de variável (`APP_URL`), nunca do cabeçalho `Host`.
- Administrador troca a senha por `/esqueci-senha`; não ganha tela de perfil nesta fatia. A senha dele tem 12 caracteres ou mais, também em `trocar-senha`.
- **Limites de envio**, contados no banco e guardados com HMAC:
  - confirmação: 3 por hora por conta e por destino. A chave do destino ignora maiúsculas e o que vem depois de `+`; o endereço gravado na conta não muda;
  - senha: 3 por hora pelo **endereço exato** da conta, contados só depois de achar a conta. Pedido para endereço sem conta não gasta limite de ninguém: senão, um anônimo bloquearia a recuperação de outra pessoa;
  - aviso de troca de e-mail ao endereço antigo: só o limite por conta;
  - geral por dia: `EMAIL_LIMITE_DIARIO` (padrão 100), com 30% reservados à redefinição de senha e ao aviso de troca de e-mail, que o cadastro e a confirmação não podem usar. O dia vira à meia-noite UTC, como a cota do Resend;
  - por IP, com `LOGIN_IP_HEADER` configurada: cadastro, 10 por hora, 429; `esqueci-senha`, 10 por hora, mantendo o 202. A variável é **condição para abrir o cadastro ao público**, depois de provado qual cabeçalho traz o IP do visitante.
  - Demonstração e site de teste ficam sem `RESEND_API_KEY`, ou com conta própria: a cota é por conta do Resend.
  - Acima do limite de destino ou do geral, o cadastro e a troca de e-mail continuam funcionando, sem envio, e o reenvio responde 429 ou 503.
- Trocar o e-mail só grava se a senha conferida ainda for a atual; senão, 400 `WRONG_PASSWORD`.
- Cadastro e troca de e-mail não dependem do envio: se ele falhar, a conta fica criada ou o e-mail trocado, e a pessoa usa o reenvio.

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
- `Denuncia`: `protocolo` único e impossível de adivinhar, `alvoTipo` (`ANIMAL` | `FOTO` | `PERFIL_ORGANIZACAO` | `PERFIL_ACOLHEDOR` | `CONVERSA`), `alvoId`, `motivo`, `texto`, `denuncianteNome`, `denuncianteEmail`, `denuncianteUsuarioId?`, `status` (`ABERTA` | `ACEITA` | `NEGADA` | `CONTESTADA`), `venceEm`, `decididaEm?`, `decisaoMotivo?`, `decididaPorUsuarioId?`, `marcadaMaFe`, `criadaEm`, `protocoloDefesa?` (único, código próprio do denunciado), `contestacaoTexto?`, `contestadaEm?`.
- `Animal.ocultoEm?`, `FotoAnimal.ocultaEm?`, `Organizacao.fotoOcultaEm?`, `AcolhedorIndependente.fotoOcultaEm?`.
- `Usuario.desativadoEm?`, `Usuario.desativadoMotivo?`.
- `FotoAnimal.chaveArquivo?`, `Organizacao.fotoChave?`, `AcolhedorIndependente.fotoChave?`.
- `ExclusaoArquivo`: `chave` única, `tentativas`, `ultimaTentativaEm?`, `criadaEm`.
- `RegistroAdocao`, criado só na exclusão da conta de quem adotou, na mesma transação: `animalNome`, `adotanteNome`, `adotanteTelefone`, `adotadoEm`, `organizacaoId?`, `acolhedorId?`, `criadoEm`. Sem vínculo com a conta excluída.
- `ContaExcluida`: `usuarioId` único e `excluidaEm`. Serve para refazer exclusões depois de restaurar uma cópia.

### C2. Denúncia
- `POST /api/denuncias` `{ alvoTipo, alvoId, motivo, texto, nome, email }` → 201 `{ protocolo, venceEm }`. Logado: nome e e-mail vêm da conta.
- `GET /api/denuncias/[protocolo]` → 200 `{ status, motivo, criadaEm, venceEm, decisaoMotivo }`. Sem dados do alvo nem do denunciante.
- `texto` é obrigatório, até 2000 caracteres. Alvo inexistente ou código desconhecido: 404 `NOT_FOUND`. Alvo `CONVERSA`: só quem participa dela, logado; para os demais, 404.
- **Dois códigos:** quem denuncia recebe `protocolo`; o denunciado recebe `protocoloDefesa`, no aviso da decisão. As duas rotas abaixo aceitam qualquer um, e o servidor sabe quem é pelo código. A resposta do `GET` ganha `podeContestar`. Nada na resposta ao denunciado indica quem denunciou, nem traz o `texto` da denúncia.
- `POST /api/denuncias/[protocolo]/contestacao` `{ texto }` → 200 e status `CONTESTADA`, com novo `venceEm`: 24 horas em `VIOLENCIA_MULHER`, e o prazo do motivo nos demais. Contesta quem perdeu: o denunciado em `ACEITA`, quem denunciou em `NEGADA`. Uma vez por denúncia; fora disso, 409 `CONTESTATION_NOT_ALLOWED`. Enquanto isso, vale o que foi decidido.
- Limite: 5 por hora por e-mail, 429. `IMAGEM_INTIMA` e `ABUSO_MENOR` nunca são bloqueados.

| Motivo | Prazo | Esconde na hora |
|---|---|---|
| `IMAGEM_INTIMA` | 2 horas | sim |
| `ABUSO_MENOR` | imediato (vence em 2 horas) | sim |
| `VIOLENCIA_MULHER` | 6 horas | não |
| `GOLPE`, `MAUS_TRATOS` | 24 horas | não |
| `CONTA_FALSA`, `MENOR_DE_IDADE`, `COBRANCA`, `ANIMAL_SILVESTRE`, `APARECO_NA_FOTO`, `OUTRO` | 2 dias úteis | não |

### C3. Administração
- `GET /api/admin/denuncias?status=`; `PATCH /api/admin/denuncias/[id]` `{ decisao: "ACEITA" | "NEGADA", motivo, ocultarConteudo?, maFe? }`. `ocultarConteudo` é obrigatório em `ACEITA`, e `maFe` em `NEGADA`.
- `NEGADA`, ou `ACEITA` com `ocultarConteudo: false`, devolve ao ar o que esta denúncia escondeu, salvo se outra denúncia, aberta ou aceita, também esconder. Em `IMAGEM_INTIMA` e `ABUSO_MENOR`, `ACEITA` exige `ocultarConteudo: true`; senão, 400.
- `GET` da fila → `{ denuncias: [{ id, protocolo, motivo, texto, status, criadaEm, venceEm, decididaEm, decisaoMotivo, marcadaMaFe, denuncianteNome, denuncianteEmail, contestacaoTexto, alvoTipo, alvo: { nome, href, fotoUrl, oculto, usuarioId } }] }`, por `venceEm`. `alvo` é `null` se já foi apagado. Respostas do admin: `private, no-store`.
- Na tela, a foto de `IMAGEM_INTIMA` e `ABUSO_MENOR` só carrega depois de um clique que avisa do conteúdo, sem opção de baixar.
- `GET /api/admin/usuarios/[id]` → `{ user: { id, email, tipoPerfil, ativo, criadoEm, desativadoEm, desativadoMotivo, nome, cnpj, cpf, instagram, cidade, estado, animais: [{ id, nome, status }], denuncias: [{ id, protocolo, motivo, status, criadaEm }] } }`. `cpf` é `null` quando há CNPJ. Telefone, endereço e triagem não vêm. `PATCH`: `{ ativo, motivo }`; `motivo` obrigatório ao desativar.

### C4. Conta
- `POST /api/conta/exclusao` `{ senha }` → 200; senha errada, 400 `WRONG_PASSWORD`. Organização ou acolhedor com animais, ou conta com denúncia em análise: 409 `MANUAL_DELETION_REQUIRED`, com o canal de contato. A mensagem é a mesma nos dois casos e não menciona denúncia.
- **O que some:** acesso, dados pessoais, triagem, favoritos, avisos, pedidos e conversas, também para o outro lado. **O que fica:** nome, telefone, animal e data, só com quem doou; e as denúncias feitas pela pessoa, com nome e e-mail. A tela diz as duas coisas. A tela não promete prazo.
- `GET /api/conta/dados` → JSON para baixar, `private, no-store`.
- `GET /api/adocoes/registros` → `{ registros: [{ id, animalNome, adotanteNome, adotanteTelefone, adotadoEm }] }`, do próprio responsável. Traz só adoções de quem excluiu a conta; as outras continuam em "Adotados".

### C5. Foto sem localização
Os metadados saem no navegador: EXIF, XMP, IPTC e o que vier depois do fim da imagem (vídeo de foto em movimento). A orientação é mantida, e nenhum outro campo. Vale para fotos e para imagens em documentos de saúde. Arquivo que não puder ser limpo é recusado com explicação.
