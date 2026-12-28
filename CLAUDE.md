# bo-sabia-cv

Posts e reels sobre factos históricos de Cabo Verde para Instagram e Facebook.
TypeScript + Remotion. Cada post vive em `content/posts/<slug>/` (`post.json` + `assets/`).
As ideias por fazer estão em `content/ideas.yaml`.

## Regras editoriais (obrigatórias)

### Descrições
1. Três línguas, sempre por esta ordem: **crioulo de São Vicente** (`kea`), **português** (`pt`), **inglês** (`en`).
2. A **primeira linha** da descrição é sempre o **gancho em crioulo**.
3. No fim da descrição, por esta ordem:
   - uma **pergunta** ao público nas três línguas (kea, pt, en);
   - as **fontes**;
   - os **créditos das imagens** (autor, licença, link do Commons).
4. O **crioulo é sempre um rascunho** para o Elton rever. Nunca marcar `descriptions.kea.reviewed` como `true` por iniciativa própria; isso só acontece depois de ele rever. Quando escreveres ou alterares crioulo, avisa que precisa de revisão. **Ortografia (desde 2026-12-03): ALUPEC**, a mesma da Kriolish, para os rascunhos novos de crioulo; os posts já publicados não se reescrevem. A marca continua "Bô Sabia" (e `#BoSabia`), fora da ALUPEC, até o Elton decidir outra coisa.
5. **No máximo 5 hashtags** (limite do Instagram).
6. A descrição final monta-se com `npm run caption -- <slug>`; não a escrever à mão fora do `post.json`.
7. **Posts da diáspora (desde 2026-11-03):** quando o item do plano tem `localLanguage`, entra um texto curto na língua do lugar logo a seguir ao crioulo (ordem: kea, língua local, pt, en), em `descriptions.local` (`lang`, `text`, `reviewed: false`) e `facebook.local`. Ninguém revê estas línguas, por isso escolheu-se a mais segura para cada lugar (Roma: italiano; Burela: castelhano; Roterdão: neerlandês; Dakar: francês; São Tomé e New Bedford já estão cobertos pelo pt e pelo en; o quiz não leva, para não revelar a resposta). Regras: no máximo 450 caracteres, o gancho e 2–3 frases simples só com factos do post, sem expressões idiomáticas nem trocadilhos, sem framing próprio; nunca marcar `reviewed: true`. Uma hashtag do lugar pode entrar, dentro das 5.

### Factos e fontes
7. Cada facto (`facts[]`) precisa de **pelo menos duas fontes verificáveis** e independentes (`sources[]`, com URL e data de consulta).
8. **Nunca inventar fontes**, autores, títulos, datas, páginas ou URLs. Uma fonte só entra no `post.json` depois de o URL ter sido aberto e o conteúdo confirmado. Se não houver duas fontes para um facto, o facto sai do guião ou fica assinalado ao Elton; não se "arredonda".
9. Se o texto recebido tiver um facto que as fontes não confirmam, assinalar em vez de corrigir em silêncio.

### Imagens
10. As imagens têm de mostrar o **lugar certo** e a **época certa**. Aceita-se:
   - `kind: "period"`: gravura, pintura, mapa ou desenho da época (para um evento, até cerca de ±20 anos, por exemplo 1820–1850 para 1832), do lugar certo;
   - `kind: "portrait"`: retrato da pessoa em causa, o mais perto possível da data do evento;
   - `kind: "modern"`: fotografia atual do **mesmo lugar**, só quando a paisagem ou o edifício existiam na época. Nos créditos aparece sempre como foto atual.
11. Nunca usar imagens de outro lugar ou de outra época "parecidas" (ex.: o Beagle pintado por Conrad Martens na América do Sul não serve para Santiago).
12. As imagens **nunca podem ter texto de exemplo** (placeholders, lorem ipsum, marcas de água de bancos de imagens, legendas falsas). Nada de imagens geradas por IA.
13. Só imagens com licença livre ou domínio público, descarregadas com `npm run images -- <slug>`, que regista autor e licença no `post.json`. **A página é monetizada (Estrelas do Facebook, desde 2026-12-03):** nunca licenças não comerciais (NC) nem sem derivados (ND), nem música gravada com direitos; o `isFreeLicense` recusa-as no download e no `validate`. Um pedido de autorização a um titular diz que a página recebe Estrelas, e `credit.permission` regista que a autorização cobre isso (o `validate` avisa enquanto não registar).

### Regras de fontes e correções
14. **A Wikipédia é só ponto de partida, nunca fonte final.** Serve para encontrar fontes; um URL `wikipedia.org` em `sources[]` é erro.
15. **Ordem de prioridade das fontes** (`type` em cada fonte):
    1. instituições cabo-verdianas (`institucional-cv`): ASA, câmaras municipais, Arquivo Nacional, Instituto do Património Cultural, Boletim Oficial, revistas e livros locais;
    2. fontes académicas (`académica`) e outras instituições, como museus, arquivos e organismos estrangeiros (`institucional`);
    3. imprensa (`imprensa`) e sites gerais (`geral`).
    Antes da web, procura em `content/sources/` (`npm run sources -- <tema>`): os documentos guardados pelo Elton vêm primeiro e citam-se com `file` e `pages`. Um facto só com imprensa ou sites gerais dá aviso.
16. **Ligações entre o presente e a origem verificam-se à parte.** Qualquer frase que ligue um lugar ou edifício atual à sua origem histórica ("o aeroporto atual é", "a igreja onde", "hoje é") precisa de um facto próprio com `presentLink: true` e 2 fontes. É aqui que a simplificação mais engana.
17. **Fases e versões contam-se, não se simplificam.** Quando um facto tem várias fases (ex.: aeroporto do Sal: 1939, 1949, 1963–66) ou as fontes dão versões diferentes, o post diz isso.
18. **Enquadramento.** Quando o post toca em períodos coloniais ou figuras políticas (Salazar, Mussolini, ditadura, colonialismo, escravatura, independência), o `post.json` leva `framing` (uma frase em kea, pt e en) que fecha cada língua da descrição, sem qualquer tom de elogio a esses regimes.
19. **Correções.** Cada correção feita depois de publicar entra em `content/corrections.md` (post, o que estava errado, causa, fonte, o que mudou, data) e em `corrections[]` do `post.json`. O `/plan`, o `/produce` e o `npm run validate` leem esse ficheiro: um tema corrigido só se trata na versão corrigida.

## Fluxo de um post

```bash
npm run sources -- <tema>                  # documentos guardados e correções do tema (primeiro!)
npm run images:search -- "Porto Praya"     # procurar candidatas no Commons
npm run images -- <slug>                   # descarregar + registar autor/licença
npm run narrate -- <slug>                  # estima a duração; se couber no formato, gera a narração (eleven_v3)
npm run validate -- <slug>                 # verificar as regras acima
npm run studio                             # pré-visualizar
npm run render -- <slug>                   # out/<slug>.mp4 + out/<slug>.cover.png (verifica 1080x1920 e duração)
npm run caption -- <slug>                  # out/<slug>.caption.txt
npm run youtube -- <slug> --dry-run        # out/<slug>.youtube.txt (título, descrição, tags do Short)
npm run youtube -- <slug> --approve        # depois de publicar no Instagram e com o OK do Elton: envia o reel como Short
/metrics sync                               # depois de publicar: recolhe as estatísticas de todos os posts (API ou --csv)
/metrics <slug>                            # o mesmo, à mão, para um post
```

`npm run validate -- <slug> --publish` falha enquanto o crioulo não estiver revisto.

**YouTube Shorts (desde 2026-11-17):** todos os reels vão também para o canal do YouTube como Shorts, com `npm run youtube` (README, "YouTube"). Um reel de cada vez e só com `--approve`, dado pelo Elton para esse reel. Enquanto o projeto da API não passar a auditoria da Google, os vídeos ficam privados e o Elton torna-os públicos no YouTube Studio. A descrição do YouTube põe o português primeiro e leva as fontes com ligações e os créditos das imagens; `youtube.title` no `post.json` muda o título (por omissão, `title`).

## Estilo dos reels
As regras de duração, gancho e fecho estão em "Regras de reels" (no fim) e mandam sobre tudo o resto.
- **Estrutura fixa** (`script` com `hook`, `body`, `cta`) e **`format`**: `"story"` (30–45 s, o principal) ou `"short"` (10–15 s, teaser para o Instagram). Ver "Regras de reels".
- **Voz com energia:** `narration.stability: 0.5` (o Elton preferiu esta à 0 no post do Sal), `tempo: 1.1`–`1.2` e `maxPause: 0.3`. A vida vem do texto: frases com "!", perguntas ao público, palavras-chave em MAIÚSCULAS (no gancho ficam a amarelo) e etiquetas como [excited], [enthusiastic], [amazed]. Evitar reticências e [dramatic], que deixam a voz arrastada.
- **Dinâmico:** cada segmento do `body` tem uma `transition` (whip, slide, zoom, flash) e, quando fizer sentido, `overlays` que aparecem quando a palavra é dita: `badge` (datas), `counter` (números), `pin` (lugares), `icon`, `route` (mapa com pontos reais, sem costas desenhadas), `planes`. Todo o texto dos overlays tem de ser um facto verificado.
- **Imagens sempre a ecrã inteiro:** nada de `"fit": "blur"` nos posts novos (o validador recusa). Se uma imagem fica demasiado ampliada, o validador avisa: procurar outra.
- A v1 de um post refeito guarda-se em `content/posts/<slug>/v1/` e `out/<slug>.v1.mp4`.
- **Linha em inglês (desde 2026-11-16, primeiro post: baleeiros da Brava em colaboração com o Cape Verdean Museum):** quando o parceiro e o seu público falam inglês, cada frase do guião pode ter `en` (gancho, corpo e `cta`). A narração e as legendas palavra a palavra continuam em português; o `en` aparece mais pequeno: no gancho e na capa dentro da caixa, por baixo do português (`cover.en` muda só a capa), e no resto como uma linha com a frase inteira por baixo das legendas (`video/src/EnglishLine.tsx`). Só entra nos posts que o tiverem; a tradução usa só os factos do guião.
- **Pronúncia de nomes (desde 2026-11-16, primeiro post: B.Léza):** quando um nome não se lê como se escreve, `narration.say` diz à voz como o ler, ex.: `{ "B.Léza": "Bê Léza", "B.LÉZA": "BÊ LÉZA" }` (o B lido como letra) (a mesma palavra em maiúsculas é outra entrada). A voz recebe a forma dita e as legendas ficam com a forma escrita; a forma dita pode ter mais palavras, mas a chave tem de estar dentro de uma só palavra escrita. Nomes cabo-verdianos de pessoas e lugares confirmam-se com o Elton antes de narrar, sobretudo em posts com parceiros.

Exemplo de guião de um post novo:

```json
"format": "short",   // exemplo de teaser; os posts principais usam "story"
"script": {
  "hook": { "id": "hook", "image": "i-amer", "text": "[excited] MUSSOLINI construiu um aeroporto em Cabo Verde!" },
  "body": [
    { "id": "s1", "image": "deserto-sal", "transition": "whip", "text": "Em 1939, a Itália fez uma pista no Sal para voar até ao Brasil. Hoje é o Aeroporto Amílcar Cabral!",
      "overlays": [{ "type": "badge", "at": "1939", "text": "1939" }] }
  ],
  "cta": { "text": "[excited] Comenta se já conhecias!" }
}
```

O `hook` é uma frase só, mostrada em texto grande desde o frame 0 (`screenText` muda o texto do ecrã sem mudar a narração; `textAt: "top"` sobe a caixa quando a cara está em baixo — por omissão fica no terço inferior para não tapar caras). O `body` tem 2 a 4 frases no total. O `cta` é uma frase que começa por "Comenta" ou "Partilha" (`CTA_VERBS`) e aparece sobre a imagem da bandeira.

## Carrosséis
- Um post só de carrossel tem `"format": "carousel"` no `post.json` (sem `narration` nem `script`) e os slides em `content/posts/<slug>/carousel.json` (`image`, `fit`, `kicker`, `text`, `big`, `question` no último). Um carrossel que reaproveita um reel vive na pasta desse reel.
- **Desde 2026-11-11** (para o carrossel chegar a quem não nos segue, que no Instagram vem de guardados e de tempo nos slides): **8–10 slides** (4–7 ainda passam, com aviso, para os antigos). Slide 1 = gancho (`big`); slide 2 = **segundo gancho** (`big`, também com "desliza →"), porque o Instagram volta a mostrar o carrossel a partir do 2.º slide; penúltimo = resumo (`summary: true`, que não conta na numeração da lista); último = pergunta, com o rodapé "Guarda para mais tarde".
- `style` no `carousel.json` e no item do plano: `historia` (por omissão), `lista` (o rótulo fica "3 / 8 · …", contando os slides entre os ganchos e o último) ou `cronologia` (linha do tempo em baixo, com o ano de cada `kicker`; `timeline: { from, to }` muda as pontas). Por semana, pelo menos 1 dos 2 carrosséis é `lista` ou `cronologia`; esses levam na descrição "🔖 Guarda este post…". Cada item de uma lista ou cronologia é um facto com 2 fontes. O `plan:context` separa as métricas por estilo (e mostra os guardados) para ver se funcionam melhor.
- `npm run carousel -- <slug>` gera `out/<slug>.carrossel/01.png…` (1080x1350), `caption.txt` e `facebook.txt`. O destaque a amarelo marca-se com `*assim*`. Factos e fontes extra do carrossel ficam no `carousel.json` e também precisam de 2 fontes.

## Métricas
Cada post publicado guarda em `metrics[]` uma recolha por cada vez que se veem as estatísticas: `collectedAt`, `platform`, `views`, `reach`, `avgWatchTimeSec`, `retention3s` (%), `followersGained`. Grava-se com `/metrics sync` (`npm run metrics:sync`: Graph API da Meta, ou `--csv=` com o export do Business Suite; guarda também `source`, `mediaId`, `kind` e os IDs em `published[]`) ou à mão com `/metrics <slug>` (`npm run metrics -- <slug> --views=… --reach=… --avg=… --retention3s=… --followers=…`). A API não dá todos os números (por exemplo, retenção aos 3 s no Instagram como 100 − taxa de perdas e, desde 2026-11-24, no Facebook lida na curva de retenção no segundo 3, que fica sempre em 95–99% e não se compara com o Instagram; por isso o Facebook guarda também `retention10s`, a mesma curva no segundo 10, que é o número a comparar entre reels do Facebook; seguidores não por reel do Instagram): os que faltam ficam em branco, nunca 0. Ver README, "Métricas automáticas". Só o campo `metrics` é escrito; o resto do `post.json` fica igual, também nos posts antigos. Estes dados, junto com `format`, a duração e o tipo de gancho, servem para perceber que temas e formatos funcionam melhor.

Os comentários de um post publicado leem-se com `npm run comments -- <slug>` (Facebook e Instagram, por fio; `--save=<tema>` guarda uma cópia em `content/sources/<tema>/`). São testemunhos (`type: testemunho` no `index.yaml`): pistas e pormenores para o texto do Facebook, nunca fonte de um facto, e ninguém é citado pelo nome sem autorização.

**Responder aos comentários (desde 2026-11-10):** `npm run comments:sync` junta os comentários de todos os posts em `content/comments/<slug>.json` (fora do git: tem nomes de seguidores) e `/comments` escreve rascunhos de resposta com `npm run comments:draft` (regras em `.claude/commands/comments.md`). **Nunca publicar sem aprovação:** só `npm run comments:reply -- <slug> <id> --approve`, uma resposta de cada vez, depois de o Elton a aprovar (no Gestor, "Aprovar e publicar", ou no chat para essa resposta). Nunca mudar `status` nem `reply` à mão. Uma correção trazida num comentário verifica-se com 2 fontes antes de entrar no `corrections.md`; uma ideia vai para o `/plan idea`. Ver README, "Responder aos comentários".

## Planeamento
- `/plan <início> <dias>` propõe um post por dia em `content/plans/<início>.yaml` (`status: proposed`); `/plan approve|reject|move|idea` gere-o; `/produce` faz o próximo `topic_approved` com `production: auto`. Detalhes em `.claude/commands/plan.md` e `produce.md`. Parcerias (desde 2026-11-16): `collab[]` no item regista as páginas convidadas (`name`, `instagram`, `facebook`, `invitedAt`, `via`, `status`: to_invite / invited / accepted / declined / no_answer / tag_only, quando só se identifica a página sem convite); quem envia os convites é o Elton, nunca o Claude. O `plan:check` mostra-as com 🤝 e o `/produce` lembra-as ao publicar. No Instagram há colaboração (o post aparece nos dois perfis); no Facebook só identificação.
- Cada proposta precisa de **2 fontes verificáveis com citação copiada da página** e de uma **verificação no Commons** de que há imagens do lugar e da época certos. Sem isso, a proposta não entra.
- Por semana: 3 reels (maioria story), 2 carrosséis, 1 post de data (ou quiz), 1 reaproveitamento. Nunca a mesma ilha nem categoria em dias seguidos; misturar épocas; encadear temas relacionados (`chain`). **Pelo menos 48 h entre reels** (nunca dois no mesmo dia nem em dias seguidos, também entre planos diferentes): nos dias entre reels vão carrosséis, quizzes ou datas. Decidido a 2026-11-05 para um reel não competir com o anterior enquanto ainda cresce; a confirmar com recolhas diárias do `/metrics sync` (curva de cada reel). Um reel já feito pode sair como imagem: `publishAs: image` no item do plano e a capa em 4:5 com `npx remotion still Cover out/<slug>.feed.png --props='{"slug":"<slug>"}' --height=1350` (o Gestor dá-a em "Descarregar" como `<slug>-imagem-4x5.png`).
- As datas de prioridade `high` de `content/calendar.yaml` têm de ter post nesse dia. As datas só entram no calendário com fonte aberta e citada, e ficam `verified: false` até o Elton confirmar.
- As notas do Facebook são mais longas, primeiro em crioulo e depois em português; o crioulo é rascunho (`keaReviewed: false`).
- `island`, `category` e `era` de cada post feito ficam em `content/ideas.yaml`; o `/produce` acrescenta lá cada post novo.

## Gestor (interface gráfica)
- `npm run gestor` abre `http://localhost:4321` (só em 127.0.0.1). Código em `gestor/`: `server/` (Node + Vite em modo middleware) e `web/` (React).
- Lê e grava os mesmos ficheiros (`post.json`, `carousel.json`, planos, `ideas.yaml`, `calendar.yaml`, `corrections.md`, `content/sources/`). As ações correm os scripts `npm run …` de sempre, e as que precisam de pesquisa ou escrita correm o Claude Code em segundo plano (`claude -p`), com as ferramentas permitidas no ficheiro de cada comando. Nunca `bypassPermissions`. Estas corridas usam o modelo Sonnet (`--model sonnet`, mais barato); para outro, arranca o Gestor com `GESTOR_CLAUDE_MODEL=opus npm run gestor` (ou um id completo).
- O crioulo só fica revisto quando o Elton carrega em "Marcar revisto" (ou marca a caixa no editor). Nem a interface nem o Claude o fazem.
- Nunca lê nem serve o `.env`; só serve ficheiros de `out/` e `content/`.
- Em "Métricas", a "Recolha automática (Meta)" corre o `metrics:sync` (Graph API ou CSV carregado do Business Suite): primeiro simula e mostra a tabela, e só grava com "Gravar estas recolhas". O CSV fica numa pasta temporária fora do projeto. O Gestor não lê o `.env`: se faltar o token, a simulação mostra o erro do script.
- Em "Páginas" (desde 2026-12-02), o tamanho e o crescimento das páginas: seguidores do Facebook, do Instagram e subscritores do YouTube (`content/metrics/accounts.json`, uma fotografia por dia, gravada por `npm run accounts:sync`, que o `metrics:sync` também corre), e o que os posts ganharam no período (7 dias, 28 dias, tudo), somado a partir de `metrics[]` e das estatísticas dos Shorts. A primeira recolha trouxe ~30 dias de histórico da Meta; no Instagram esse histórico é uma estimativa (só há seguidores novos por dia). Cada post da lista abre as "Métricas" desse post.
- Em "Comentários", os comentários de todos os posts com os rascunhos do Claude: "Aprovar e publicar" (com confirmação) é o único caminho para publicar uma resposta. O `/api/run` recusa o `comments:reply`, e o Gestor não serve `content/comments/`.
- No resumo de cada post, "Descarregar" dá cada ficheiro a publicar (vídeo, capa, slides, textos do Instagram e do Facebook) ou tudo num `<slug>.zip`, com nomes claros. Versões antigas e takes de narração não entram.

## Técnico
- **Ficheiros pesados no R2 (desde 2026-12-10):** imagens, narrações e PDFs de `content/` estão fora do git, num bucket privado do Cloudflare R2; o git guarda `content/assets.lock.json`. `npm run assets:push` depois de produzir, `npm run assets:pull` num computador novo antes do render (README, "Ficheiros no R2"). Chaves `R2_*` no `.env`.
- Narração: ElevenLabs, modelo `eleven_v3`, em português, voz do Adilson (`A26KfvFuSKaMzhhYkSlQ`). Chave em `.env` (`ELEVENLABS_API_KEY`), nunca no código nem em commits.
- Tema visual `theme: { name: "diaspora", to: "<paragem>" }` no `post.json` (cópia do item do plano): as mesmas cores e letras, mais o selo "Semana da Diáspora" e a rota Cabo Verde → destino (`to` é um id da rota `diaspora-2026` em `video/src/route.ts`; sem `to` diz "o mundo"). Nos reels, o selo e a rota ficam por cima do gancho e depois só o selo pequeno até ao fecho; na capa e no 1.º slide do carrossel, selo e rota; nos outros slides, o rodapé "Semana da Diáspora". O fecho (`follow.png`) não muda. Código em `video/src/Diaspora.tsx`.
- Vídeo: 1080x1920, 30 fps; imagens em `cover` com movimento lento; legendas palavra a palavra a partir de `assets/alignment.json` (no gancho, o texto grande substitui as legendas). Usar `focus` na imagem para escolher o enquadramento no corte 9:16.
- A duração estimada usa o ritmo medido nas narrações já feitas (palavras por segundo, mediana); `npm run narrate -- <slug> --ignore-duration` salta a verificação.
- O `publicDir` do Remotion é `content`, por isso os ficheiros são `staticFile("posts/<slug>/assets/...")`.
- **Fecho de todos os vídeos:** o `cta` do guião é o pedido de ação ("Comenta se já conhecias!" ou "Partilha com um amigo de Cabo Verde!") e mostra sempre `content/brand/follow.png` (bandeira com o ponto de interrogação). Nunca usar outra imagem nesse segmento. Os 3 primeiros posts (estrutura antiga) terminam em "Segue o Bô Sabia…" e não se mexem.

## Regras de reels (desde 2026-10-25, confirmadas a 2026-11-05)

> **Confirmadas a 2026-11-05** com os 5 reels "história" seguintes (registo e números em `content/experiments.yaml`). O público está sobretudo no Facebook (pessoas mais velhas, com memórias próprias, que leem a descrição inteira, comentam longo e partilham documentos e fotografias) e prefere histórias bem contadas com pormenores a vídeos curtos só com gancho. No Instagram, os reels "história" retiveram em média 59% aos 3 s, contra 30–36% antes. No Facebook o tema pesa mais do que o formato no total de visualizações.

- **Formato "história" é o principal: 30 a 45 segundos.** O corpo tem 4 a 8 frases.
- **Formato "curto" (10–15 s, 2–4 frases) fica como opção para teasers no Instagram.**
- **Formato "longo" (`"format": "long"`, 75–95 s, 10–16 frases): EM TESTE desde 2026-11-06, só para o Facebook** (`content/experiments.yaml`). Só quando há factos verificados e imagens suficientes (pelo menos 8–10, para nenhuma ficar mais de ~10 s no ecrã). A versão "história" guarda-se antes como v1 (`content/posts/<slug>/v1/` com a narração, `out/<slug>.v1.mp4`, `.v1.cover.png` e `.v1.caption.txt`) e é essa que sai no Instagram; o Gestor dá as duas em "Descarregar" (`-facebook-longo.mp4` e `-instagram-curto.*`). Primeiro post: Roma (2026-11-09).
- **Gancho forte e completo no primeiro segundo:** a frase mais surpreendente do post, em texto grande e legível, com a narração a começar no segundo 0. Nunca começar com contexto, nomes ou datas. A surpresa completa numa frase, nunca partida em duas cenas.
- **Temas económicos ou industriais (portos, companhias, comércio, obras) abrem com as pessoas, não com números nem empresas (desde 2026-11-25).** O gancho e a capa mostram quem lá trabalhou ou viveu (um nome, uma frase, uma foto com gente); os números e as companhias vêm depois, em poucas frases, e o lado humano ocupa a maior parte do corpo. A narração fica dentro dos 45 s do formato "história". Origem: o Porto Grande (2026-11-23) abriu com "2000 navios por ano", capa sem pessoas, metade do corpo com Royal Mail, Miller, Cory e Wilson, e 50,6 s de narração; ficou com 43,4% aos 10 s no Facebook (os outros reels recentes: 54–67%) e 11,7 s de tempo médio. Ainda é uma lição tirada de um só reel: confirmar com o próximo tema deste tipo.
- **Pelo menos 2 pormenores concretos e humanos em cada guião:** nomes, números, objetos, expressões da época (é o tipo de coisa como o "aeroporto de papelão" ou os 800 trabalhadores de São Nicolau, que os seguidores reconhecem e comentam). São factos como os outros: cada pormenor tem `detail: true` em `facts[]` e **2 fontes**. Os dois exemplos acima ainda não estão confirmados em fontes; não se usam até estarem.
- **Facebook:** o texto do Facebook (`facebook` no `post.json`, sai em `out/<slug>.facebook.txt`) pode ser mais longo e detalhado do que a descrição do Instagram, com o crioulo e o português à frente (inglês opcional, no fim), e leva o enquadramento, as fontes e os créditos.
- **Todo o post termina com um convite explícito a partilhar memórias de família** ("quem lá trabalhou, quem se lembra, quem tem fotografias"): na pergunta final da descrição, no fim do texto do Facebook e, nos reels, na frase de ação (ex.: "Comenta se alguém da tua família se lembra!").
- Formato 1080x1920 (9:16) obrigatório, com as imagens a preencher o ecrã. Zero barras pretas.
- Capa (thumbnail): frame com o texto do gancho, exportado como imagem separada. **Desde 2026-11-14** (Roterdão: uma foto atual de um jardim ao sol pareceu post de turismo e teve só 59% de retenção aos 3 s, contra 69–70% com capas de época ou paisagens fortes): a capa é uma **foto de época ou um retrato, de preferência com pessoas**, para parecer documentário; uma foto atual só se for uma paisagem forte (falésias, mar, céu carregado). Se o gancho do vídeo usa outra imagem, `cover: { image, text?, textAt? }` no `post.json` muda só a capa (o Instagram aceita a capa à parte do vídeo). O `validate` avisa quando a capa é uma foto atual e o post tem imagens de época.
- Métrica alvo: mais de 50% de retenção aos 3 segundos; e, no Facebook, comentários e partilhas.

### Regras anteriores (substituídas, guardadas para comparar)
- Duração máxima 30 segundos; formato curto preferido (10 a 15 segundos, um gancho e um facto); o detalhe ia só para a descrição; frase final "Comenta se já conhecias" ou "Partilha com um amigo de Cabo Verde".
