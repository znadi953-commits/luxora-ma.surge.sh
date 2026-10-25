/* Films: short films drawn entirely in code, in one of 157 film styles from Lemo-Opuscar by
   LemoLab (https://github.com/lemomo-ai/lemo-opuscar — code and docs MIT, demo films and stills
   CC BY 4.0). 59 library styles, each a style prompt (STYLE.md) with a demo film, and the 98
   styles of OPUSCAR 98 (one per Best Picture winner), each a short style prompt.

   The data is built by scripts/gen-film-styles.py into public/films/. The Films page opens the
   chat in Film mode with a short request plus one attached text file (shape, length and the
   style prompt); the chat writes the film as one canvas page and its 🎥 Record button saves it
   as a video. */

export type LibraryStyle = {
  slug: string;
  num: string;
  name: string;
  category: string;
  /** the demo film's title and one-line story */
  film: string;
  line: string;
  uses: string[];
  /** demo film length in seconds */
  dur: number;
  /** the look in one sentence (the quote at the top of STYLE.md) */
  look: string;
  /** 1 when the demo was cut from real footage, photos or data */
  real: 0 | 1;
};

export type OscarStyle = {
  no: number;
  year: string;
  /** the Best Picture winner the style was made for */
  title: string;
  chapter: string;
  style: string;
  render: string;
  tone: string;
  blend: string[];
  desc: string;
  prompt: string;
  /** where its 5 seconds sit in the OPUSCAR 98 film */
  t0: number;
  dur: number;
};

export type OscarData = { film: string; chapters: { id: string; name: string; years: string }[]; styles: OscarStyle[] };

export const FILMS_REPO = "https://github.com/lemomo-ai/lemo-opuscar";
export const FILMS_GALLERY = "https://lemomo-ai.github.io/lemo-opuscar";
export const OPUSCAR98_PAGE = `${FILMS_GALLERY}/opuscar98/`;

/** The library's categories, in the order of the original gallery. */
export const CATEGORIES = [
  "Hand-drawn & Painting",
  "East Asian Traditions",
  "Print & Printmaking",
  "Graphic & Type",
  "Information & Keynote",
  "Cartoon & Anime",
  "Games",
  "Cinema & Eras",
  "Materials & 3D",
  "Evidence Films",
  "Edit & Documentary",
];

/** 720p cut served by the gallery as video/mp4 (Safari will not play Release downloads). */
export const demoFilm = (slug: string) => `${FILMS_GALLERY}/films/${slug}.mp4`;
export const fullFilm = (slug: string) => `${FILMS_REPO}/releases/download/films/${slug}.mp4`;
export const stylePage = (slug: string) => `${FILMS_REPO}/blob/main/styles/${slug}/STYLE.md`;
export const styleFrame = (slug: string) => `/films/frames/${slug}.webp`;
export const oscarFrame = (no: number) => `/films/o98/${String(no).padStart(2, "0")}.webp`;
export const oscarClip = (data: OscarData, style: OscarStyle) => `${data.film}#t=${style.t0},${(style.t0 + style.dur).toFixed(2)}`;

export function duration(seconds: number): string {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export type FilmFormat = "9:16" | "16:9" | "1:1";
export const FILM_FORMATS: { id: FilmFormat; label: string; hint: string }[] = [
  { id: "9:16", label: "9:16", hint: "Reels, TikTok, Shorts" },
  { id: "16:9", label: "16:9", hint: "YouTube, websites" },
  { id: "1:1", label: "1:1", hint: "Feed posts" },
];
export const FILM_LENGTHS = [15, 30, 45] as const;
export type FilmLength = (typeof FILM_LENGTHS)[number];

const FORMAT_NAME: Record<FilmFormat, string> = { "9:16": "9:16 vertical", "16:9": "16:9 widescreen", "1:1": "1:1 square" };
const FORMAT_SIZE: Record<FilmFormat, string> = { "9:16": "1080 × 1920", "16:9": "1920 × 1080", "1:1": "1080 × 1080" };

/** The language of the words drawn in the film. "auto" = the topic's own language. */
export const FILM_LANGUAGES = [
  { id: "auto", label: "Same as my topic" },
  { id: "English", label: "English" },
  { id: "French", label: "Français" },
  { id: "Arabic", label: "العربية" },
  { id: "Moroccan Darija (Latin letters)", label: "Darija" },
  { id: "Spanish", label: "Español" },
] as const;
export type FilmLanguage = (typeof FILM_LANGUAGES)[number]["id"];

/** A rough guess of the topic's language, so "Same as my topic" can be said plainly to the model. */
export function guessLanguage(topic: string): string | null {
  const text = ` ${topic.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, " ")} `;
  if ((topic.match(/[\u0600-\u06ff]/g) ?? []).length > topic.length * 0.3) return "Arabic";
  const count = (words: string[]) => words.reduce((n, word) => n + (text.includes(` ${word} `) ? 1 : 0), 0);
  const scores: [string, number][] = [
    ["English", count(["the", "and", "of", "to", "from", "with", "our", "how", "for", "is", "are", "your", "a", "in", "on", "new", "day"])],
    ["French", count(["le", "la", "les", "des", "du", "et", "est", "une", "un", "pour", "avec", "notre", "nos", "de", "en", "au", "aux", "comment"])],
    ["Spanish", count(["el", "los", "las", "del", "y", "es", "una", "para", "con", "nuestro", "nuestra", "como", "por"])],
    ["Moroccan Darija (Latin letters)", count(["dyal", "dial", "had", "bghit", "kayn", "kayna", "f", "w", "fin", "chno", "wach", "bzaf", "mzyan", "dyali", "lina", "3la", "m3a", "hna"]) + (/\b\w*[379]\w*[a-z]\w*\b/.test(text) ? 1 : 0)],
  ];
  scores.sort((a, b) => b[1] - a[1]);
  return scores[0][1] >= 2 && scores[0][1] > scores[1][1] ? scores[0][0] : null;
}

export const TOPIC_IDEAS = [
  "Our café in Casablanca: fresh coffee, homemade pastries, open every day from 7 am",
  "How argan oil is made, from the tree to the bottle",
  "Five surprising facts about the Sahara",
  "Launch of our new app: order groceries and get them in 30 minutes",
  "A day in the life of a Marrakech medina craftsman",
];

/** The top of the attached file: what was asked for. The rules for drawing and recording a film
    are the chat's Film mode system prompt (src/router/creator.ts). */
export function filmBrief(styleName: string, format: FilmFormat, seconds: number, source: string, language: string): string {
  const shots = seconds <= 15 ? "3–4" : seconds <= 30 ? "5–6" : "7–8";
  return `FILM REQUEST
Style: ${styleName} (${source})
Shape: ${FORMAT_NAME[format]} — ${FORMAT_SIZE[format]} when recorded
Length: ${seconds} seconds (${shots} shots), then it loops
Words on screen: ${language}
In <head>: <meta name="zin-video" content="${format};${seconds}">

STYLE PROMPT — ${styleName}
════════════════
`;
}

/** The style prompt the model gets for a library style (its condensed STYLE.md). */
export function libraryStyleText(style: LibraryStyle, styleText: string): string {
  const note = style.real
    ? "\n(The original demo was cut from real footage, photos or data. Here everything is drawn in code: draw clean stand-ins — silhouettes, maps, documents, charts — in the style's grade and layout.)\n"
    : "";
  return `${styleText.trim()}\n${note}`;
}

/** The style prompt for an OPUSCAR 98 style: its reusable prompt plus what it blends. */
export function oscarStyleText(style: OscarStyle): string {
  return `${style.style} — a ${style.render}${style.tone ? ` · ${style.tone}` : ""} style first made for “${style.title}” (${style.year}) in OPUSCAR 98.
Blends: ${style.blend.join(", ")}.

${style.prompt.trim()}

Use this look for the user's own topic: never the original film's characters, story, logos or famous shots.
`;
}

export function attachmentName(name: string): string {
  return `${name.replace(/[^\w]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "film"}-film-style.txt`;
}

/** The visible chat message (the brief and the style go along as an attached file). */
export function filmMessage(styleName: string, format: FilmFormat, seconds: number, topic: string): string {
  return `🎬 Make a ${seconds}-second film (${FORMAT_NAME[format]}) in the “${styleName}” film style about:\n${topic.trim()}\n\nThe style prompt is attached.`;
}

/* ─────────────── a style prompt pasted into the chat ─────────────── */

/** The markers of a film style prompt (a Lemo-Opuscar STYLE.md, one of the OPUSCAR 98
    prompts, or the brief the Films page sends) — they never appear in an ordinary question,
    so seeing them means the message is a film style, not a chat message. */
const STYLE_MARKERS = [
  /style\s*prompt/i,
  /materials\s*(?:&|and)\s*rendering/i,
  /native\s*register/i,
  /^#\s*film\s*request/im,
  /\bwords\s*on\s*screen\b/i,
  /\bblends:\s/i,
];

/** Whether a chat message is really a film style prompt somebody copied from the Films page.
    Needs a long text, one or two style markers (two, or one next to the word “film”), and no
    request for a website or an app — a long page brief is not a film. */
const PAGE_ASK = /\b(website|web ?site|web ?app|landing page|dashboard|portfolio|shop|store|blog|game)\b/i;
export function isFilmStyleText(text: string): boolean {
  const value = text.trim();
  if (value.length < 700 || PAGE_ASK.test(value)) return false;
  const hits = STYLE_MARKERS.filter((pattern) => pattern.test(value)).length;
  return hits >= 2 || (hits >= 1 && /\bfilm\b/i.test(value));
}

/** Splits a pasted film style prompt from anything the user wrote before it (their topic), so
    the chat can send it the way the Films page does — a short request plus the style as an
    attached file. A style pasted alone (nothing before it) becomes the attachment whole. */
export function splitFilmStyle(text: string): { lead: string; style: string } {
  const value = text.trim();
  const anchors = [
    /^[ \t]*#+[^\n]*style[ \t]*prompt[^\n]*$/im,
    /^[ \t]*STYLE PROMPT[^\n]*$/im,
    /materials\s*(?:&|and)\s*rendering/i,
    /blends:\s/i,
    /^[ \t]*#\s+[^\n]+\s+—\s+Style Prompt[^\n]*$/im,
  ];
  const found = anchors
    .map((pattern) => pattern.exec(value)?.index)
    .filter((index): index is number => typeof index === "number" && index > 0)
    .sort((a, b) => a - b)[0];
  if (found === undefined) return { lead: "", style: value };
  return { lead: value.slice(0, found).trim(), style: value.slice(found).trim() };
}
