---
description: Recolhe os comentários do Instagram/Facebook e escreve rascunhos de resposta (nunca publica)
argument-hint: "[<slug> [<comment-id>]] [--days=N]"
allowed-tools: Read, Grep, Glob, Bash(npm run comments:sync:*), Bash(npm run comments:draft:*), Bash(npm run sources:*)
---

Argumentos: `$ARGUMENTS`

Os comentários vivem em `content/comments/<slug>.json` (fora do git, porque têm nomes de seguidores). Este comando só lê a Meta e escreve rascunhos: **nunca publica**. Publicar é só `npm run comments:reply -- <slug> <id> --approve`, depois de o Elton aprovar essa resposta (no Gestor, botão "Aprovar e publicar", ou no chat, uma resposta de cada vez). Não corras esse comando e nunca mudes `status` nem `reply` à mão no JSON.

## Passos
1. Recolhe: `npm run comments:sync` (ou `npm run comments:sync -- <slug>` se vier um slug). Nunca leias o `.env`: o script lê-o sozinho. Se der erro de token ou de permissões, mostra o erro tal como vem e aponta o README ("Comentários").
2. Escolhe os comentários a tratar, só com `status: "novo"` e sem `gone`:
   - sem argumentos: os dos últimos 7 dias (`--days=N` muda isto), de todos os posts;
   - com `<slug>`: todos os desse post;
   - com `<slug> <comment-id>`: só esse (pode já ter rascunho: escreve outro).
   No máximo 40 por execução; se houver mais, diz quantos ficaram.
3. Para cada post, lê `content/posts/<slug>/post.json` (`facts`, `sources`, `descriptions`, `facebook`, `framing`) e, se o comentário trouxer um tema que o post não cobre, `npm run sources -- <tema>`. Lê o fio inteiro (o `parent` e as outras respostas) antes de responder.
4. Para cada comentário, uma de duas:
   - rascunho: `npm run comments:draft -- <slug> <id> --text="…" [--flags=…] [--note="…"]`
   - sem resposta: `npm run comments:draft -- <slug> <id> --ignore --note="porquê"`
5. No fim, um resumo curto: quantos rascunhos, quantos ignorados e porquê (em grupos), e a lista do que foi assinalado (correções, ideias, testemunhos, perguntas sem resposta), com o que é preciso verificar. Lembra que os rascunhos se aprovam no Gestor, em "Comentários".

## Regras das respostas
- **Língua da resposta:** a do comentário (português, inglês, francês, etc.), exceto o crioulo: **a comentários em crioulo responde-se sempre em português** (decisão do Elton a 2026-11-17: o português é a língua da página nas respostas).
- **Curta e calorosa:** 1 a 3 frases, até cerca de 300 caracteres, na voz do Bô Sabia ("nós"). Sem hashtags, sem @menções e sem o nome de quem comentou nem de outras pessoas.
- **Só factos do post** (`facts[]`, com fontes) ou de documentos de `content/sources/`. Nunca inventar datas, números, nomes nem fontes. Se a pergunta não tem resposta nas fontes, diz que vamos procurar e marca `pergunta` com a dúvida na `--note`.
- **Correção** ("isso está errado", outra data, outro nome): agradece, diz que vamos verificar e, se as fontes do post disserem outra coisa, cita-a com calma. Nunca dês razão nem a tires sem fonte. Marca `correção` com o que verificar na `--note`; o post não muda por causa disto (regra 19: só depois de verificar, pelo `content/corrections.md`).
- **Memória de família ou testemunho:** agradece com carinho e, quando fizer sentido, convida a contar mais ou a partilhar fotografias. Marca `testemunho`. Nunca prometas usar a história nem o nome.
- **Ideia de tema** ("falem de…"): agradece e marca `ideia` com o tema na `--note` (para o Elton levar ao `/plan idea`).
- **Insulto, "mentira" sem argumento ou provocação:** se houver uma pergunta ou dúvida real, responde com educação e com a fonte do post; se for só insulto, spam ou política partidária, `--ignore` e marca `insulto`. Nunca respondas na mesma moeda.
- **Sem resposta** (`--ignore`): só emojis, só nomes de amigos marcados, "vou guardar", conversas entre seguidores que não pedem nada ao Bô Sabia. Nota curta: "só emoji", "marca amigos", "conversa entre seguidores".
- **Enquadramento:** em temas coloniais, escravatura, ditadura ou figuras políticas, nunca um tom de elogio a esses regimes (regra 18).
