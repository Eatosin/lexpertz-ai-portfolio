#!/usr/bin/env node
/**
 * Humanizer scan: a deterministic pre-publish check for the strongest
 * "signs of AI writing" in this repo's prose.
 *
 * It is the cheap half of the `/humanizer` skill: it cannot rewrite a
 * paragraph, but it can stop a post that still carries the structural tells
 * the skill is meant to remove. Run it before `npm run build` and in CI.
 *
 *   node .dsh/bin/humanize-scan.mjs                 # content/insights
 *   node .dsh/bin/humanize-scan.mjs --site          # site copy modules
 *   node .dsh/bin/humanize-scan.mjs --all           # both
 *   node .dsh/bin/humanize-scan.mjs --strict        # exit 1 on strong tells
 *   node .dsh/bin/humanize-scan.mjs --json          # machine-readable
 *
 * Strong tells (strict mode fails): staged contrasts, closers, aphorisms,
 * run-ups, chatbot residue, inflated significance, em/en dashes and curly
 * quotes. Weak tells (stock words, sales language, bold density, repeated
 * openings) are reported but do not fail the build.
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CONTENT_DIR = path.join(ROOT, "content", "insights");

/** Site copy: the modules and route/component files that carry marketing prose. */
const SITE_FILES = [
  "src/content/services.ts",
  "src/content/case-studies.ts",
  "src/content/team.ts",
  "src/content/featured-stats.ts",
  "src/content/process.ts",
  "src/lib/constants.ts",
  "src/app/page.tsx",
  "src/app/layout.tsx",
  "src/app/(marketing)/about/page.tsx",
  "src/app/(marketing)/contact/page.tsx",
  "src/app/(marketing)/case-studies/page.tsx",
  "src/app/(marketing)/case-studies/[slug]/page.tsx",
  "src/app/(marketing)/insights/page.tsx",
  "src/app/(marketing)/insights/[slug]/page.tsx",
  "src/app/(marketing)/services/page.tsx",
  "src/app/(marketing)/services/[slug]/page.tsx",
  "src/app/(marketing)/privacy/page.tsx",
  "src/app/(marketing)/resources/rag-permission-test-kit/page.tsx",
  "src/app/products/axiom-verify/page.tsx",
  "src/components/sections/hero-cinematic.tsx",
  "src/components/sections/featured-stats-section.tsx",
  "src/components/sections/cta-section.tsx",
  "src/components/sections/services-grid.tsx",
  "src/components/sections/process-section.tsx",
  "src/components/sections/case-study-card.tsx",
  "src/components/sections/insights-preview.tsx",
  "src/components/sections/team-section.tsx",
  "src/components/layout/footer.tsx",
  "src/components/layout/navbar.tsx",
  "src/components/layout/mobile-menu.tsx",
  "src/components/blog/inline-capture.tsx",
  "src/components/blog/author-card.tsx",
];

const STRONG = [
  {
    id: "not-x-but-y",
    message: "staged contrast (not just / not only / it's not X, it's Y)",
    re: /\bnot\s+(?:just|only|merely)\b|\bisn['’]?t\s+(?:just|about|merely)\b|\bit['’]s\s+not\s+[^.!?\n]{2,90}[,.;]\s*it['’]s\b|\bthis\s+does\s+not\s+mean\b[^.!?\n]{2,110}\.\s*it\s+means\b/gi,
  },
  {
    id: "closer",
    message: "one-line closer that restates the point",
    re: /\b(?:let\s+that\s+sink\s+in|read\s+that\s+again|that\s+is\s+the\s+real\s+win|that\s+distinction\s+matters|the\s+future\s+looks\s+bright|exciting\s+times\s+(?:lie\s+)?ahead|the\s+real\s+win)\b/gi,
  },
  {
    id: "saying",
    message: "aphorism or hidden-truth framing",
    re: /\b(?:at\s+its\s+core|the\s+real\s+question\s+is|what\s+really\s+matters|the\s+heart\s+of\s+the\s+matter|the\s+deeper\s+issue|is\s+the\s+language\s+of|is\s+the\s+currency\s+of|fundamentally)\b/gi,
  },
  {
    id: "run-up",
    message: "staged run-up before the point",
    re: /\b(?:let['’]?s\s+dive|let['’]?s\s+explore|let['’]?s\s+break\s+this\s+down|here['’]?s\s+what\s+you\s+need\s+to\s+know|without\s+further\s+ado|here['’]?s\s+the\s+thing|the\s+thing\s+is|let['’]?s\s+be\s+honest|real\s+talk|honestly\?|the\s+hard\s+part\s+is|the\s+part\s+that\s+matters)\b/gi,
  },
  {
    id: "arguing-no-one",
    message: "argues with an objection the text never raises",
    re: /\b(?:i['’]?m\s+not\s+saying|to\s+be\s+clear|don['’]?t\s+get\s+me\s+wrong|this\s+is\s+not\s+to\s+say|a\s+tempting\s+approach|one\s+might\s+be\s+tempted|you\s+might\s+think|it\s+would\s+be\s+easy\s+to)\b/gi,
  },
  {
    id: "chatbot",
    message: "chatbot residue",
    re: /\b(?:great\s+question|i\s+hope\s+this\s+helps|let\s+me\s+know\s+if\s+you|would\s+you\s+like\s+me\s+to|of\s+course!|certainly!|you['’]?re\s+absolutely\s+right)\b/gi,
  },
  {
    id: "inflated",
    message: "inflated significance",
    re: /\b(?:stands?\s+as\s+a\s+testament|a\s+testament\s+to|pivotal\s+moment|plays?\s+a\s+key\s+role|underscores?\s+its\s+importance|setting\s+the\s+stage\s+for|evolving\s+landscape|indelible\s+mark|continues?\s+to\s+thrive)\b/gi,
  },
  {
    id: "dash",
    message: "em or en dash (use a period, comma, colon, or parentheses)",
    re: /[—–]/g,
  },
  {
    id: "curly-quote",
    message: "curly quotation mark (use a straight quote)",
    re: /[“”‘’]/g,
  },
];

const WARN = [
  {
    id: "stock-word",
    message: "overused AI word",
    re: /\b(?:delve|testament|tapestry|landscape|showcase|pivotal|underscore|intricate|meticulous|seamless|garner|bolster|vibrant|realm|unlock|leverage|robust|in\s+the\s+heart\s+of|nestled|breathtaking|must-visit)\b/gi,
  },
  {
    id: "shallow-ing",
    message: "shallow -ing phrase",
    re: /\b(?:highlighting|underscoring|emphasizing|ensuring|reflecting|symbolizing|contributing\s+to|cultivating|fostering|encompassing|showcasing)\b/gi,
  },
  {
    id: "vague-link",
    message: "vague connection (say how the two things relate)",
    re: /\b(?:associated\s+with|in\s+association\s+with|in\s+connection\s+with|linked\s+to|tied\s+to)\b/gi,
  },
  {
    id: "is-avoidance",
    message: "long verb where is/are/has would be clearer",
    re: /\b(?:serves?\s+as|stands?\s+as|functions?\s+as|operates?\s+as|boasts?)\b/gi,
  },
  {
    id: "stacked-qualifier",
    message: "stacked qualifier",
    re: /\b(?:could\s+potentially|might\s+arguably|to\s+be\s+fair|it['’]?s\s+also\s+possible|in\s+some\s+cases\s+it\s+may)\b/gi,
  },
  {
    id: "negation-list",
    message: "negation list (say what does happen)",
    re: /\bno\s+[a-z][a-z-]+,\s*no\s+[a-z][a-z-]+/gi,
  },
  {
    id: "self-reference",
    message: "describes the document instead of the subject",
    re: /\b(?:this\s+article|this\s+post|this\s+section|the\s+table\s+below|this\s+guide)\b/gi,
  },
  {
    id: "knowledge-limit",
    message: "knowledge-limit disclaimer or guess",
    re: /\b(?:as\s+of\s+my\s+last|training\s+data|available\s+sources|not\s+publicly\s+available|it\s+is\s+believed)\b/gi,
  },
  {
    id: "rather-than",
    message: "contrast phrased with 'rather than' (often fine, check it earns its place)",
    re: /\brather\s+than\b/gi,
  },
];

const args = process.argv.slice(2);
const strict = args.includes("--strict");
const asJson = args.includes("--json");
const includeSite = args.includes("--site") || args.includes("--all");
const includeContent = args.includes("--all") || !args.includes("--site");
const explicit = args.filter((a) => !a.startsWith("--"));

function walkMarkdown(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walkMarkdown(full);
      return entry.name.endsWith(".md") ? [full] : [];
    })
    .sort();
}

function maskedMarkdown(raw) {
  const lines = raw.split("\n");
  let inFence = false;
  let boldPairs = 0;
  const masked = lines.map((line) => {
    const fence = /^\s*```/.test(line);
    if (fence) {
      inFence = !inFence;
      return " ".repeat(line.length);
    }
    if (inFence) return " ".repeat(line.length);

    boldPairs += (line.match(/\*\*[^*]+\*\*/g) || []).length;

    const blank = (text) => " ".repeat(text.length);
    return line
      .replace(/`[^`]*`/g, blank)
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, (m, alt) => alt + " ".repeat(Math.max(0, m.length - alt.length)))
      .replace(/\[([^\]]*)\]\([^)]*\)/g, (m, text) => text + " ".repeat(Math.max(0, m.length - text.length)))
      .replace(/<https?:\/\/[^>]*>/g, blank)
      .replace(/https?:\/\/\S+/g, blank)
      .replace(/<[^>]+>/g, blank);
  });
  return { text: masked.join("\n"), boldPairs };
}

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (text.charCodeAt(i) === 10) line += 1;
  return line;
}

function excerptOf(rawLines, line, match) {
  const source = rawLines[line - 1] ?? "";
  const clean = source.replace(/\s+/g, " ").trim();
  if (clean.length <= 150) return clean;
  const at = clean.toLowerCase().indexOf(match.toLowerCase().slice(0, 30));
  const start = Math.max(0, at < 0 ? 0 : at - 40);
  return `${start > 0 ? "…" : ""}${clean.slice(start, start + 140)}${start + 140 < clean.length ? "…" : ""}`;
}

function scanText(raw, file) {
  const { text: masked, boldPairs } = maskedMarkdown(raw);
  const rawLines = raw.split("\n");
  const issues = [];
  const seen = new Set();

  const add = (severity, id, message, match, index) => {
    const line = lineAt(masked, index);
    const key = `${severity}:${id}:${line}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push({
      file,
      line,
      severity,
      id,
      message,
      excerpt: excerptOf(rawLines, line, match),
    });
  };

  for (const pattern of STRONG) {
    for (const match of masked.matchAll(pattern.re)) {
      add("strong", pattern.id, pattern.message, match[0], match.index ?? 0);
    }
  }
  for (const pattern of WARN) {
    for (const match of masked.matchAll(pattern.re)) {
      add("warn", pattern.id, pattern.message, match[0], match.index ?? 0);
    }
  }

  const words = raw.trim() ? raw.trim().split(/\s+/).length : 0;
  const boldPer1000 = words > 0 ? (boldPairs * 1000) / words : 0;
  if (boldPer1000 > 10) {
    issues.push({
      file,
      line: 0,
      severity: "warn",
      id: "bold-density",
      message: `bold labels are dense (${boldPairs} pairs, ${boldPer1000.toFixed(1)} per 1,000 words)`,
      excerpt: "",
    });
  }

  // Three or more consecutive sentences opening on the same word. Compare
  // inside prose paragraphs only: bullets, headings, tables, and quotes start
  // with markup, not with the writer's chosen subject.
  const paragraphs = raw
    .replace(/```[\s\S]*?```/g, " ")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !/^(?:#|\||-|\*|>|\d+\.)/.test(p));
  for (const paragraph of paragraphs) {
    const sentences = paragraph
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 12);
    let run = 1;
    for (let i = 1; i < sentences.length; i += 1) {
      const prev = sentences[i - 1].split(/\s+/)[0]?.toLowerCase();
      const next = sentences[i].split(/\s+/)[0]?.toLowerCase();
      run = prev && prev === next ? run + 1 : 1;
      if (run === 3) {
        issues.push({
          file,
          line: 0,
          severity: "warn",
          id: "repeated-opening",
          message: `three sentences in a row open with "${prev}"`,
          excerpt: sentences[i].slice(0, 120),
        });
        break;
      }
    }
  }

  return { file, words, issues };
}

function extractTsSegments(raw) {
  const withoutBlockComments = raw.replace(/\/\*[\s\S]*?\*\//g, (m) =>
    m.replace(/[^\n]/g, " ")
  );
  const segments = [];
  const push = (value, index) => {
    const clean = value.replace(/\\n/g, " ").replace(/\s+/g, " ").trim();
    if (clean.length < 24) return;
    if (!/[a-z]/i.test(clean)) return;
    if (!/\s/.test(clean)) return;
    if (/^(?:https?:|mailto:|\/|#|\{)/.test(clean)) return;
    if (/className|aria-|data-|https?:|@\//.test(clean)) return;
    segments.push({ value: clean, index });
  };

  for (const match of withoutBlockComments.matchAll(/`(?:[^`\\]|\\.)*`/g)) {
    push(match[0].slice(1, -1), match.index ?? 0);
  }
  for (const match of withoutBlockComments.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g)) {
    push(match[0].slice(1, -1), match.index ?? 0);
  }
  for (const match of withoutBlockComments.matchAll(/>([^<>{}]{24,})</g)) {
    push(match[1], (match.index ?? 0) + 1);
  }
  return segments;
}

function scanSiteFile(file) {
  const raw = fs.readFileSync(file, "utf8");
  const segments = extractTsSegments(raw);
  const issues = [];
  const seen = new Set();
  for (const segment of segments) {
    const line = lineAt(raw, segment.index);
    for (const pattern of [...STRONG, ...WARN]) {
      if (!pattern.re.test(segment.value)) continue;
      pattern.re.lastIndex = 0;
      const match = segment.value.match(pattern.re);
      if (!match) continue;
      const severity = STRONG.includes(pattern) ? "strong" : "warn";
      const key = `${severity}:${pattern.id}:${line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      issues.push({
        file,
        line,
        severity,
        id: pattern.id,
        message: pattern.message,
        excerpt: segment.value.slice(0, 150),
      });
    }
  }
  return {
    file,
    words: segments.reduce((sum, s) => sum + s.value.split(/\s+/).length, 0),
    issues,
  };
}

function collectFiles() {
  if (explicit.length > 0) {
    return explicit.flatMap((target) => {
      const full = path.resolve(ROOT, target);
      if (!fs.existsSync(full)) throw new Error(`No such path: ${target}`);
      return fs.statSync(full).isDirectory() ? walkMarkdown(full) : [full];
    });
  }
  const files = [];
  if (includeContent) files.push(...walkMarkdown(CONTENT_DIR));
  if (includeSite) {
    files.push(...SITE_FILES.map((f) => path.join(ROOT, f)).filter((f) => fs.existsSync(f)));
  }
  return files;
}

function relative(file) {
  return path.relative(ROOT, file) || file;
}

function main() {
  let files;
  try {
    files = collectFiles();
  } catch (error) {
    process.stderr.write(`humanize-scan: ${error.message}\n`);
    process.exit(2);
  }
  if (files.length === 0) {
    process.stderr.write("humanize-scan: no files matched\n");
    process.exit(2);
  }

  const results = files.map((file) => {
    if (file.endsWith(".md")) return scanText(fs.readFileSync(file, "utf8"), relative(file));
    return scanSiteFile(file);
  });

  const allIssues = results.flatMap((r) => r.issues);
  const strong = allIssues.filter((i) => i.severity === "strong");
  const warn = allIssues.filter((i) => i.severity === "warn");
  const totalWords = results.reduce((sum, r) => sum + r.words, 0);

  if (asJson) {
    process.stdout.write(
      `${JSON.stringify(
        {
          files: results.length,
          words: totalWords,
          strong: strong.length,
          warn: warn.length,
          ok: strong.length === 0,
          issues: allIssues,
        },
        null,
        2
      )}\n`
    );
    process.exit(strict && strong.length > 0 ? 1 : 0);
  }

  const out = [];
  out.push("HUMANIZER SCAN");
  out.push(
    `${results.length} file${results.length === 1 ? "" : "s"}, ${totalWords.toLocaleString()} words`
  );
  out.push("");

  for (const result of results) {
    const fileStrong = result.issues.filter((i) => i.severity === "strong");
    const fileWarn = result.issues.filter((i) => i.severity === "warn");
    if (fileStrong.length === 0 && fileWarn.length === 0) continue;
    out.push(`${relative(result.file)}  (strong ${fileStrong.length}, warn ${fileWarn.length})`);
    for (const issue of [...fileStrong, ...fileWarn]) {
      const tag = issue.severity === "strong" ? "STRONG" : "warn  ";
      out.push(`  ${tag} L${String(issue.line).padStart(4, "0")}  ${issue.id}: ${issue.message}`);
      if (issue.excerpt) out.push(`         ${issue.excerpt}`);
    }
    out.push("");
  }

  const byId = (issues) =>
    Object.entries(
      issues.reduce((counts, issue) => {
        counts[issue.id] = (counts[issue.id] ?? 0) + 1;
        return counts;
      }, {})
    )
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => `${id} ${count}`)
      .join(", ");

  out.push(`strong: ${strong.length}${strong.length ? `  (${byId(strong)})` : ""}`);
  out.push(`warn:   ${warn.length}${warn.length ? `  (${byId(warn)})` : ""}`);
  out.push(
    strong.length === 0
      ? "PASS: no strong AI tells."
      : strict
        ? "FAIL: strong AI tells present. Load /humanizer and fix them before publishing."
        : "NOTE: strong AI tells present. Run with --strict to fail the build."
  );

  process.stdout.write(`${out.join("\n")}\n`);
  process.exit(strict && strong.length > 0 ? 1 : 0);
}

main();
