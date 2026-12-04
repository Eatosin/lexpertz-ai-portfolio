---
type: object
cluster: content-and-insights
universe: live
status: verified
verified: 2026-10-31
commit: bdb621c
entity: src/lib/markdown.ts
---

# Markdown rendering

`src/lib/markdown.ts` compiles a post body to sanitized HTML at build time and estimates reading time.

## Why this shape

Posts can be AI-generated, so the renderer must strip raw HTML rather than trust the author: `remark-rehype` runs without `allowDangerousHtml`, which means `<img onerror=...>` in a post is discarded, not injected. The rest of the chain is the smallest set that gives GFM tables, heading anchors, and figure captions, plus a handful of local rehype plugins for site-specific markup.

## Shape

- Pipeline: `remark` → `remark-gfm` → `remark-rehype` → `rehype-slug` → `rehype-autolink-headings` → `rehypeExternalLinks` → `rehypeWrapTables` → `rehypeFigures` → `collectToc` → `rehype-stringify`.
- Local plugins: `rehypeExternalLinks`, `rehypeWrapTables`, `rehypeFigures` (which also reads local SVG dimensions), and `collectToc`.
- `renderMarkdown` is async and returns `{ html, headings }`; `headings` feeds the article TOC and its anchors use the same `rehype-slug` ids.
- `collectToc` handles `h2`/`h3`, skips empty labels, and sets `tabIndex = -1` on each target so a TOC click can focus the section.
- `estimateReadingTime` counts at 225 wpm, after stripping fenced and inline code.

Citations: `src/lib/markdown.ts:151`

## Connected to

- **owns:** body → HTML, reading time
- **owned-by:** [insight-posts](insight-posts.md) calls it from the loader
- **joins:** `@tailwindcss/typography` styles the output; heading ids make deep links work
- **looks-like-but-is-not:** this does not validate frontmatter (that is `src/lib/insights.ts:28`); its only file reads are local SVG headers used to reserve image dimensions

## If you change this

- **Hits:** adding `allowDangerousHtml` reverses the main safety guarantee; adding a remark plugin can change every post's output; changing the wpm constant changes every displayed reading time; removing `rehypeSlug` breaks anchor links and the TOC; changing the heading depth changes the TOC.
- **Does not hit:** the post corpus, frontmatter, routes.

## Surfaces

| Surface | Role |
|---|---|
| `/insights/[slug]` | renders the returned HTML and the extracted TOC |
| post cards | display the reading time |

## See

- Source: `src/lib/markdown.ts`
- Reference: `docs/process/blog-pipeline.md`
