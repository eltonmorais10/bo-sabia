# Documentos de referência

Páginas de revistas, livros, relatórios e outros documentos que o Elton guarda para o projeto. O pipeline procura aqui **antes** da web (`npm run sources -- <tema>`), e estas fontes têm prioridade sobre imprensa e sites gerais (CLAUDE.md, "Regras de fontes e correções").

- Uma pasta por tema: `content/sources/<tema>/`.
- Em cada pasta, um `index.yaml` com o tema, palavras-chave e a lista de documentos:

```yaml
tema: aeroporto do sal
keywords: [aeroporto amílcar cabral, espargos, lati]
documents:
  - file: asa-25-anos-p12.pdf      # nome do ficheiro nesta pasta
    title: Revista ASA – 25 anos
    publisher: ASA – Aeroportos e Segurança Aérea de Cabo Verde
    year: 2009
    pages: "12-15"
    type: institucional-cv
    supports: as três fases do aeroporto (1939, 1949, 1963–66)
```

- Num `post.json`, um documento cita-se com `file` (caminho a partir de `content/sources/`) e `pages`, e `url: ""` se não houver versão online. O validador confirma que o ficheiro existe.
- Um documento só sustenta um facto depois de ter sido lido; o `index.yaml` diz o que cada página confirma.
