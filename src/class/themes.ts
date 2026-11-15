/* Deck styles — the one thing a template library actually sells.
 *
 * A template site (slideteam, and every one like it) is not selling slides: it is selling *the choice
 * of a look*, made before anything is written, and shown as a real slide rather than described in
 * adjectives. This studio built decks that were always the same dark navy whichever topic was asked
 * for — a lesson about coffee, a lesson about Quran memorisation, a pitch for a bakery, one visual.
 *
 * So a deck now starts with a style, chosen by the person (or by the agent from the topic), and the
 * style is data: seven palettes, each with the type face it belongs with, the place it fits, and the
 * same CSS the deck itself is built from. The gallery at /class/themes renders the real first slide,
 * not a picture of one — there is nothing to keep in sync.
 *
 * Rules kept from the rest of this site: no gradients for decoration, no pure black or pure white,
 * one accent per style, and every colour pair below is checked at 4.5:1 for body text (see
 * `contrast()` in the audit and the numbers on the page).
 */

export type DeckTheme = {
  id: string;
  /** the name on the card */
  name: string;
  nameAr: string;
  /** one line: where this one belongs */
  note: string;
  noteAr: string;
  /** the palette: every value is a literal, because it also has to reach the PPTX */
  bg: string;
  panel: string;
  panelEdge: string;
  ink: string;
  inkSoft: string;
  accent: string;
  accentSoft: string;
  board: string;
  boardEdge: string;
  boardInk: string;
  /** headings and body: a stack a browser will actually have */
  head: string;
  body: string;
  /** RTL decks keep the same stack; the direction is the language's job, not the style's */
  weight: number;
};

export const DECK_THEMES: DeckTheme[] = [
  {
    id: "midnight",
    name: "Midnight",
    nameAr: "الليل",
    note: "the default: a dark room and one green line, for learning in the evening",
    noteAr: "الافتراضي: غرفة مظلمة وخط أخضر واحد",
    bg: "#0b1220", panel: "#111d31", panelEdge: "#24344f",
    ink: "#eaf0f7", inkSoft: "#93a6c0", accent: "#6fd3a0", accentSoft: "#10241b",
    board: "#1a1710", boardEdge: "#f0c264", boardInk: "#f0d9a6",
    head: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    body: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    weight: 600,
  },
  {
    id: "paper",
    name: "Paper",
    nameAr: "الورق",
    note: "a printed handout: warm white, ink black, one red rule — for anything meant to be read twice",
    noteAr: "بحال ورقة مطبوعة: بيضاء دافية، حبر كحل، خط أحمر",
    bg: "#f6f2e9", panel: "#fffdf7", panelEdge: "#ded4c2",
    ink: "#1c1a17", inkSoft: "#5c564c", accent: "#a3341f", accentSoft: "#f3e2dd",
    board: "#efe7d6", boardEdge: "#a3341f", boardInk: "#4a3a2a",
    head: 'Georgia, "Times New Roman", "Noto Naskh Arabic", serif',
    body: 'Georgia, "Times New Roman", "Noto Naskh Arabic", serif',
    weight: 700,
  },
  {
    id: "atlas",
    name: "Atlas",
    nameAr: "الأطلس",
    note: "a field map: sand, teal and a straight rule — for geography, history and travel",
    noteAr: "خريطة: رملة وفيروزي، للتاريخ والجغرافيا والسفر",
    bg: "#102a2e", panel: "#16383d", panelEdge: "#2a5459",
    ink: "#f0ece1", inkSoft: "#a9c3c0", accent: "#e8b455", accentSoft: "#2c2a1c",
    board: "#0c2124", boardEdge: "#4fa8a0", boardInk: "#bfe3de",
    head: '"Palatino Linotype", Palatino, Georgia, "Noto Naskh Arabic", serif',
    body: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    weight: 600,
  },
  {
    id: "ledger",
    name: "Ledger",
    nameAr: "الدفتر",
    note: "a spreadsheet that behaves: slate, one blue, tabular numbers — money, pricing, budgets",
    noteAr: "دفتر الحساب: رمادي، أزرق واحد، أرقام واضحة — الفلوس والأثمنة",
    bg: "#eef1f4", panel: "#ffffff", panelEdge: "#cfd8e0",
    ink: "#14202b", inkSoft: "#4e5f6f", accent: "#1f5f9e", accentSoft: "#dde9f4",
    board: "#e6ecf2", boardEdge: "#1f5f9e", boardInk: "#20394d",
    head: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    body: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    weight: 650,
  },
  {
    id: "studio",
    name: "Studio",
    nameAr: "الستوديو",
    note: "a gallery wall: charcoal and lime, big type — creative work, brands, portfolios",
    noteAr: "حيط د الگاليري: فحمي وأخضر ليموني، خط كبير — الإبداع والبراند",
    bg: "#141416", panel: "#1c1c1f", panelEdge: "#313136",
    ink: "#f4f4f2", inkSoft: "#a3a3a8", accent: "#d8ff3e", accentSoft: "#26280f",
    board: "#0f0f11", boardEdge: "#d8ff3e", boardInk: "#d8ff3e",
    head: 'ui-sans-serif, system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
    body: 'ui-sans-serif, system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
    weight: 800,
  },
  {
    id: "clinic",
    name: "Clinic",
    nameAr: "العيادة",
    note: "calm and legible: pale grey-blue, one teal — health, safety, procedures",
    noteAr: "هادي وواضح: رمادي مزرق، تيل واحد — الصحة والسلامة والإجراءات",
    bg: "#f2f6f7", panel: "#ffffff", panelEdge: "#d3e0e3",
    ink: "#122227", inkSoft: "#4d6a70", accent: "#0f7c86", accentSoft: "#dceff1",
    board: "#e8f1f2", boardEdge: "#0f7c86", boardInk: "#1d3b40",
    head: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    body: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    weight: 600,
  },
  {
    id: "night-souk",
    name: "Night souk",
    nameAr: "سوق الليل",
    note: "deep maroon and brass — ceremonies, culture, language, anything with a story",
    noteAr: "عنابي و نحاسي — المناسبات واللغة والثقافة والحكايات",
    bg: "#1d1114", panel: "#291a1e", panelEdge: "#4a2b31",
    ink: "#f7ece4", inkSoft: "#c6a9a2", accent: "#e0a13c", accentSoft: "#31220f",
    board: "#160d10", boardEdge: "#e0a13c", boardInk: "#f0d5a8",
    head: '"Noto Naskh Arabic", "Amiri", Georgia, serif',
    body: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    weight: 600,
  },
];

export const DEFAULT_THEME = "midnight";

export function findTheme(id: unknown): DeckTheme {
  const wanted = typeof id === "string" ? id.trim().toLowerCase() : "";
  return DECK_THEMES.find((theme) => theme.id === wanted) ?? DECK_THEMES[0]!;
}

/** The variables the deck's own stylesheet reads. One function, so the deck and the gallery cannot
 *  drift apart: the card at /class/themes is built from exactly these values. */
export function themeVars(theme: DeckTheme): string {
  return [
    `--bg:${theme.bg}`,
    `--panel:${theme.panel}`,
    `--panel-edge:${theme.panelEdge}`,
    `--ink:${theme.ink}`,
    `--ink-soft:${theme.inkSoft}`,
    `--accent:${theme.accent}`,
    `--accent-soft:${theme.accentSoft}`,
    `--board:${theme.board}`,
    `--board-edge:${theme.boardEdge}`,
    `--board-ink:${theme.boardInk}`,
    `--head:${theme.head}`,
    `--body:${theme.body}`,
    `--weight:${theme.weight}`,
  ].join(";");
}

/** The same values as a React style object — a gallery card sets them one by one, because a single
 *  `--theme:"--bg:…;--panel:…"` string is a custom property holding text, not a set of variables. */
export function themeStyle(theme: DeckTheme): Record<string, string> {
  return {
    "--bg": theme.bg,
    "--panel": theme.panel,
    "--panel-edge": theme.panelEdge,
    "--ink": theme.ink,
    "--ink-soft": theme.inkSoft,
    "--accent": theme.accent,
    "--accent-soft": theme.accentSoft,
    "--board": theme.board,
    "--board-edge": theme.boardEdge,
    "--board-ink": theme.boardInk,
    "--head": theme.head,
    "--body": theme.body,
    "--weight": String(theme.weight),
  };
}

/** The style the topic itself suggests, when nobody chose one. Deterministic: the same topic always
 *  gets the same deck, so a person who liked last week's look can ask for the same subject again. */
export function themeFor(topic: string): DeckTheme {
  const text = (topic ?? "").toLowerCase();
  const pick = (id: string) => findTheme(id);
  if (/مالي|ميزانية|تمن|ثمن|سعر|شحال|نبيع|بيع|ربح|budget|pricing|finance|invoice|price|money|profit|sell|flous|taman/.test(text)) return pick("ledger");
  if (/صحة|طبي|سلامة|health|medical|safety|clinic|nurse|first aid/.test(text)) return pick("clinic");
  if (/تصميم|براند|شعار|logo|design|brand|portfolio|art|creative|instagram/.test(text)) return pick("studio");
  if (/تاريخ|جغرافيا|سفر|خرائط|history|geography|travel|map|atlas|maroc|المغرب/.test(text)) return pick("atlas");
  if (/لغة|نحو|قرآن|قران|ثقافة|شعر|قصة|arabic|quran|culture|poetry|story|لুগ/.test(text)) return pick("night-souk");
  if (/كتاب|ورقة|document|contract|reading|ملخص|تقرير|report/.test(text)) return pick("paper");
  return pick(DEFAULT_THEME);
}
