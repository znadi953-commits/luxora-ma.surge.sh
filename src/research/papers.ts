/* Academic search without a key.

   The academic-research-skills project (© 2026 Imbad0202) is a suite of Claude skills for the whole
   research pipeline: the question, the literature review, the method, the screening, the paper, the
   reviewer's answer. What it cannot give a serverless site is its text: that repository is
   **CC BY-NC 4.0** — non-commercial — so nothing of it is copied here. The coverage inspired the
   five briefs in src/skills/library.ts (area "research"), written for Zin, and this file is the
   part a brief alone cannot do: finding the actual papers.

   Sources, all free and keyless: OpenAlex (the open index of scholarly works, with abstracts,
   citation counts and open-access links), Crossref (every DOI, with authors and venue) and arXiv
   (preprints, newest first). Semantic Scholar is left out on purpose: its anonymous quota answers
   429 almost at once, and a tool that fails half the time is worse than one that does not try. */

export type Paper = {
  title: string;
  authors: string[];
  year: number | null;
  venue: string;
  doi: string | null;
  url: string;
  citations: number | null;
  openAccess: boolean;
  abstract: string;
  source: "openalex" | "crossref" | "arxiv";
  type: string;
};

export type PaperSearch = {
  ok: true;
  query: string;
  total: number;
  papers: Paper[];
  byYear: { year: number; n: number }[];
  openAccessShare: number;
  text: string;
};

const UA = "ZinResearch/1.0 (mailto:research@zin.studio)";

async function json(url: string, ms = 12_000): Promise<unknown | null> {
  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(ms),
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return null;
  return response.json().catch(() => null);
}

async function text(url: string, ms = 12_000): Promise<string | null> {
  const response = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(ms), cache: "no-store" }).catch(() => null);
  if (!response?.ok) return null;
  return response.text().catch(() => null);
}

/** OpenAlex stores abstracts as an inverted index (word → positions); this puts the words back. */
function abstractOf(index: unknown): string {
  if (!index || typeof index !== "object") return "";
  const words: { at: number; word: string }[] = [];
  for (const [word, positions] of Object.entries(index as Record<string, number[]>)) {
    for (const at of Array.isArray(positions) ? positions : []) words.push({ at, word });
  }
  return words
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.word)
    .join(" ")
    .slice(0, 1200);
}

type OpenAlexWork = {
  title?: string;
  display_name?: string;
  publication_year?: number;
  doi?: string | null;
  cited_by_count?: number;
  type?: string;
  authorships?: { author?: { display_name?: string } }[];
  primary_location?: { source?: { display_name?: string } | null; landing_page_url?: string | null };
  open_access?: { is_oa?: boolean; oa_url?: string | null };
  abstract_inverted_index?: unknown;
  id?: string;
};

async function openAlex(query: string, limit: number, from?: number): Promise<Paper[]> {
  const filter = from ? `&filter=from_publication_date:${from}-01-01` : "";
  const data = (await json(`https://api.openalex.org/works?search=${encodeURIComponent(query)}&per_page=${limit}${filter}&mailto=research@zin.studio`)) as {
    results?: OpenAlexWork[];
  } | null;
  if (!data?.results) return [];
  return data.results
    .map((work) => ({
      title: (work.title ?? work.display_name ?? "").replace(/<[^>]+>/g, "").trim(),
      authors: (work.authorships ?? []).map((entry) => entry.author?.display_name ?? "").filter(Boolean).slice(0, 8),
      year: typeof work.publication_year === "number" ? work.publication_year : null,
      venue: work.primary_location?.source?.display_name ?? "",
      doi: work.doi ? work.doi.replace("https://doi.org/", "") : null,
      url: work.open_access?.oa_url ?? work.primary_location?.landing_page_url ?? work.doi ?? work.id ?? "",
      citations: typeof work.cited_by_count === "number" ? work.cited_by_count : null,
      openAccess: Boolean(work.open_access?.is_oa),
      abstract: abstractOf(work.abstract_inverted_index),
      source: "openalex" as const,
      type: work.type ?? "article",
    }))
    .filter((paper) => paper.title);
}

async function crossref(query: string, limit: number): Promise<Paper[]> {
  const data = (await json(
    `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${limit}&select=DOI,title,author,issued,container-title,is-referenced-by-count,abstract,URL`,
  )) as {
    message?: { items?: { title?: string[]; DOI?: string; author?: { given?: string; family?: string }[]; issued?: { "date-parts"?: number[][] }; "container-title"?: string[]; "is-referenced-by-count"?: number; abstract?: string; URL?: string }[] };
  } | null;
  if (!data?.message?.items) return [];
  return data.message.items
    .map((item) => ({
      title: (item.title?.[0] ?? "").replace(/<[^>]+>/g, "").trim(),
      authors: (item.author ?? []).map((author) => `${author.given ?? ""} ${author.family ?? ""}`.trim()).filter(Boolean).slice(0, 8),
      year: item.issued?.["date-parts"]?.[0]?.[0] ?? null,
      venue: item["container-title"]?.[0] ?? "",
      doi: item.DOI ?? null,
      url: item.URL ?? (item.DOI ? `https://doi.org/${item.DOI}` : ""),
      citations: typeof item["is-referenced-by-count"] === "number" ? item["is-referenced-by-count"] : null,
      openAccess: false,
      abstract: (item.abstract ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 1200),
      source: "crossref" as const,
      type: "article",
    }))
    .filter((paper) => paper.title);
}

async function arxiv(query: string, limit: number): Promise<Paper[]> {
  const xml = await text(`https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${limit}&sortBy=relevance`);
  if (!xml) return [];
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  const clean = (value: string) => value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return entries
    .map((entry) => {
      const pick = (tag: string) => clean(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(entry)?.[1] ?? "");
      const authors = [...entry.matchAll(/<name>([\s\S]*?)<\/name>/g)].map((match) => clean(match[1])).slice(0, 8);
      const published = pick("published");
      const id = pick("id");
      return {
        title: pick("title"),
        authors,
        year: published ? Number(published.slice(0, 4)) || null : null,
        venue: "arXiv",
        doi: pick("doi") || null,
        url: id,
        citations: null,
        openAccess: true,
        abstract: pick("summary").slice(0, 1200),
        source: "arxiv" as const,
        type: "preprint",
      };
    })
    .filter((paper) => paper.title);
}

export async function searchPapers(input: { query: string; limit?: number; from?: number; sort?: "relevance" | "new" | "cited" }): Promise<PaperSearch | { ok: false; error: string }> {
  const query = input.query.trim().slice(0, 300);
  if (query.length < 3) return { ok: false, error: "Give a topic, a title or an author to look for." };
  const limit = Math.min(20, Math.max(4, Number(input.limit) || 10));

  const [alex, cross, preprints] = await Promise.all([openAlex(query, limit, input.from), crossref(query, Math.max(3, Math.round(limit / 2))), arxiv(query, Math.max(2, Math.round(limit / 3)))]);

  /* one list, no duplicates: the same DOI twice is a bug the reader notices immediately */
  const seen = new Set<string>();
  const papers: Paper[] = [];
  for (const paper of [...alex, ...cross, ...preprints]) {
    const key = (paper.doi ?? paper.title).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 80);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    papers.push(paper);
  }
  if (!papers.length) return { ok: false, error: "Nothing came back from OpenAlex, Crossref or arXiv for that — try the terms a paper would use." };

  const sorted =
    input.sort === "new"
      ? [...papers].sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
      : input.sort === "cited"
        ? [...papers].sort((a, b) => (b.citations ?? 0) - (a.citations ?? 0))
        : papers;
  const shown = sorted.slice(0, limit);

  const years = new Map<number, number>();
  for (const paper of shown) if (paper.year) years.set(paper.year, (years.get(paper.year) ?? 0) + 1);
  const byYear = [...years.entries()].map(([year, n]) => ({ year, n })).sort((a, b) => a.year - b.year);
  const openAccessShare = shown.length ? Math.round((shown.filter((paper) => paper.openAccess).length / shown.length) * 100) : 0;

  const text = [
    `${shown.length} papers for “${query}”${papers.length > shown.length ? ` (${papers.length} found)` : ""} · ${openAccessShare}% open access`,
    shown
      .map((paper, index) => {
        const authors = paper.authors.length ? `${paper.authors.slice(0, 3).join(", ")}${paper.authors.length > 3 ? " et al." : ""}` : "unknown authors";
        return [
          `${index + 1}. ${paper.title}`,
          `   ${authors} · ${paper.year ?? "n.d."} · ${paper.venue || paper.type}${paper.citations !== null ? ` · ${paper.citations} citations` : ""}`,
          paper.doi ? `   DOI ${paper.doi}` : "",
          paper.url ? `   ${paper.url}` : "",
          paper.abstract ? `   ${paper.abstract.slice(0, 260)}${paper.abstract.length > 260 ? "…" : ""}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n"),
    "Cite from the DOI, not from this list — read the paper before quoting it.",
  ].join("\n");

  return { ok: true, query, total: papers.length, papers: shown, byYear, openAccessShare, text };
}
