import { redact } from "@/gateway/guard";

/* Bringing a skill in from outside.
 *
 * Zin could export a brief as `<id>.md` (front matter an agent can read, the brief, the shape of
 * the answer) but could not read one back. That is half a format: a method you can carry out but
 * not bring in is a brochure, not a library. OpenMausBot's "install a complete team from one
 * Markdown file" is the other half — and the part worth copying is not the YAML, it is the review:
 * show what the file holds BEFORE creating anything, keep connections off, and take out anything
 * that looks like a secret.
 *
 * So this module does three things and no more:
 *
 *   1. parse — our own format (`--- name/title/when/… ---`), a shelf file (many briefs in one
 *      document), or a foreign skills file (a folder of Markdown from any agent project, which is
 *      usually just a `# title` and prose);
 *   2. clean — anything that matches a secret pattern is replaced, and the count is reported; HTML
 *      and executable payloads are refused rather than stored;
 *   3. describe — one row per skill for the review screen: what it will be called, when it fires,
 *      how long it is, and what was taken out. Nothing is written until the person says yes.
 *
 * The review is not decoration: an imported skill is text that will be put in front of a model on
 * later runs, so the person installing it should see exactly what they are installing. */

export type ParsedSkill = {
  name: string;
  title: string;
  useWhen: string;
  area: string;
  returns: string;
  body: string;
  chars: number;
  /** how many lines were cut because they were not text a skill should carry */
  dropped: number;
};

export type ImportReview = {
  skills: ParsedSkill[];
  /** secret-shaped strings that were replaced, by kind, never by value */
  secrets: { kind: string; count: number }[];
  problems: string[];
  refused: boolean;
  source: "zin" | "shelf" | "foreign";
};

const MAX_FILE = 200_000;
const MAX_SKILLS = 60;
const MAX_BODY = 12_000;

function oneLine(value: string): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .replace(/^["'`]|["'`]$/g, "")
    .trim();
}

/** `key: value`, `key: "value with: colon"` — enough YAML for a skill header, and it never guesses. */
export function parseFrontMatter(text: string): { data: Record<string, string>; body: string } {
  const source = String(text ?? "").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(source);
  if (!match) return { data: {}, body: source.trim() };
  const data: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const pair = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line.trim());
    if (!pair) continue;
    let value = pair[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    /* arrays like [a, b] become "a, b": a skill header carries no structure worth keeping */
    if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1).replace(/["']/g, "");
    data[pair[1].toLowerCase()] = value.trim();
  }
  return { data, body: source.slice(match[0].length).trim() };
}

/** A title from the body when the file has no front matter: the first heading, or the first line. */
export function titleFrom(body: string): string {
  const heading = /^\s*#{1,3}\s+(.+)$/m.exec(body);
  if (heading) return oneLine(heading[1]).slice(0, 120);
  const first = body.split("\n").map((line) => oneLine(line)).find((line) => line.length > 3);
  return (first ?? "Imported skill").slice(0, 120);
}

/** The prose without the scaffolding: headings keep their text, code fences keep their code, the
 *  "how to use this file" trailer our own exports add is not part of the method. */
export function cleanBody(body: string): { body: string; dropped: number } {
  let dropped = 0;
  const withoutTrailer = String(body ?? "").split(/^##\s+How to use this file\s*$/m)[0];
  const kept: string[] = [];
  for (const raw of withoutTrailer.split("\n")) {
    const line = raw.replace(/\s+$/, "");
    /* an imported skill is a text the model reads: not a page, not a program */
    if (/<(script|iframe|object|embed|style)\b/i.test(line) || /^\s*<[a-z!/]/i.test(line)) {
      dropped += 1;
      continue;
    }
    /* a program line: `import x from "y"`, `require(...)`, `eval(...)` — but not the word "import"
       at the start of a sentence, which is a step like any other */
    if (/^\s*import\b.*\bfrom\s+["']|^\s*(require|eval)\s*\(/.test(line)) {
      dropped += 1;
      continue;
    }
    kept.push(line.replace(/^#{1,6}\s+/, "").trim());
  }
  return { body: kept.join("\n").replace(/\n{3,}/g, "\n\n").trim(), dropped };
}

/** A whole document: one skill, or a shelf of them separated by a `---` rule. */
export function splitSkills(text: string): string[] {
  const source = String(text ?? "").replace(/\r\n/g, "\n").trim();
  if (!source) return [];
  /* our own shelf export: a `---` rule, an index, then one `## name (`id`)` section per brief, each
     with `*When:*` under it. The index is not a skill, so only the sections carrying a moment count. */
  if (/\*When:\*/i.test(source)) {
    const sections = source.split(/\n-{3,}\n/).map((part) => part.trim()).filter((part) => /\*When:\*/i.test(part));
    if (sections.length) return sections.slice(0, MAX_SKILLS);
  }
  /* brief after brief, each one starting its own header — with or without a `---` rule between */
  const parts = source.split(/\n-{3,}\n(?=---\n)|\n\n(?=---\n[A-Za-z_][\w-]*\s*:)/);
  if (parts.length > 1) return parts.map((part) => part.trim()).filter(Boolean);
  /* a hand-made file: front matter, then several `# ` headings each with its own prose */
  const { data, body } = parseFrontMatter(source);
  if (!Object.keys(data).length) {
    const headings = body
      .split(/\n(?=#\s+)/)
      .map((part) => part.trim())
      .filter((part) => part.length > 40);
    if (headings.length > 1) return headings;
  }
  return [source];
}

/** `## Quote a joinery job (`quote-a-job`)` — the heading our shelf export writes. */
const SHELF_HEADING = /^\s*#{1,2}\s+(.+?)\s+\(`([\w-]+)`\)\s*$/m;
/** `*When:* …` and `*Returns:* …` — the two labelled lines of the same export. */
const LABEL = (name: string) => new RegExp(`\\*${name}:\\*\\s*(.+)`, "i");

function toParsed(part: string, index: number): ParsedSkill {
  const { data, body } = parseFrontMatter(part);
  const cleaned = cleanBody(body);
  const shelf = SHELF_HEADING.exec(part);
  const whenMark = LABEL("When").exec(part);
  const returnsMark = LABEL("Returns").exec(part);
  const title = oneLine(data.title ?? data.name ?? "") || oneLine(shelf?.[1] ?? "") || titleFrom(cleaned.body);
  const useWhen = oneLine(data.when ?? data.use_when ?? data.description ?? "") || oneLine(whenMark?.[1] ?? "");
  const returns = oneLine(data.returns ?? data.output ?? "") || oneLine(returnsMark?.[1] ?? "");
  const area = oneLine(data.area ?? data.category ?? "");
  return {
    name: oneLine(data.name ?? "") || oneLine(shelf?.[2] ?? "") || `imported-${index + 1}`,
    title: title.slice(0, 120),
    useWhen: useWhen.slice(0, 240),
    area: area.slice(0, 40),
    returns: returns.slice(0, 200),
    body: cleaned.body.slice(0, MAX_BODY),
    chars: Math.min(cleaned.body.length, MAX_BODY),
    dropped: cleaned.dropped,
  };
}

/** The whole review: what will be created, what was taken out, and why it was refused if it was. */
export function reviewImport(text: string): ImportReview {
  const problems: string[] = [];
  const raw = String(text ?? "");
  if (raw.trim().length < 40) problems.push("That file is too short to hold a method (40 characters at least).");
  if (raw.length > MAX_FILE) problems.push(`That file is ${Math.round(raw.length / 1024)} KB — the ceiling is ${MAX_FILE / 1024} KB.`);
  if (/<html|<!doctype html/i.test(raw.slice(0, 400))) problems.push("That is a web page, not a skill file. Save the Markdown itself.");

  const { text: safe, found } = redact(raw);
  const secrets = Object.entries(
    found.reduce<Record<string, number>>((counts, hit) => ({ ...counts, [hit.kind]: (counts[hit.kind] ?? 0) + 1 }), {}),
  ).map(([kind, count]) => ({ kind, count }));

  const parts = splitSkills(safe).slice(0, MAX_SKILLS);
  if (splitSkills(safe).length > MAX_SKILLS) problems.push(`That file holds more than ${MAX_SKILLS} skills — split it.`);

  const skills = parts.map(toParsed).filter((skill) => skill.body.length >= 40);
  if (!skills.length && !problems.length) problems.push("No skill could be read out of that file: it needs a title and at least a paragraph of method.");

  const ours = /^---\nname:/m.test(raw) && /source:\s*Zin/i.test(raw);
  const source: ImportReview["source"] = ours && skills.length <= 1 ? "zin" : /^---\n/m.test(raw) || /\*When:\*/i.test(raw) ? "shelf" : "foreign";

  return { skills, secrets, problems, refused: problems.length > 0, source };
}

/** What the person sees before pressing install — one line per skill, in their language. */
export function reviewLines(review: ImportReview): string[] {
  if (review.refused) return review.problems;
  const lines = review.skills.map(
    (skill) => `${skill.title} — fires when: ${skill.useWhen || "as the text says"} · ${skill.chars} chars${skill.dropped ? ` · ${skill.dropped} line(s) removed` : ""}`,
  );
  if (review.secrets.length) {
    lines.push(`Secrets replaced before anything is saved: ${review.secrets.map((row) => `${row.count} × ${row.kind}`).join(", ")}.`);
  }
  return lines;
}
