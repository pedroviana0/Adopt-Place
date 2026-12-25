# Plano da spec 013

| Fatia | Migration | Backend | Frontend |
|---|---|---|---|
| A. Conta | 1 | RF-01 a RF-06 | A7, cadastro, rodapé (RF-07) |
| B. Quem vê o quê | 2 | RF-10 a RF-18 | pedido, conclusão, publicação, perfil |
| C. Denúncia e exclusão | 3 | RF-20 a RF-28 | denúncia, fila, exclusão, foto sem localização (RF-29) |

- Uma migration por vez: a fatia seguinte começa quando o backend da anterior foi aprovado.
- PRs contra a branch `integracao`. A `main` recebe depois, na mesma ordem.
- `frontend` usa o contrato com respostas simuladas enquanto o `backend` não chega, e confere com o real antes do PR.
- Migration só cria tabela ou coluna, ou afrouxa restrição (`cnpj`). Vai ao banco antes do merge.

## Condições para ir à `main`

1. Textos legais aprovados e com versão.
2. Conta e domínio de e-mail configurados. Sem isso ninguém confirma o e-mail.
3. Contato do rodapé definido.

## Riscos

- `lib/schemas` e `frontend/src/lib/schemas` repetem o cadastro: mudar os dois, com teste de contrato.
- Rota e action repetem regra em pedidos, publicação e conta.
- `getServerSession` passa a consultar o banco a cada chamada. Uma consulta por requisição, por chave primária.
- O seed precisa criar contas confirmadas e com aceite, ou a demonstração trava.
