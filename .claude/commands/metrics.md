---
description: Grava as estatísticas do Instagram/Facebook no post.json — sync (todos, pela API ou CSV) ou <slug> (à mão)
argument-hint: sync [--csv <ficheiro>] | <slug>
allowed-tools: Bash(npm run metrics:*), Bash(npm run metrics:sync:*), Read
---

Argumentos: `$ARGUMENTS`

## `sync [--csv <ficheiro>] [--platform=instagram|facebook] [--date=AAAA-MM-DD]`
Recolhe as estatísticas de todos os posts publicados de uma vez (detalhes no README, "Métricas automáticas").
1. Simula primeiro: `npm run metrics:sync -- --dry-run` (ou, com CSV, `npm run metrics:sync -- --csv=<ficheiro> --dry-run`, passando `--platform=` se o Elton disser a rede). Nunca leias o `.env`: o script lê-o sozinho.
2. Mostra a tabela ao Elton e, numa frase cada: as publicações sem post associado (e porquê), os avisos (`!`) e o que a fonte não dá (por exemplo, a retenção aos 3 s no CSV e nos reels do Facebook). Não inventes números nem associes por palpite: se o Elton disser a que post pertence uma publicação, junta `--link=<slug>=<link da publicação>` ao comando.
3. Pede confirmação e só então grava, com o mesmo comando sem `--dry-run`.
4. Se faltar o token ou uma coluna do CSV, mostra o erro tal como vem e aponta o passo do README; não tentes adivinhar nomes de colunas sem ver o cabeçalho que o script imprimiu.
5. No fim, se algum reel ficou abaixo de 50% de retenção aos 3 s (a meta do CLAUDE.md), diz quais.

## `<slug>` — à mão
Vamos gravar uma recolha de métricas do post `$ARGUMENTS`.

1. Confirma que existe `content/posts/$ARGUMENTS/post.json`. Se não existir, lista as pastas em `content/posts/` e pergunta qual é.
2. Mostra as recolhas anteriores com `npm run metrics -- $ARGUMENTS --list`.
3. Pergunta ao Elton, numa só mensagem, estes valores (estão em Estatísticas do reel no Instagram):
   - plataforma (instagram ou facebook; por omissão instagram)
   - visualizações
   - visualizadores (contas alcançadas)
   - tempo médio de visualização, em segundos
   - retenção aos 3 segundos, em % — ou a "taxa de perdas" do Instagram (passa-se com `--skip=`; retenção = 100 − perdas)
   - se estiverem no ecrã: gostos, comentários, guardados, partilhas
   - seguidores ganhos
   - data da recolha (por omissão hoje)
4. Repete os valores numa linha e pede confirmação antes de gravar. Não inventes nem estimes valores em falta: pergunta.
5. Grava com:
   `npm run metrics -- $ARGUMENTS --views=<n> --reach=<n> --avg=<s> --retention3s=<%> (ou --skip=<%>) --followers=<n> [--likes= --comments= --saves= --shares=] --date=<YYYY-MM-DD> --platform=<instagram|facebook>`
6. Mostra o resumo que o script imprime. Se a retenção aos 3 s estiver abaixo de 50% (a meta do CLAUDE.md), diz isso numa frase.
