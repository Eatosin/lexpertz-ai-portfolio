/**
 * Markdown → HTML pipeline for blog/insight content.
 *
 * Deliberately minimal and server-only: the site is fully static, so posts are
 * compiled at build time from `content/insights/*.md`. No runtime parsing, no
 * client bundle cost, and the output is a plain HTML string we can hand to
 * `dangerouslySetInnerHTML` after sanitization guarantees are documented.
 *
 * Chain: remark-parse → remark-gfm → remark-rehype → rehype-slug →
 *        rehype-autolink-headings → rehype-external-links →
 *        rehype-wrap-tables → rehype-stringify
 *
 * `remark-rehype` runs WITHOUT `allowDangerousHtml`, so raw HTML in a post is
 * dropped rather than passed through. That is the primary XSS guarantee for
 * AI-generated content: a post cannot inject markup the renderer didn't build.
 */

import fs from "node:fs";
import path from "node:path";

import { remark } from "remark";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeStringify from "rehype-stringify";
import { visit, SKIP } from "unist-util-visit";
import type { Root, Element, Nodes } from "hast";

/** One entry in the generated table of contents. */
export type TocHeading = {
  id: string;
  text: string;
  level: 2 | 3;
};

/**
 * Open outbound links in a new tab with `rel="noopener noreferrer"`.
 *
 * Only absolute `http(s)` links are touched — relative anchors and `mailto:`
 * links keep their default behavior. `noopener` prevents the destination from
 * retaining a `window.opener` handle; `noreferrer` also strips the Referer
 * header, which keeps internal URLs out of third-party logs.
 */
function rehypeExternalLinks() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "a") return;
      const href = node.properties?.href;
      if (typeof href !== "string" || !/^https?:\/\//i.test(href)) return;

      node.properties.target = "_blank";
      node.properties.rel = ["noopener", "noreferrer"];
    });
  };
}

/**
 * Wrap tables in a scroll container.
 *
 * A wide table (four or more columns) cannot fit a 375px viewport, and because
 * `table` is a block-level element with intrinsic min-width, it pushes the whole
 * page into horizontal scroll rather than shrinking. Wrapping each table in an
 * overflow container keeps the page width intact and lets the table scroll on
 * its own axis. Done here rather than in CSS-only so `.prose table` styling
 * keeps applying to the table itself.
 */
function rehypeWrapTables() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element, index, parent) => {
      if (node.tagName !== "table" || !parent || typeof index !== "number") {
        return;
      }

      const wrapper: Element = {
        type: "element",
        tagName: "div",
        properties: { className: ["table-wrap"] },
        children: [node],
      };

      parent.children[index] = wrapper;
      return SKIP;
    });
  };
}

/**
 * Read an SVG's intrinsic dimensions from `/public`.
 *
 * Markdown images carry no width/height, so a lazy-loaded diagram starts at
 * zero height and pushes every heading below it when it loads. That is a CLS
 * source in normal reading and a real navigation bug for the TOC: a smooth
 * scroll can land hundreds of pixels above a heading that shifted mid-flight.
 * Reserving the aspect ratio fixes both.
 */
function readSvgDimensions(src: unknown): { width: number; height: number } | null {
  if (typeof src !== "string" || !src.startsWith("/") || !src.endsWith(".svg")) {
    return null;
  }

  try {
    const file = fs
      .readFileSync(path.join(process.cwd(), "public", src), "utf8")
      .slice(0, 2_000);

    const width = file.match(/\bwidth="(\d+)"/)?.[1];
    const height = file.match(/\bheight="(\d+)"/)?.[1];
    if (width && height) {
      return { width: Number(width), height: Number(height) };
    }

    const viewBox = file.match(/\bviewBox="0 0 (\d+) (\d+)"/);
    if (viewBox) {
      return { width: Number(viewBox[1]), height: Number(viewBox[2]) };
    }
  } catch {
    // Missing or unreadable asset: leave the image without dimensions rather
    // than failing the build for a cosmetic concern.
  }

  return null;
}

/**
 * Wrap body images in a figure with an optional caption.
 *
 * Markdown image titles become captions: `![alt](/x.svg "Figure 1 — ...")`.
 * The title is removed from the `img` so it does not render twice (browsers
 * show `title` as a tooltip). Images are marked lazy + async-decoding so a
 * long post with several diagrams does not block the text.
 */
function rehypeFigures() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element, index, parent) => {
      if (node.tagName !== "img" || !parent || typeof index !== "number") {
        return;
      }

      const title = node.properties?.title;
      const caption =
        typeof title === "string" && title.trim().length > 0 ? title : undefined;

      const dimensions = readSvgDimensions(node.properties?.src);

      node.properties = {
        ...node.properties,
        loading: "lazy",
        decoding: "async",
        ...(dimensions
          ? { width: dimensions.width, height: dimensions.height }
          : {}),
      };
      delete node.properties.title;

      // Link the image to its own source file so a reader on a 375px screen can
      // open the diagram at full resolution. Vector diagrams scale cleanly when
      // opened directly in the browser.
      const src = node.properties?.src;
      const imageNode =
        typeof src === "string"
          ? {
              type: "element" as const,
              tagName: "a",
              properties: {
                href: src,
                target: "_blank",
                rel: ["noopener", "noreferrer"],
                className: ["figure-link"],
                "aria-label": "Open this diagram at full size",
              },
              children: [node],
            }
          : node;

      parent.children[index] = {
        type: "element",
        tagName: "figure",
        properties: { className: ["figure"] },
        children: [
          imageNode,
          ...(caption
            ? [
                {
                  type: "element" as const,
                  tagName: "figcaption",
                  properties: {},
                  children: [{ type: "text" as const, value: caption }],
                },
              ]
            : []),
        ],
      };

      return SKIP;
    });
  };
}

/**
 * Recursively flatten a HAST node to its text content.
 *
 * Used for TOC labels after `rehype-autolink-headings` has wrapped the heading
 * children in an anchor. The wrapper contributes no text of its own, so this
 * yields the same string the reader sees.
 */
function hastText(node: Nodes): string {
  if (node.type === "text") return node.value;
  if ("children" in node) return node.children.map(hastText).join("");
  return "";
}

/**
 * Render a markdown body to sanitized HTML.
 *
 * Also returns the heading outline in document order. Extracting it here —
 * after `rehype-slug` has assigned the IDs — keeps the TOC and the anchor links
 * on exactly the same IDs without parsing the markdown a second time or
 * shipping a client-side parser.
 */
export async function renderMarkdown(
  markdown: string,
): Promise<{ html: string; headings: TocHeading[] }> {
  let headings: TocHeading[] = [];

  const collectToc = () => (tree: Root) => {
    headings = [];

    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "h2" && node.tagName !== "h3") return;

      const id = node.properties?.id;
      if (typeof id !== "string" || id.length === 0) return;

      const text = hastText(node).replace(/\s+/g, " ").trim();
      if (!text) return;

      // Scrollspy targets need to be programmatically focusable so a TOC
      // click can move the reading position without adding a tab stop.
      node.properties.tabIndex = -1;

      headings.push({
        id,
        text,
        level: node.tagName === "h2" ? 2 : 3,
      });
    });
  };

  const file = await remark()
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypeAutolinkHeadings, {
      behavior: "wrap",
      properties: {
        className: ["heading-anchor"],
      },
    })
    .use(rehypeExternalLinks)
    .use(rehypeWrapTables)
    .use(rehypeFigures)
    .use(collectToc)
    .use(rehypeStringify)
    .process(markdown);

  return { html: String(file), headings };
}

/**
 * Words per minute for reading-time estimation. 225 is the median adult
 * silent-reading rate for technical prose; long-form engineering posts skew
 * slower, so this is a deliberate upper bound rather than the 265 fast-read
 * figure commonly used.
 */
const WORDS_PER_MINUTE = 225;

/**
 * Estimate reading time from a markdown body.
 *
 * Strips fenced code blocks and inline code before counting: code is scanned,
 * not read, and counting `const foo = bar` as prose inflates the estimate by
 * minutes on technical posts.
 */
export function estimateReadingTime(markdown: string): number {
  const prose = markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`]*`/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_~|-]/g, " ");

  const words = prose.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}
