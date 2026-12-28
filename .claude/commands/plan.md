---
description: Planeia posts (um por dia) ou gere o plano — approve, reject, move, idea
argument-hint: <data-início> <dias> | approve <ids> | reject <id> "<motivo>" | move <id> <data> | idea "<texto>"
allowed-tools: Bash(npm run sources:*), Bash(npm run plan:context:*), Bash(npm run plan:check:*), Bash(npm run plan:set:*), Bash(npm run images:count:*), Bash(npm run images:search:*), Read, Write, Edit, Agent, WebSearch, WebFetch
---

Argumentos: `$ARGUMENTS`

Lê o CLAUDE.md antes de tudo (regras editoriais, "Regras de fontes e correções", "Regras de reels" e "Planeamento") e `content/corrections.md`: um tema já corrigido só pode ser proposto na versão corrigida. A regra mais importante: **nunca inventar fontes, datas, citações ou URLs**. Uma fonte só entra no plano se o URL foi aberto e a citação foi copiada da página.

Escolhe o modo pela primeira palavra dos argumentos:

## `approve <id> [<id>...]`
Corre `npm run plan:set -- approve <ids>` e mostra o resultado (incluindo o aviso de posts aprovados, se aparecer).

## `move <id> <YYYY-MM-DD>`
Corre `npm run plan:set -- move <id> <data>`. Se o script mostrar erros de equilíbrio (mesma ilha ou categoria em dias seguidos, data do calendário sem post), explica-os numa frase e propõe uma troca de dias; não a faças sem o Elton dizer.

## `idea "<texto>"`
Corre `npm run plan:set -- idea "<texto>"`, com `--from="..."` se o Elton disser de onde veio (por exemplo "comentário no Instagram") e `--island`/`--category` quando forem óbvios. Não investigues nada neste modo.

## `reject <id> "<motivo>"`
1. `npm run plan:set -- reject <id> "<motivo>"`.
2. Gera **um** substituto para a mesma data, seguindo os passos 2–6 de "Planear", em que o motivo da rejeição conta como restrição (por exemplo "muito parecido com o Drake" → outra categoria e outra época). Dá-lhe `replaces: <id>` e um id novo.
3. Acrescenta-o ao mesmo ficheiro do plano, corre `npm run plan:check -- <data-início do ficheiro>` e corrige até não haver erros.

## `<data-início> <dias>` — Planear
1. **Contexto.** `npm run plan:context -- <data-início> <dias>`. Lê tudo: posts feitos e os seus factos, desempenho por categoria/formato/ilha, itens já planeados (e motivos de rejeição), datas do calendário no intervalo e ideias em espera.
2. **Candidatos.** Faz uma lista de cerca de 2× os dias pedidos. Mistura ideias do backlog, as datas do calendário (as de prioridade `high` têm de ter post nesse dia: um post de data ou um tema ligado), e temas novos de Cabo Verde. Prefere categorias, formatos e ilhas com melhor retenção aos 3 s e mais seguidores por 1000 alcançados; se não houver métricas, diz isso e segue só as regras de equilíbrio. Encadeia temas relacionados quando faz sentido (ex.: travessia de 1922 → aeroporto do Sal) com `chain`.
3. **Verificação de cada candidato** (usa agentes em paralelo, até ~4, para não demorar):
   - **Primeiro os documentos guardados:** `npm run sources -- <tema>` mostra os documentos de `content/sources/` e as correções do tema. Usa-os antes da web.
   - **Fontes:** pela ordem de prioridade do CLAUDE.md (instituições cabo-verdianas → académicas → imprensa e sites gerais; a Wikipédia nunca é fonte final), com `type` em cada uma; pelo menos 2 fontes verificáveis e, se possível, independentes, para o gancho e para o facto principal, com `title`, `url`, `quote` (copiada da página) e `accessed`. Sem duas fontes sólidas → o candidato sai.
   - **Imagens:** `npm run images:count -- --category="Category:..." --search="..." --from=<ano> --to=<ano>` e confirmação a olho (miniaturas) de que há imagens do **lugar e da época certos** (regras 10–13 do CLAUDE.md), com licença livre e resolução para 1080x1920 a ecrã inteiro. Mínimo por formato: short 2, story 3, carousel 6 (4 nos carrosséis aprovados antes de 2026-11-11), date 1, quiz 1. Sem imagens suficientes → o candidato sai.
   - **Repetição:** o tema e o facto não podem já ter sido usados (ver o contexto).
   - **Pormenores (regras de reels):** cada proposta de reel leva em `details` pelo menos 2 pormenores concretos e humanos (nomes, números, objetos, expressões da época), sustentados pelas fontes da proposta.
   - **Ligações ao presente:** se o gancho disser que algo de hoje "é" o histórico ("o aeroporto atual é…", "a igreja onde…"), verifica essa ligação à parte com 2 fontes. Se o facto tiver fases ou versões, o gancho e a nota dizem-no.
4. **Formato.** story (30–45 s, o principal), short (10–15 s, teaser para o Instagram), carousel (8–10 slides, com `style`: `historia` conta um tema; `lista` são itens numerados, como "8 apelidos de origem judaica"; `cronologia` é uma data por slide com linha do tempo; numa lista ou cronologia cada item é um facto com 2 fontes, por isso conta com mais pesquisa), date (imagem única para um aniversário) ou quiz (pergunta, nas semanas sem data no calendário). `production: auto` só para short e story; os outros são `manual` até o `/produce` os fazer.
5. **Distribuição por semana** (7 dias a contar da data de início): 3 reels (a maioria story), 2 carrosséis (pelo menos 1 para guardar: `style: lista` ou `cronologia`), 1 post de data (ou quiz se não houver data nessa semana) e 1 dia livre para reaproveitar o melhor post da semana noutro formato (`repurposeOf: <slug>` e o formato novo). Nunca a mesma ilha nem a mesma categoria em dias seguidos; mistura épocas. **Pelo menos 48 h entre reels** (short ou story, incluindo reaproveitamentos): nunca dois reels no mesmo dia nem em dias seguidos, contando também com os planos vizinhos. Alterna reel com carrossel, quiz ou data. O `plan:check` dá erro se não for assim.
6. **Cada item** leva: `id` (ex.: `p20261026`), `date`, `status: proposed`, `title`, `hook` (uma frase só, com a surpresa completa; nunca a começar por data ou contexto), `island`, `category`, `era`, `year`, `format`, `style` (só nos carrosséis), `production`, `calendar` (se marcar uma data), `chain`, `sources`, `images` (`checkedAt`, `verdict: ok`, `files` com `commons`, `depicts`, `date`, `license`), `why` (porquê este tema e formato, com os números do desempenho se os houver), `details` (pelo menos 2 pormenores concretos e humanos, nos reels) e `facebook`: uma nota mais longa para o Facebook, **primeiro em crioulo de São Vicente e depois em português** (o público do Facebook lê a descrição inteira e comenta longo: mais longa e detalhada do que a do Instagram, com os pormenores, e a acabar com um convite explícito a partilhar memórias de família — "quem lá trabalhou, quem se lembra, quem tem fotografias"), com `keaReviewed: false` — o crioulo é sempre rascunho.
7. **Gravar** em `content/plans/<data-início>.yaml` (`start`, `days`, `createdAt`, `items`). Não alteres planos de outras datas.
8. **Verificar.** `npm run plan:check -- <data-início>`. Corrige até não haver erros (trocar dias, formatos ou candidatos). Avisos que não consigas resolver explicam-se ao Elton.
9. **Resumo.** Mostra a tabela do `plan:check`, os candidatos que caíram e porquê (sem fontes / sem imagens / repetidos), as datas do calendário por confirmar (`verified: false`) e o aviso de posts aprovados se aparecer. Lembra que o crioulo das notas do Facebook precisa de revisão e que se aprova com `/plan approve <ids>`.
