/* The Films DNA — the visual identity engine of the studio.
   Two banks power it, both already in the repo (the Films page serves them):
     public/films/library.json   — 59 studio looks (Lemo-Opuscar library, MIT)
     public/films/opuscar98.json — 98 OPUSCAR 98 looks (one per Best Picture winner)
   157 looks, one catalogue. Used by the design/chat prompts (name one by name and the
   full recipe is injected) and by the Zin Réalisateur route (it PICKS the look that
   fits the subject and the film page is built to that recipe).

   Token discipline: nothing is ever dumped whole into a prompt by default — only a
   curated starter list; full recipes are looked up on demand (filmLookRequest). */

import LIBRARY_JSON from "../../public/films/library.json";
import OPUSCAR_JSON from "../../public/films/opuscar98.json";

export type LibraryLook = {
  slug: string; num: string; name: string; category: string;
  film: string; line: string; uses: string[]; dur: number; look: string; real: 0 | 1;
};
export type OscarLook = {
  no: number; year: string; title: string; chapter: string; style: string;
  render: string; tone: string; blend: string[]; desc: string; prompt: string;
};

const LIBRARY = LIBRARY_JSON as unknown as LibraryLook[];
const OPUSCAR = (OPUSCAR_JSON as unknown as { styles: OscarLook[] }).styles;

const normalize = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

const firstSentence = (text: string, max: number) => {
  const clean = text.replace(/\s+/g, " ").trim();
  const cut = clean.match(/^.{20,}?[.!?](?=\s|$)/)?.[0] ?? clean;
  return cut.length <= max ? cut : cut.slice(0, max - 1).trimEnd() + "…";
};

/* ── the curated starter list shown in prompts (all real entries) ── */
const STARTER_LIBRARY = [
  "watercolor", "ink-wash", "ukiyoe", "swiss-motion", "art-deco", "newsreel",
  "risograph", "woodcut", "cel-anime-80s", "pixel-rpg", "silent-film", "blueprint",
  "dark-keynote", "ascii-crt",
];
const STARTER_OSCAR_NO = [1, 80, 89, 92];

export const FILM_STARTERS: string[] = [
  ...STARTER_LIBRARY.map((slug) => {
    const look = LIBRARY.find((entry) => entry.slug === slug);
    return look ? `- ${look.name} (${look.slug}): ${firstSentence(look.look, 125)}` : "";
  }),
  ...STARTER_OSCAR_NO.map((no) => {
    const look = OPUSCAR.find((entry) => entry.no === no);
    return look ? `- ${look.title} ${look.year} — ${look.style}: ${firstSentence(look.desc, 110)}` : "";
  }),
].filter(Boolean);

/** The compact « by default » block for site/app generation prompts. */
export const FILM_DNA_STATIC = `FILM STYLE DNA — the studio's secret ingredient. When you design a website, app, landing, portfolio, dashboard or any visual artifact, anchor its identity in ONE look from the studio's Films library (157 looks — Lemo-Opuscar). Unless the brief names its own palette/theme, pick the one look that fits the subject, let its palette, type and grade drive every choice, and mark the artifact with <!-- look: <name> --> as the first line inside the document. Never «clean and modern» alone — every artifact gets a named, cinematic identity. Starter looks:
${FILM_STARTERS.join("\n")}
The full 157-look library can be named by the user (« in the look of Watercolor », « style ukiyo-e ») — a named look's full recipe is then injected and wins.`;

/** A recipe for a look the user named (or null). Works for all 157 looks. */
export function filmLookRequest(text: string): { name: string; recipe: string } | null {
  const hay = normalize(text || "");
  if (!hay) return null;
  const wordLook = (needle: string) => new RegExp(`(?:^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^a-z0-9])`, "i");

  for (const look of LIBRARY) {
    const slug = normalize(look.slug);
    const name = normalize(look.name);
    if ((slug.length >= 4 && wordLook(slug).test(hay)) || (name.length >= 5 && wordLook(name).test(hay))) {
      return { name: look.name, recipe: look.look.slice(0, 1100) };
    }
  }
  /* The OPUSCAR titles share words with ordinary sentences ("Crash") — only trust them when
     the user talks about STYLE explicitly, or quotes the style string itself. */
  const styleTalk = /(style|look|look\b|ستيل|ستايل|فاشون|بحال|مثل|على طريقة|in the (?:look|style) of|à la)/i.test(text);
  for (const look of OPUSCAR) {
    const style = normalize(look.style);
    const title = normalize(look.title);
    if (style.length >= 8 && hay.includes(style)) return { name: `${look.title} (${look.year}) — ${look.style}`, recipe: look.prompt.slice(0, 1100) };
    if (styleTalk && title.length >= 5 && wordLook(title).test(hay)) {
      return { name: `${look.title} (${look.year}) — ${look.style}`, recipe: look.prompt.slice(0, 1100) };
    }
  }
  return null;
}

/** The « named look wins » suffix, ready to append to a system prompt. */
export function filmLookSuffix(text: string | undefined): string {
  if (!text) return "";
  const named = filmLookRequest(text);
  if (!named) return "";
  return `\n\nFILM LOOK REQUESTED — the user asked for « ${named.name} ». This recipe WINS over your defaults; apply its grade, palette and composition cues to the artifact, and say so in one line:\n${named.recipe}`;
}

/** Whole-catalogue digest for the Réalisateur (it picks the look): names + one-line cues. */
export function filmCatalogueDigest(): string {
  const lib = LIBRARY.map((look) => `${look.slug} — ${look.name}: ${firstSentence(look.look, 80)}`);
  const oscar = OPUSCAR.map((look) => `op${look.no} — ${look.title} (${look.year}), ${look.style}`);
  return `STUDIO FILMS LIBRARY — 157 looks (pick ONE by slug/no for the film):\nLIBRARY\n${lib.join("\n")}\n\nOPUSCAR 98\n${oscar.join("\n")}`;
}

/** The full recipe for the look the Réalisateur picked (by slug "watercolor", or "op80"). */
export function filmRecipe(pick: string | undefined): { name: string; recipe: string } | null {
  const clean = (pick || "").trim().toLowerCase();
  if (!clean) return null;
  if (clean.startsWith("op")) {
    const no = Number(clean.slice(2));
    const look = OPUSCAR.find((entry) => entry.no === no);
    return look ? { name: `${look.title} (${look.year}) — ${look.style}`, recipe: look.prompt.slice(0, 1400) } : null;
  }
  const look = LIBRARY.find((entry) => entry.slug === clean);
  return look ? { name: look.name, recipe: look.look.slice(0, 1400) } : null;
}
