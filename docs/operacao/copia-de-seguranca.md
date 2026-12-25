# Cópia de segurança

Atende RF-09, SC-05 e C5 da spec 012. O roteiro de restauração em emergência está em
[`DEPLOY.md`](../../DEPLOY.md#restaurar-uma-cópia).

## O que a cópia contém

Um único arquivo `.apbk`, cifrado, com:

- todas as linhas de todas as tabelas do schema `public`, lidas numa única transação só de leitura
  (é a foto de um instante, mesmo com gente usando o site);
- a lista de migrations aplicadas, para restaurar com o código certo;
- a lista de arquivos do UploadThing: chave, nome, tamanho, data e situação.

**O conteúdo das fotos e dos documentos não está na cópia**, só a lista. Se o UploadThing perder os
arquivos, a lista diz o que faltou, mas não os traz de volta.

A cifra é AES-256-GCM: com a chave errada, ou se o arquivo tiver sido alterado, a abertura falha.

## Comandos

| Comando | O que faz | Variáveis |
|---|---|---|
| `npm run backup:host` | Mostra host e nome do banco para onde o terminal aponta, sem conectar | `DATABASE_URL`, `RESTORE_DATABASE_URL` |
| `npm run backup:criar -- [pasta]` | Copia, cifra e relê o arquivo gravado. Só lê o banco. `--sem-arquivos` dispensa a lista do UploadThing | `DATABASE_URL`, `BACKUP_ENCRYPTION_KEY`, `UPLOADTHING_TOKEN` |
| `npm run backup:restaurar -- <arquivo>` | Restaura **só em banco vazio** e compara total e conteúdo de cada tabela antes de confirmar | `RESTORE_DATABASE_URL`, `BACKUP_ENCRYPTION_KEY` |
| `npm run backup:conferir -- <arquivo>` | Mostra os totais da cópia. Com `RESTORE_DATABASE_URL`, compara com aquele banco e falha se total ou conteúdo de alguma tabela diferir. `--lista <destino.json>` grava a lista de arquivos **sem cifra** | `BACKUP_ENCRYPTION_KEY` |

- As variáveis precisam estar definidas no terminal: estes scripts ignoram o `.env`, para ninguém copiar
  ou restaurar o banco errado sem perceber. Antes de começar, mostram o host e o nome do banco.
- O destino vem sempre de `RESTORE_DATABASE_URL`. A restauração nunca olha para `DATABASE_URL`.
- Se o destino não tem tabelas, a restauração aplica as migrations antes de inserir. Se tem tabelas
  vazias, exige as mesmas migrations e colunas da cópia. Se tem qualquer linha, recusa.
- É tudo ou nada: erro ou diferença no meio desfaz as linhas inseridas.
- Limites do formato, que o esquema atual não usa: num campo JSON, o valor `null` do próprio JSON volta
  como campo vazio; e o contador das sequências (numeração automática) é restaurado, mas não entra na
  comparação.
- A cópia inteira passa pela memória. Serve para o tamanho atual; perto de centenas de MB de dados,
  trocar por `pg_dump`.

## Por que não `pg_dump`

`pg_dump` precisa ter versão igual ou maior que a do servidor, o que amarra a cópia ao que o runner
traz instalado, e não roda na máquina de quem desenvolve sem instalar o Postgres. A alternativa em
Node usa só o que o projeto já tem (Prisma e `node:crypto`), é o mesmo comando no Windows e no Linux,
e pôde ser testada do começo ao fim. A estrutura do banco não precisa ir na cópia porque já está em
`prisma/migrations`. O preço: objetos criados fora das migrations (papéis, permissões, outros
schemas) não são copiados.

## Versão do Postgres

A produção usa o Postgres **16**. Restaure sempre em servidor da **mesma versão principal ou mais
nova**, nunca mais antiga: as migrations e os dados podem usar algo que a versão antiga não conhece.
`backup:conferir` mostra a versão do servidor em que a cópia foi feita.

Os comandos não usam nada exclusivo do Postgres 17. O CI repete o ciclo inteiro (copiar, restaurar em
banco vazio, comparar) no Postgres 16 a cada PR. Quando a produção mudar de versão, mude também a
imagem do CI e a do workflow diário.

## A chave

Gere uma vez, com `openssl rand -base64 32`. **Sem ela nenhuma cópia abre.** Guarde em dois lugares:
no segredo `BACKUP_ENCRYPTION_KEY` do repositório privado e num gerenciador de senhas. O GitHub não
mostra um segredo depois de gravado, então só o repositório não basta. Ao trocar a chave, guarde a
antiga por 30 dias, até a última cópia feita com ela vencer.

## Prazo de vida: 30 dias

A cópia fica como artefato do workflow, com `retention-days: 30`. Vencido o prazo, o próprio GitHub
apaga o arquivo e ele não pode ser recuperado. Esse destino foi escolhido no lugar de um commit
porque um arquivo removido num commit novo continua no histórico do git: não seria exclusão de
verdade. Pelo mesmo motivo, não grave a cópia em release nem em branch.

O prazo não alcança o que alguém baixar. Quem baixar uma cópia apaga o arquivo ao terminar.

Se as cópias diárias pararem, as antigas continuam vencendo: 30 dias depois não resta nenhuma. Trate
execução vermelha no mesmo dia.

## Quem tem acesso

Quem pode alterar o workflow do repositório privado, ou qualquer branch dele, consegue fazer o
workflow entregar a chave, o acesso de leitura ao banco e o token do UploadThing. Quem só lê o
repositório já consegue baixar as cópias cifradas. Por isso: só os sócios, com verificação em duas
etapas, e nenhum aplicativo ou colaborador extra. Ao tirar alguém, troque a chave, a senha do papel
de leitura e o token.

## Ativar o workflow diário

O modelo é [`backup-diario.modelo.yml`](backup-diario.modelo.yml). Ele **não** pode rodar neste
repositório: artefato de repositório público pode ser baixado por outras pessoas.

1. Criar um repositório **privado** só para isso, com acesso restrito aos sócios.
2. No banco de produção, criar um papel só de leitura, com senha gerada na hora:

   ```sql
   CREATE ROLE copia_leitura LOGIN PASSWORD '<senha gerada>';
   GRANT USAGE ON SCHEMA public TO copia_leitura;
   GRANT SELECT ON ALL TABLES IN SCHEMA public TO copia_leitura;
   GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO copia_leitura;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO copia_leitura;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO copia_leitura;
   ```

   Rode com o mesmo papel que aplica as migrations: as duas últimas linhas só valem para tabelas
   que ele criar depois.
3. Gravar os segredos do repositório privado: `BACKUP_DATABASE_URL` (papel acima, conexão direta do
   Neon, sem `-pooler`), `BACKUP_ENCRYPTION_KEY` e `UPLOADTHING_TOKEN`.
4. Copiar o modelo para `.github/workflows/backup-diario.yml` e trocar o `ref` pelo SHA completo de
   um commit revisado da `main`.
5. Rodar à mão em Actions → Run workflow e conferir: execução verde, artefato presente e com
   vencimento em 30 dias.
6. Baixar esse artefato e restaurar num banco vazio com a chave **do gerenciador de senhas**. É a
   única prova de que a chave guardada é a certa. Repetir a cada três meses.
