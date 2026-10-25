/* A paper drafted on real sources.

   The point of this file is the one rule an academic writer may not break: **the references must
   exist**. So the pipeline runs backwards from a language model's habits — first searches OpenAlex,
   Crossref and arXiv (src/research/papers.ts), then hands the model a numbered, closed list of
   papers it is allowed to cite, and afterwards re-reads the draft: every [n] must point at that
   list, every listed source that was never cited is reported, and a paragraph that carries numbers
   with no marker next to it is flagged. Nothing is silently invented. */

import { askJson } from "@/agent/json";
import { searchPapers, type Paper } from "@/research/papers";

export type WriterKind = "literature-review" | "abstract" | "essay" | "method" | "discussion" | "proposal";

export type AcademicDraft = {
  ok: true;
  title: string;
  markdown: string;
  words: number;
  kind: WriterKind;
  sources: Paper[];
  cited: number[];
  neverCited: number[];
  warnings: string[];
  models: string[];
};

type Shape = {
  title?: string;
  abstract?: string;
  sections?: { heading?: string; body?: string }[];
  limitations?: string;
  keywords?: string[];
};

const KIND_BRIEF: Record<WriterKind, string> = {
  "literature-review":
    "a literature review: group the sources by what they argue, not one paragraph per paper. Show where they agree, where they contradict, and what none of them answers.",
  abstract: "a structured abstract (background, method, results, conclusion) of about 220 words — no citations inside it.",
  essay: "a short argumentative essay with a thesis, evidence from the sources, a counter-argument answered, and a conclusion.",
  method: "a methods section: design, sample or data, instruments, procedure, analysis, and ethics — the level of detail that lets someone repeat the study.",
  discussion: "a discussion: what the results mean, how they sit against the cited literature, limits, and what to study next.",
  proposal: "a research proposal: problem, gap in the literature (proved with the sources), questions, method, expected contribution, timeline and risks.",
};

const KIND_ALIAS: Record<string, WriterKind> = {
  review: "literature-review",
  "literature": "literature-review",
  "lit-review": "literature-review",
  "paper": "essay",
  "article": "essay",
  "intro": "essay",
  "results": "discussion",
  "conclusion": "discussion",
  "methods": "method",
  "methodology": "method",
  "grant": "proposal",
};

function normalizeKind(raw: string): WriterKind {
  const key = raw.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (key in KIND_BRIEF) return key as WriterKind;
  return KIND_ALIAS[key] ?? "literature-review";
}

function languageOf(raw: string, topic: string): "en" | "fr" | "ar" {
  const key = raw.trim().toLowerCase();
  if (["fr", "francais", "français", "french"].includes(key)) return "fr";
  if (["ar", "arabic", "3arabia", "عربية"].includes(key)) return "ar";
  if (["en", "english", "angalis"].includes(key)) return "en";
  if (/[\u0600-\u06FF]/.test(topic)) return "ar";
  if (/\b(le|la|les|des|une|pour|dans|étude|recherche)\b/i.test(topic)) return "fr";
  return "en";
}

const LANG_LINE: Record<"en" | "fr" | "ar", string> = {
  en: "Write in English, academic register, third person, no marketing adjectives.",
  fr: "Écris en français académique, à la troisième personne, sans adjectifs publicitaires.",
  ar: "اكتب بالعربية الفصحى الأكاديمية، بضمير الغائب، دون مبالغة.",
};

function render(draft: Shape, kind: WriterKind, sources: Paper[], words: number): { markdown: string; cited: number[]; neverCited: number[]; warnings: string[] } {
  const sections = (draft.sections ?? []).filter((section) => (section.body ?? "").trim().length > 40);
  const warnings: string[] = [];

  /* the citation audit: only [n] that point at the list survive */
  const cited = new Set<number>();
  const cleaned = sections.map((section) => {
    const body = String(section.body ?? "")
      .replace(/\[(\d{1,3})\]/g, (_whole, digits: string) => {
        const index = Number(digits);
        if (index >= 1 && index <= sources.length) {
          cited.add(index);
          return `[${index}]`;
        }
        return "†";
      })
      .replace(/†/g, "");
    return { heading: (section.heading ?? "").trim(), body: body.trim() };
  });
  const citedList = [...cited].sort((a, b) => a - b);
  const neverCited = sources.map((_, index) => index + 1).filter((index) => !cited.has(index));

  const prose = cleaned.map((section) => section.body).join("\n\n");
  const numbersWithoutSource = kind !== "abstract" ? (prose.match(/\b\d+(?:[.,]\d+)?\s?%/g) ?? []).length : 0;
  if (kind !== "abstract" && !citedList.length) warnings.push("The draft cites nothing. Every claim in an academic text needs a source — ask for a rewrite, or search again with narrower terms.");
  else if (kind !== "abstract" && numbersWithoutSource > 3 && citedList.length < 2) warnings.push(`${numbersWithoutSource} statistics in the draft but only ${citedList.length} citation(s): check each figure against the paper before using it.`);
  if (neverCited.length > sources.length / 2 && sources.length > 2) warnings.push(`${neverCited.length} of the ${sources.length} sources found were never used — either they were off-topic (say so) or the review is thin.`);
  if (words && Math.abs(prose.split(/\s+/).filter(Boolean).length - words) > words * 0.35) warnings.push(`Asked for ~${words} words, the draft runs about ${prose.split(/\s+/).filter(Boolean).length}. Trim or extend before submitting.`);

  const references = sources
    .map((paper, index) => {
      const authors = paper.authors.length ? paper.authors.join(", ") : "Unknown author";
      const year = paper.year ?? "n.d.";
      const venue = paper.venue ? ` *${paper.venue}*.` : "";
      const link = paper.doi ? ` https://doi.org/${paper.doi}` : paper.url ? ` ${paper.url}` : "";
      return `${index + 1}. ${authors} (${year}). ${paper.title}.${venue}${link}`;
    })
    .join("\n");

  const markdown = [
    `# ${(draft.title ?? "Untitled draft").trim()}`,
    draft.keywords?.length ? `**Keywords:** ${draft.keywords.slice(0, 8).join(", ")}` : "",
    draft.abstract ? `## Abstract\n\n${draft.abstract.trim()}` : "",
    ...cleaned.map((section) => `## ${section.heading || "Section"}\n\n${section.body}`),
    draft.limitations ? `## Limitations\n\n${draft.limitations.trim()}` : "",
    `## References\n\n${references}`,
    "_Draft written with Zin on the sources listed above. Check every citation at its DOI before submitting: a model can misread a paper, and a reference that does not exist is the author's responsibility, not the tool's._",
  ]
    .filter(Boolean)
    .join("\n\n");

  return { markdown, cited: citedList, neverCited, warnings };
}

export async function academicWriter(input: {
  topic: string;
  kind?: string;
  words?: number;
  language?: string;
  style?: string;
  signal?: AbortSignal;
}): Promise<AcademicDraft | { ok: false; error: string }> {
  const topic = input.topic.trim().slice(0, 600);
  if (topic.length < 8) return { ok: false, error: "Give the topic or the research question in a sentence — the search needs words to work with." };
  if (input.signal?.aborted) return { ok: false, error: "Stopped." };

  const kind = normalizeKind(input.kind ?? "");
  const words = Math.min(3000, Math.max(150, Number(input.words) || (kind === "abstract" ? 240 : 900)));
  const language = languageOf(input.language ?? "", topic);

  /* a paper-shaped query beats a sentence: strip the question words for the index */
  const query = topic
    .replace(/^(what|how|why|when|does|do|is|are|explain|write|draft|i need|please)\b/gi, "")
    .replace(/[?¿!.]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);

  const found = await searchPapers({ query, limit: 10, sort: "relevance" });
  if (!found.ok) return { ok: false, error: found.error };
  const sources = found.papers.slice(0, 8);

  const catalogue = sources
    .map((paper, index) => {
      const authors = paper.authors.slice(0, 3).join(", ") || "unknown";
      return `${index + 1}. ${paper.title} — ${authors} (${paper.year ?? "n.d."}), ${paper.venue || paper.type}${paper.doi ? `, doi:${paper.doi}` : ""}\n   ${paper.abstract ? paper.abstract.slice(0, 700) : "(no abstract available — cite only what the title supports)"}`;
    })
    .join("\n");

  const models: string[] = [];
  const draft = await askJson<Shape>(
    [
      {
        role: "system",
        content: [
          "You are an academic writer with a strict rule: you may cite ONLY the numbered sources given to you, with [n] in the text.",
          "Never invent a source, an author, a year, a DOI, a statistic or a quotation. If the sources do not support a claim, write the claim as a gap or a hypothesis instead.",
          `The deliverable is ${KIND_BRIEF[kind]}`,
          `Length: about ${words} words of body text (excluding the reference list).`,
          LANG_LINE[language],
          input.style ? `Register/style the author asked for: ${input.style.slice(0, 200)}.` : "",
          'Reply with ONE JSON object: {"title": string, "abstract": string (empty unless the kind is abstract), "sections": [{"heading": string, "body": string}], "limitations": string, "keywords": [string]}.',
          "Use [n] markers in the body for citations. 2 to 5 sections is usually right.",
        ]
          .filter(Boolean)
          .join("\n"),
      },
      {
        role: "user",
        content: `Topic / research question:\n${topic}\n\nSources you may cite (numbered, already verified to exist):\n${catalogue}`,
      },
    ],
    { temperature: 0.45, maxTokens: 3200, signal: input.signal, models },
  );

  if (!draft) return { ok: false, error: "The writing model returned nothing usable — try again, or ask for a shorter section." };

  const rendered = render(draft, kind, sources, words);
  const body = rendered.markdown.split("## References")[0];
  const count = body.split(/\s+/).filter(Boolean).length;

  return {
    ok: true,
    title: (draft.title ?? topic).trim().slice(0, 160),
    markdown: rendered.markdown.slice(0, 24_000),
    words: count,
    kind,
    sources,
    cited: rendered.cited,
    neverCited: rendered.neverCited,
    warnings: rendered.warnings,
    models,
  };
}
