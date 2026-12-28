# bo-sabia-cv

Posts e reels sobre factos históricos de Cabo Verde (Instagram e Facebook).
As regras editoriais e o fluxo de trabalho estão no [CLAUDE.md](CLAUDE.md).

```bash
npm install
cp .env.example .env   # pôr a ELEVENLABS_API_KEY
```

| Comando | O que faz |
| --- | --- |
| `npm run images:search -- "<termo>"` | procura imagens no Wikimedia Commons |
| `npm run images -- <slug>` | descarrega as imagens do `post.json` e regista autor e licença |
| `npm run narrate -- <slug>` | gera `narration.mp3` e `alignment.json` (ElevenLabs `eleven_v3`) |
| `npm run validate -- <slug> [--publish]` | verifica fontes, imagens, descrições e narração |
| `npm run studio` | pré-visualização no Remotion Studio |
| `npm run render -- <slug>` | `out/<slug>.mp4` e a capa `out/<slug>.cover.png`, ambos 1080x1920 |
| `npm run caption -- <slug>` | `out/<slug>.caption.txt`, pronta a colar |
| `npm run metrics -- <slug> --views= …` | grava uma recolha de estatísticas à mão (ou `/metrics <slug>` no Claude Code) |
| `npm run metrics:sync -- [--dry-run] [--csv=<ficheiro>]` | recolhe as estatísticas de todos os posts publicados (Graph API da Meta ou CSV do Business Suite) e grava em `metrics[]` (ou `/metrics sync`) |
| `npm run comments -- <slug> [--only=facebook\|instagram] [--save=<tema>]` | lê os comentários e respostas do post no Facebook e no Instagram, mostra-os por fio e grava `out/<slug>.comments.json` (com `--save`, também uma cópia em `content/sources/<tema>/`) |

## Planeamento

O `/plan` (comando do Claude Code em `.claude/commands/plan.md`) propõe um post por dia e grava em `content/plans/<data-início>.yaml`, com tudo em `status: proposed`. Antes de propor, lê os posts feitos e planeados (para não repetir temas nem factos) e as métricas de cada `post.json` (para favorecer o que resultou melhor). Cada proposta traz o gancho, a ilha, a categoria, a época, o formato, pelo menos 2 fontes verificáveis, a verificação das imagens no Commons e uma nota mais longa para o Facebook (crioulo e português).

```text
/plan 2026-10-26 7                       # propõe uma semana a partir de segunda 26
/plan approve p20261026 p20261027        # aprova → topic_approved
/plan reject p20261028 "muito parecido com o post do Drake"   # rejeita e gera um substituto
/plan move p20261029 2026-10-31          # muda de dia (e volta a verificar o equilíbrio)
/plan idea "Legado do período italiano no Sal" # guarda no backlog (content/ideas.yaml)
/produce                                 # produz o próximo item aprovado (short/story)
/produce p20261030                       # produz um item concreto
```

Por semana: 3 reels (a maioria no formato história, 30–45 s), 2 carrosséis (8–10 slides; pelo menos 1 em lista ou cronologia, feitos para guardar), 1 post de data (ou quiz/pergunta se não houver data) e 1 dia para reaproveitar o melhor post noutro formato. Nunca a mesma ilha nem a mesma categoria em dias seguidos. Os formatos que o `/produce` ainda não faz (carrossel, data, quiz) ficam com `production: manual`.

Comandos de apoio (os do Claude chamam-nos):

| Comando | O que faz |
| --- | --- |
| `npm run plan:context -- <início> <dias>` | posts feitos e planeados, desempenho por categoria/formato, datas do calendário, backlog |
| `npm run plan:check -- <início>` | tabela do plano e regras (fontes, imagens, equilíbrio, mistura semanal, datas) |
| `npm run plan:set -- approve\|reject\|move\|produced\|idea\|next …` | alterações ao plano e ao backlog |
| `npm run images:count -- --category="Category:…" --search="…" --from=1550 --to=1620` | quantas imagens livres o Commons tem para um tema e época |

`content/calendar.yaml` tem as datas de Cabo Verde (nacionais, municipais, nascimentos e mortes), cada uma com a fonte e `verified: false` até o Elton a confirmar. Todos os comandos de planeamento avisam quando há menos de 5 posts aprovados a partir de hoje.

## Métricas automáticas (`/metrics sync`)

`npm run metrics:sync` lê as estatísticas de todas as publicações do Instagram e da página do Facebook e grava uma recolha em `metrics[]` do `post.json` certo. Associa cada publicação ao post pelo ID (guardado em `published[]` depois da primeira vez), senão pelo início da descrição (o gancho em crioulo), senão pela data do plano e pelo tipo (reel ou carrossel). O que não corresponder a exatamente um post fica de fora, com o motivo. Uma segunda recolha no mesmo dia substitui os números desse dia.

```bash
npm run metrics:sync -- --dry-run          # mostra o que ia gravar, sem gravar
npm run metrics:sync                       # grava (data da recolha: hoje; --date=AAAA-MM-DD para outra)
npm run metrics:sync -- --only=instagram   # só uma rede
npm run metrics:sync -- --csv=export.csv --dry-run   # sem API: CSV exportado do Meta Business Suite
npm run metrics:sync -- --link=darwin-santiago-1832=https://www.instagram.com/reel/…/   # associa à mão (post refeito depois de publicado)
```

**O que a API dá e o que deixou de dar** (documentação da Meta, Graph API v27.0, consultada a 2026-11-05):

| | Instagram reels | Instagram carrosséis | Facebook reels | Facebook fotos e carrosséis |
| --- | --- | --- | --- | --- |
| Visualizações | `views` | `views` | `fb_reels_total_plays` (com repetições, como as `views` do Instagram) | `post_media_view` |
| Alcance | `reach` | `reach` | — (a API já não o dá: `post_impressions_unique` é recusado, confirmado a 2026-11-05) | `post_total_media_view_unique` |
| Gostos, comentários, partilhas | `likes`, `comments`, `shares` | `likes`, `comments`, `shares` | `post_video_likes_by_reaction_type`, `post_video_social_actions` | `post_reactions_by_type_total`, comentários e partilhas da publicação |
| Guardados | `saved` | `saved` | — | — (não existe na API) |
| Tempo médio | `ig_reels_avg_watch_time` | — | `post_video_avg_time_watched` (ms) | — |
| Retenção aos 3 s | 100 − `reels_skip_rate` (estimado, "em desenvolvimento") | — | a curva `post_video_retention_graph` lida no segundo 3 (desde 2026-11-24; 41 pontos ao longo do vídeo, com a duração `length`). Mede outra coisa: dá 95–99% em todos os reels, por isso não se compara com o Instagram. A mesma curva no segundo 10 vai para `retention10s` (só Facebook), que distingue os reels (37–76% até 2026-11-24) e ordena as médias do Facebook no `plan:context` | — |
| Seguidores ganhos | — (`follows` não existe para reels) | `follows` | `post_video_followers` | — |

Deixaram de funcionar e não são usados: no Instagram, `impressions` (publicações depois de 2/7/2024), `plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count` e `video_views` (21/4/2025, substituídos por `views`); no Facebook, `post_impressions` (15/11/2025, substituído por `post_media_view`), `post_impressions_unique` nas publicações (15/6/2025, substituído por `post_total_media_view_unique`) e `page_fans` (substituído por `page_follows`). A "retenção aos 3 segundos" que o Instagram mostra na app não existe na API: a mais próxima é a taxa de perdas (`reels_skip_rate`). Os números que a fonte não dá ficam em branco no `post.json` (nunca 0) e as médias do `/plan` contam só os posts que os têm. A documentação não diz a unidade de `ig_reels_avg_watch_time`: o script lê-a em milissegundos e avisa se o resultado não condizer com a duração do vídeo.

### Configurar a app da Meta (uma vez)

1. **Contas.** O Instagram tem de ser uma conta profissional (empresa ou criador) ligada à página do Facebook do Bô Sabia (Business Suite → Definições → Contas → Instagram).
2. **Criar a app.** Em [developers.facebook.com](https://developers.facebook.com/apps) → Criar app → caso de uso "Outro" → tipo **Empresa** (Business). Dá-lhe um nome (ex.: "Bô Sabia métricas"). Em *Adicionar produtos*, junta **Instagram** (API com início de sessão do Facebook) e **Facebook Login for Business**. Não é preciso pôr a app em modo público nem pedir revisão: como só lê as tuas próprias contas, funciona em modo de desenvolvimento, contigo como administrador.
3. **Permissões** a pedir no token: `pages_show_list`, `pages_read_engagement`, `read_insights`, `instagram_basic`, `instagram_manage_insights`, `business_management`. A documentação das métricas de vídeo do Facebook pede também `pages_manage_engagement`, por isso junta essa. Quem gera o token tem de poder ver as estatísticas da página (tarefa "Analisar" ou administrador).
4. **Token de utilizador.** No [Explorador da Graph API](https://developers.facebook.com/tools/explorer/) escolhe a app, junta as permissões do passo 3, carrega em *Generate Access Token* e aceita para a página do Bô Sabia e para a conta do Instagram. Este token dura cerca de 1 hora.
5. **Token de longa duração** (cerca de 60 dias). Num terminal, com o ID e a chave secreta da app (Definições da app → Básico):
   ```bash
   curl -s "https://graph.facebook.com/v27.0/oauth/access_token?grant_type=fb_exchange_token&client_id=APP_ID&client_secret=APP_SECRET&fb_exchange_token=TOKEN_DO_PASSO_4"
   ```
   A chave secreta da app não fica em lado nenhum do projeto: usa-se só aqui.
6. **Token da página e IDs.** Pedido com o token de longa duração, o token da página normalmente não expira (confirma no Depurador de tokens, passo 8):
   ```bash
   curl -s "https://graph.facebook.com/v27.0/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=TOKEN_DO_PASSO_5"
   ```
   Da linha do Bô Sabia tiras `access_token` (token da página), `id` (ID da página) e `instagram_business_account.id` (ID do Instagram).
7. **Pôr no `.env`** (nunca no código nem em commits):
   ```bash
   META_PAGE_TOKEN=...        # token da página do passo 6
   META_PAGE_ID=...           # ID da página
   META_IG_USER_ID=...        # ID da conta do Instagram
   # META_GRAPH_VERSION=v27.0 # opcional; por omissão v27.0
   ```
8. **Testar:** `npm run metrics:sync -- --dry-run`. Se um token deixar de funcionar, a Meta responde com o erro (o script nunca mostra o token) e volta-se ao passo 4. O [Depurador de tokens](https://developers.facebook.com/tools/debug/accesstoken/) mostra se o token da página expira.

### Comentários (`npm run comments`)

Lê todos os comentários e respostas de um post já publicado, com o mesmo token do `.env`, para juntar num sítio os relatos em primeira mão dos seguidores. Usa os IDs de `published[]`, por isso o post tem de ter passado pelo menos uma vez pelo `metrics:sync`. Só lê: não publica nem apaga nada.

```bash
npm run comments -- cabo-verdianas-roma-1963                      # os dois, mostra e grava out/<slug>.comments.json
npm run comments -- cabo-verdianas-roma-1963 --only=facebook
npm run comments -- cabo-verdianas-roma-1963 --save=italia-cabo-verdianas   # cópia em content/sources/italia-cabo-verdianas/
```

Com as permissões do passo 3 vêm os textos, mas não os nomes de quem comenta: no Facebook, os nomes precisam também de `pages_read_user_content` no token (juntar no passo 3 e voltar a gerar os tokens dos passos 4 a 6); no Instagram, a API não dá o nome de quem comenta. Uma cópia guardada com `--save` entra no `index.yaml` da pasta como `type: testemunho`: serve para pistas, pormenores e o texto do Facebook, nunca como fonte de um facto, e ninguém é citado pelo nome sem autorização.

### Responder aos comentários (`comments:sync`, `/comments`, Gestor)

Para responder a partir do projeto, o token precisa de mais duas permissões no passo 3: `pages_read_user_content` (nomes e fios do Facebook) e `instagram_manage_comments` (responder no Instagram); `pages_manage_engagement` (responder no Facebook) já lá está. Depois de as juntar, volta a gerar os tokens dos passos 4 a 6 e troca o `META_PAGE_TOKEN` no `.env`. Em modo de desenvolvimento chega, porque a página e a conta são tuas.

```bash
npm run comments:sync -- --dry-run         # recolhe os comentários de todos os posts publicados, sem gravar
npm run comments:sync                      # grava em content/comments/<slug>.json (fora do git)
npm run comments:sync -- <slug> --days=7   # só um post, ou só os publicados nos últimos 7 dias
npm run comments:draft -- <slug> <id> --text="…" [--flags=correção,ideia] [--note="…"]   # rascunho (o /comments usa isto)
npm run comments:draft -- <slug> <id> --ignore --note="só emoji"
npm run comments:reply -- <slug> <id> --dry-run    # mostra o pedido, não envia nada
npm run comments:reply -- <slug> <id> --approve    # publica ESSA resposta (só depois de a aprovares)
```

- Estados: `novo`, `rascunho`, `publicado`, `respondido` (a página já respondeu no fio, fora daqui), `ignorado` e `pagina` (comentários da própria página). Recolher outra vez só acrescenta comentários novos; rascunhos e estados nunca se perdem.
- `/comments` (no chat ou no Gestor) recolhe e escreve rascunhos para os comentários novos dos últimos 7 dias, com as regras de `.claude/commands/comments.md`: língua do comentário (a comentários em crioulo responde-se em português), só factos do post, curto, sem nomes. Assinala correções, ideias, testemunhos, perguntas e insultos; nunca muda os posts nem publica.
- No Gestor, em "Comentários": filtros por estado, data e rede, "Gerar" (o Claude, em segundo plano), editar, "Ignorar" e **"Aprovar e publicar"**, que pede confirmação e publica só essa resposta. É o único caminho para publicar a partir do Gestor.
- Uma resposta a uma resposta vai para o topo do fio (o Instagram só aceita respostas a comentários de topo).

### Sem API: CSV do Business Suite

Em [business.facebook.com](https://business.facebook.com) → Estatísticas → Conteúdo → escolhe o período e a rede (Instagram ou Facebook) → Exportar dados → CSV. Um ficheiro por rede:

```bash
npm run metrics:sync -- --csv=~/Downloads/instagram.csv --dry-run
npm run metrics:sync -- --csv=~/Downloads/facebook.csv --platform=facebook
```

O script reconhece os cabeçalhos em inglês ou em português (data de publicação, visualizações, alcance, gostos, comentários, partilhas, guardados, seguimentos, tempo médio) e percebe a rede pelas colunas (conta ou página); se não perceber, usa `--platform=`. Se faltar uma coluna obrigatória, mostra as colunas do ficheiro para se juntar o nome em `scripts/lib/metrics-csv.ts`. O CSV não tem a retenção aos 3 s.

## Ficheiros no R2 (`npm run assets`)

As imagens, narrações e PDFs de `content/` não vão para o git (ver `.gitignore`): ficam num bucket privado do Cloudflare R2. O git guarda só `content/assets.lock.json`, com o caminho, o tamanho e o sha256 de cada ficheiro.

```bash
npm run assets                          # estado: o que falta enviar ou descarregar (sem chaves)
npm run assets:push [-- --only=<slug>]  # envia o que é novo ou mudou e atualiza o lock
npm run assets:pull                     # descarrega o que falta no disco (ex.: num computador novo, antes do render)
```

`--dry-run` simula. Nada é apagado, nem no disco nem no R2; um ficheiro que exista no disco com outro conteúdo não é substituído pelo pull. Chaves no `.env` (nunca no código): `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (um token de API do R2 com "Object Read & Write" só neste bucket) e `R2_BUCKET`.

## YouTube Shorts (`npm run youtube`)

Desde 2026-11-17, os reels vão também para o canal do YouTube como Shorts (todos têm até 3 minutos e são verticais).

```bash
npm run youtube -- <slug> --dry-run              # mostra e grava out/<slug>.youtube.txt: título, descrição, tags
npm run youtube -- <slug> --approve              # envia out/<slug>.mp4 como privado e grava em published[]
npm run youtube -- <slug> --approve --public     # público (só depois da auditoria da API)
npm run youtube -- <slug> --approve --file=out/<slug>.v1.mp4   # outra versão do vídeo
```

- **Título:** `youtube.title` ou `title` do `post.json`, mais " | Bô Sabia? CV" (100 caracteres no máximo).
- **Descrição:** português, pergunta, crioulo e inglês (cada um com o `framing`), fontes com ligações, créditos das imagens com ligação ao Commons, nota sobre a voz sintética e hashtags (#Shorts primeiro). Categoria Educação, língua pt, não é para crianças.
- **Uma publicação de cada vez:** só com `--approve`, que é o OK do Elton para esse reel. Se o reel já estiver no YouTube, recusa (`--force` para enviar outra vez).
- **Comentários e métricas** do YouTube ainda não são lidos (`comments:sync` e `metrics:sync` ignoram as publicações do YouTube).

### Configurar (uma vez)

1. Criar o canal "Bô Sabia? CV" no YouTube (de preferência uma conta de marca, para poder ter gestores).
2. Em [console.cloud.google.com](https://console.cloud.google.com): criar um projeto, ativar a **YouTube Data API v3**, configurar o ecrã de consentimento OAuth (tipo Externo, com o teu email como utilizador de teste) e criar credenciais **ID de cliente OAuth → Aplicação para computador**.
3. Pôr no `.env` (nunca no código nem em commits): `YOUTUBE_CLIENT_ID=…` e `YOUTUBE_CLIENT_SECRET=…`.
4. `npm run youtube:auth`: abre o browser; entra com a conta do canal e escolhe o canal. O token fica no `.env` (`YOUTUBE_REFRESH_TOKEN`) e o terminal mostra o nome do canal autorizado.
5. **Auditoria:** projetos novos só publicam vídeos **privados**. Para publicar públicos pela API, pedir a auditoria no formulário "YouTube API Services - Audit and Quota Extension". Até lá, tornar cada vídeo público no YouTube Studio.
6. Enquanto o ecrã de consentimento estiver em modo "Teste", o token expira ao fim de 7 dias: repetir o passo 4, ou publicar a app (não precisa de verificação para uso próprio).

Quota: 10 000 unidades por dia; cada envio gasta cerca de 1 600, por isso cabem uns 6 envios por dia.
