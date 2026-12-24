# Spec 013: Contas e confiança

**Branch**: `013-contas-e-confianca` · **Criada em**: 2026-12-24 · **Estado**: Em andamento

## Por quê

É o mínimo para o AdoptPlace receber pessoas reais: saber quem aceitou o quê, devolver o acesso a
quem perdeu a senha, mostrar cada dado só a quem precisa, reagir a denúncia e apagar a conta de quem pedir.

A spec sai em três fatias. Cada uma tem a sua migration e pode ir ao ar sozinha.

## Fatia A: conta

- **RF-01** E-mail num módulo próprio, com Resend. Falha de envio não derruba a operação principal.
  Fora de produção, o envio vai para uma caixa local. Em produção, sem chave configurada, o envio falha e é registrado,
  sem endereço nem token no log.
- **RF-02** Confirmação de e-mail com token de uso único. Sem confirmar, a pessoa navega e preenche
  tudo, mas não publica animal nem pede adoção. Trocar o e-mail pede nova confirmação.
- **RF-03** "Esqueci minha senha", com resposta igual para e-mail existente e inexistente. Token guardado
  só como hash, uso único, prazo curto.
- **RF-04** Trocar ou redefinir a senha encerra as outras sessões.
- **RF-05** Cadastro dos três perfis registra, com data e versão: termos, ciência da privacidade e
  declaração de 18 anos ou mais. São três marcações separadas. Versão nova pede novo aceite no próximo acesso.
- **RF-06** ONG sem CNPJ: CPF do responsável e Instagram obrigatórios. Uma ONG por CPF. O mesmo CPF pode ter
  conta de adotante.
- **RF-07** Páginas `/termos`, `/privacidade` e `/quem-somos`, e rodapé com contato. O texto legal entra depois
  de aprovado; até lá a página diz que está em preparação.

## Fatia B: quem vê o quê

- **RF-10** Conta desativada, de ONG ou acolhedor, sai de toda leitura pública: vitrine, Feels, busca,
  métricas, favoritos, relacionados, página do animal. Pedido novo é recusado. Reativar traz tudo de volta.
- **RF-11** O acesso do responsável aos dados do adotante acompanha o pedido (contrato B2).
- **RF-12** A data da decisão fica gravada e não muda com edições posteriores.
- **RF-13** O perfil público do adotante mostra primeiro nome e cidade. O acolhedor aparece com nome
  abreviado até a aprovação.
- **RF-14** CPF, inclusive o do responsável pela ONG, não aparece em resposta pública.
- **RF-15** Quem tem o pedido recusado porque outro foi aprovado também recebe aviso.
- **RF-16** Antes de pedir, o adotante lê e confirma a orientação: tempo de vida, porte, custos, vacina,
  castração, microchip e que a adoção é gratuita.
- **RF-17** Concluir a adoção exige confirmar que o documento com foto foi conferido e que o contrato foi
  assinado. Guarda só data e quem confirmou. Não há envio de documento de identidade.
- **RF-18** Publicar cão ou gato exige confirmar que ele tem 90 dias ou mais.

## Fatia C: denúncia, moderação e exclusão

- **RF-20** Denunciar animal, foto ou perfil, com ou sem conta, com protocolo e acompanhamento.
- **RF-21** Denúncia de imagem íntima ou de abuso contra menor esconde o conteúdo na hora, até a análise.
- **RF-22** Fila do administrador com vencimento por motivo, decisão com justificativa, aviso às partes e
  contestação. O denunciado nunca sabe quem denunciou.
- **RF-23** Desativar conta exige motivo. A pessoa recebe o motivo e como contestar.
- **RF-24** Administrador vê o necessário para investigar: nome, tipo, CNPJ ou CPF, Instagram, cidade,
  data, animais e denúncias.
- **RF-25** Aviso por e-mail aos sócios a cada ONG nova e a cada denúncia urgente.
- **RF-26** Apagar foto, documento, animal ou conta apaga também o arquivo no armazenamento. Falha entra
  numa fila de nova tentativa.
- **RF-27** Excluir a própria conta, com senha. A ONG ou o acolhedor de quem a pessoa adotou mantém nome,
  telefone, animal e data.
- **RF-28** Baixar os próprios dados.
- **RF-29** Foto sobe sem dados de localização. A tela pede foto só do animal.

## Critérios de sucesso

- **SC-01** Uma ONG sem CNPJ se cadastra pelo celular do início ao fim.
- **SC-02** Teste automatizado percorre as respostas públicas e não encontra CPF, telefone de adotante, endereço de
  adotante nem nome completo de adotante ou acolhedor.
- **SC-03** Desativada a ONG, os animais somem de todas as leituras públicas, e o pedido novo é recusado.
- **SC-04** "Esqueci minha senha" responde igual, em corpo e status, para e-mail existente e inexistente.
- **SC-05** Depois de redefinir a senha, a sessão antiga recebe 401.
- **SC-06** Conta com pedidos em análise, recusados e concluídos é excluída, e o registro mínimo permanece.
- **SC-07** Quem já adotou continua com a conta normal e pode adotar de novo.
- **SC-08** Foto com GPS enviada pela tela chega ao armazenamento sem GPS.

## Decisões

| # | Decisão | Motivo |
|---|---|---|
| C1 | Tabela própria de tokens, e não `VerificationToken` | Falta nela tipo, uso e dono, e o NextAuth a considera dele |
| C2 | Sessão conferida em `getServerSession`, por um número de versão no banco | Um ponto só. Rota nova já nasce protegida |
| C3 | Denúncia não exige login; pede nome e e-mail | A vítima pode não ter conta |
| C4 | Esconder é reversível e nunca apaga | Denúncia falsa não pode destruir dado |
| C5 | Exclusão de ONG ou acolhedor com animais é pedido tratado pelo administrador | Há animais e adotantes no meio do processo |
| C6 | Conta antiga aceita os termos e confirma o e-mail no próximo acesso | Mesmo caminho da mudança de versão |
| C7 | Nenhuma conta é excluída por falta de uso | Exclusão só a pedido |
| C8 | Nenhum prazo apaga linha do banco nesta spec; vencido o prazo, o dado deixa de ser mostrado | O descarte definitivo tem decisão pendente |
| C9 | Gravidez e alergia: a triagem para de pedir quando `TRIAGEM_SAUDE` for `false`; colunas ficam | Decisão pendente, e assim é reversível |

## Fora de escopo

Avisos por e-mail da rotina de adoção (014), tela de adoção concluída (015), configurações do site (016).
