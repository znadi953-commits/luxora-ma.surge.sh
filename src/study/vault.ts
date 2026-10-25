import { askJson } from "@/agent/json";
import type { ChatMessage } from "@/router/engine";
import { readPage } from "@/router/web";

/* A study vault from any document, after tutor-skills (MIT, © 2026 tak).

   tutor-skills' loop is the good part: a source becomes a StudyVault — one map of contents, one
   note per area, the traps people fall into — and then a tutor quizzes you on it, four questions a
   round, with the correct answer never hinted at, tracking what you actually know per *concept*
   and re-drilling the weak ones. It does that with a file system and an Obsidian vault; Zin has
   one serverless function and the browser's localStorage.

   So the vault is generated here (notes + questions), the answering and the progress live in the
   page, and the vault downloads as Markdown with [[links]] you can open in Obsidian. Nothing is
   copied from tutor-skills' code or templates. */

export type Area = {
  name: string;
  /** what this area is about, in one line */
  gist: string;
  keyPoints: string[];
  detail: string;
  traps: string[];
};

export type VaultQuestion = {
  concept: string;
  area: string;
  difficulty: "easy" | "medium" | "hard";
  question: string;
  options: string[];
  answer: number;
  why: string;
};

export type Vault = {
  ok: true;
  id: string;
  source: { kind: "url" | "text"; label: string; url?: string; chars: number };
  title: string;
  summary: string;
  language: string;
  areas: Area[];
  questions: VaultQuestion[];
  glossary: { term: string; meaning: string }[];
  markdown: string;
  ms: number;
  models: string[];
};

const SOURCE_CHARS = 9_000;

const LANGS: Record<string, string> = {
  darija: "Moroccan Darija in LATIN letters (3=ع, 7=ح, 9=ق, 2=ء); never Arabic script.",
  en: "Simple clear English.",
  fr: "Français simple et clair.",
  ar: "العربية الفصحى المبسطة.",
};

const text = (value: unknown, max = 800): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
const list = (value: unknown, max = 6, chars = 260): string[] =>
  Array.isArray(value) ? value.map((item) => text(item, chars)).filter(Boolean).slice(0, max) : [];

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

/** Markdown vault: a map of contents, one section per area, then the practice questions. */
function toMarkdown(vault: Omit<Vault, "ok" | "markdown" | "id">): string {
  const lines: string[] = [];
  lines.push(`# ${vault.title} — study map`, "");
  lines.push(`> ${vault.summary}`, "");
  lines.push(`**Source:** ${vault.source.label}${vault.source.url ? ` — <${vault.source.url}>` : ""}`, "");
  lines.push("## Map", "");
  lines.push("| Area | What it is | Note |", "| --- | --- | --- |");
  for (const area of vault.areas) lines.push(`| ${area.name} | ${area.gist} | [[${area.name}]] |`);
  lines.push("");
  for (const area of vault.areas) {
    lines.push(`## ${area.name}`, "");
    lines.push(`*${area.gist}*`, "");
    lines.push("**Key points**", "");
    for (const point of area.keyPoints) lines.push(`- ${point}`);
    lines.push("");
    if (area.detail) lines.push(area.detail, "");
    if (area.traps.length) {
      lines.push("**Traps**", "");
      for (const trap of area.traps) lines.push(`- ⚠️ ${trap}`);
      lines.push("");
    }
    const related = vault.areas.filter((other) => other.name !== area.name).map((other) => `[[${other.name}]]`);
    if (related.length) lines.push(`Related: ${related.join(" · ")}`, "");
  }
  if (vault.glossary.length) {
    lines.push("## Glossary", "");
    for (const entry of vault.glossary) lines.push(`- **${entry.term}** — ${entry.meaning}`);
    lines.push("");
  }
  lines.push("## Practice", "");
  vault.questions.forEach((item, index) => {
    lines.push(`${index + 1}. [${item.area} · ${item.difficulty}] ${item.question}`);
    item.options.forEach((option, optionIndex) => lines.push(`   ${optionIndex === item.answer ? "**[x]**" : "[ ]"} ${option}`));
    lines.push(`   <sub>${item.why}</sub>`, "");
  });
  return lines.join("\n");
}

export async function buildVault(input: {
  url?: string;
  text?: string;
  title?: string;
  language?: string;
  signal?: AbortSignal;
}): Promise<Vault | { ok: false; error: string }> {
  const language = input.language && LANGS[input.language] ? input.language : "darija";
  const rule = LANGS[language];
  const started = Date.now();
  const models: string[] = [];

  let body = (input.text ?? "").trim();
  let label = text(input.title, 120) || "Pasted text";
  let url: string | undefined;
  if (body.length < 200 && input.url?.trim()) {
    const wanted = input.url.trim();
    const page = await readPage(wanted, input.signal);
    if (!page) return { ok: false, error: "That page would not open — check the address, or paste the text directly." };
    body = page.text;
    label = page.title || new URL(wanted.startsWith("http") ? wanted : `https://${wanted}`).hostname;
    url = wanted.startsWith("http") ? wanted : `https://${wanted}`;
  }
  if (body.length < 200) return { ok: false, error: "Give a link or paste at least a few paragraphs — a vault needs something to work from." };
  const source = body.slice(0, SOURCE_CHARS);

  const vaultPrompt: ChatMessage[] = [
    {
      role: "system",
      content:
        `You turn a document into a study vault for someone who has to actually know it. Language: ${rule}\n` +
        "Answer with JSON only:\n" +
        '{"title":"the subject, short","summary":"2 sentences: what this source teaches and who it is for","areas":[{"name":"an area of knowledge, 2-4 words","gist":"one line","keyPoints":["the facts, numbers, rules, steps — 4 to 6, each complete and self-contained"],"detail":"3 to 6 sentences that explain how it works, with the example or number that matters","traps":["the mistake people make here, 1 to 3"]}],"glossary":[{"term":"a word the reader must know","meaning":"one line"}]}\n' +
        "Make 3 to 6 areas that follow the source's own structure. Every keyPoint must be true of THIS source — no general knowledge it does not contain, no filler. If the source is thin, make fewer areas, not vaguer ones.",
    },
    { role: "user", content: `Source: ${label}\n\n${source}` },
  ];

  const parsed = await askJson<{
    title?: unknown;
    summary?: unknown;
    areas?: { name?: unknown; gist?: unknown; keyPoints?: unknown; detail?: unknown; traps?: unknown }[];
    glossary?: { term?: unknown; meaning?: unknown }[];
  }>(vaultPrompt, { temperature: 0.35, maxTokens: 4200, signal: input.signal, models });

  const areas: Area[] = (parsed?.areas ?? [])
    .map((area) => ({
      name: text(area.name, 80) || "Area",
      gist: text(area.gist, 200),
      keyPoints: list(area.keyPoints, 7, 300),
      detail: text(area.detail, 1400),
      traps: list(area.traps, 3, 260),
    }))
    .filter((area) => area.keyPoints.length || area.detail)
    .slice(0, 6);
  if (areas.length < 2) return { ok: false, error: "The model could not build a vault from that. Try a longer source or paste the text." };

  const quizPrompt: ChatMessage[] = [
    {
      role: "system",
      content:
        `Write a quiz on this vault. Language: ${rule}\n` +
        `Areas and their points:\n${areas.map((area) => `- ${area.name}: ${area.keyPoints.join(" | ")}${area.traps.length ? ` (traps: ${area.traps.join("; ")})` : ""}`).join("\n")}\n\n` +
        "Answer with JSON only:\n" +
        '{"questions":[{"concept":"the single idea being tested, 2-4 words","area":"one of the area names above","difficulty":"easy|medium|hard","question":"asks about behaviour, purpose, output or a scenario — never a wording detail","options":["4 options, each short, one true, three plausible misconceptions"],"answer":0,"why":"why the right one is right and the tempting wrong one is wrong"}]}\n' +
        "12 questions: 4 easy, 5 medium, 3 hard, spread across every area. Rules that matter: the correct answer must be reachable only by knowing the material (no clues inside the wording, no '(all of the above)', no option that repeats the question), the right answer must sit in a different position each time, and every wrong option must be a mistake a real learner makes. Vary the concept — do not ask the same idea twice in a row.",
    },
    { role: "user", content: `${label}: ${areas.map((area) => area.name).join(", ")}` },
  ];

  let questions: VaultQuestion[] = [];
  try {
    const quiz = await askJson<{ questions?: { concept?: unknown; area?: unknown; difficulty?: unknown; question?: unknown; options?: unknown; answer?: unknown; why?: unknown }[] }>(
      quizPrompt,
      { temperature: 0.6, maxTokens: 4200, signal: input.signal, models },
    );
    questions = (quiz?.questions ?? [])
      .map((item) => {
        const options = list(item.options, 4, 200);
        const answer = Number(item.answer);
        const difficulty = item.difficulty === "medium" || item.difficulty === "hard" ? item.difficulty : "easy";
        return {
          concept: text(item.concept, 80) || "Concept",
          area: text(item.area, 80) || areas[0].name,
          difficulty,
          question: text(item.question, 500),
          options,
          answer: Number.isFinite(answer) && answer >= 0 && answer < options.length ? Math.floor(answer) : 0,
          why: text(item.why, 700),
        } satisfies VaultQuestion;
      })
      .filter((item) => item.question && item.options.length >= 3)
      .slice(0, 16);
  } catch {
    /* a vault without a quiz still teaches: the page says so */
  }

  const vault = {
    title: text(parsed?.title, 160) || label,
    summary: text(parsed?.summary, 500),
    language,
    areas,
    questions,
    glossary: (parsed?.glossary ?? [])
      .map((entry) => ({ term: text(entry.term, 80), meaning: text(entry.meaning, 300) }))
      .filter((entry) => entry.term && entry.meaning)
      .slice(0, 16),
    source: { kind: (url ? "url" : "text") as "url" | "text", label, ...(url ? { url } : {}), chars: body.length },
    ms: Date.now() - started,
    models,
  };

  /* The right answer must not sit in the same place every time (tutor-skills' zero-hint rule eats
     this if you skip it): rotate each question's options so the answer lands elsewhere. */
  questions = questions.map((item, index) => {
    const target = (index * 3 + 1) % item.options.length;
    if (target === item.answer) return item;
    const options = [...item.options];
    const swap = options[target];
    options[target] = options[item.answer];
    options[item.answer] = swap;
    return { ...item, options, answer: target };
  });
  vault.questions = questions;

  return {
    ok: true,
    id: slug(`${vault.title}-${label}`).slice(0, 40),
    ...vault,
    markdown: toMarkdown(vault),
  };
}
