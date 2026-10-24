import { NUMBER_SOURCE, PROPER_SOURCE, count } from "./text";

/* caption — lints an Instagram caption and shows exactly what the feed shows
   before "... more" (about 125 characters; the real cut moves with the device,
   so keep a margin). Port of caption.py (instagram-agent-skill, MIT), with
   French and Darija calls to action. Hashtags: Instagram caps them at 5 per
   post since 18 Dec 2025 (down from 30). */

export const CAPTION_LIMIT = 2200;
export const TRUNCATE = 125;
export const HASHTAG_LIMIT = 5;

const HASHTAG_RE = /(?:^|\s)(#[\p{L}\p{N}_]+)/gu;
const MENTION_RE = /(?:^|\s)(@[A-Za-z0-9_.]+)/g;
const LINK_RE = /https?:\/\/\S+|\bwww\.\S+|\b[a-z0-9-]+\.(?:com|co|io|net|org|ai|app|ma|fr)\/\S*/gi;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2190-\u21FF\uFE0F]/gu;

const ASKS: Array<[RegExp, string]> = [
  [/\bcomment (?:the word |")?[A-Z0-9]{2,}\b|\b(?:commente[zr]?|[ée]cri[st]|[ée]crivez|tape[zr]?)\b|\b(?:kteb|ktbo|ktebi|3all?e9|3all?aq|3l9o|commenti|commentiw)\b/i, "comment a keyword"],
  [/\b(?:dm|message) me\b|\b(?:envoie|envoyez)[- ]moi\b|\ben (?:mp|dm)\b|\b(?:sift|siftli|sifto|seft)(?: (?:liya|lia|li))?\b|\binbox\b/i, "DM me"],
  [/\bsave (?:this|it)\b|\b(?:enregistre|enregistrez|sauvegarde|sauvegardez)\b|\b(?:sauvegardi|savei|saveiw|7fed|7fdo)\b/i, "save this"],
  [/\bshare (?:this|it)\b|\bpartage[zr]?\b|\b(?:partagi|partagiw|sharei|shariw)\b/i, "share this"],
  [/\bfollow (?:me|for)\b|\babonne[sz]?[- ](?:toi|vous)\b|\bsuis[- ]moi\b|\btab3(?:ni|o|ouni|oni)\b|\bdir(?:o)? follow\b|\bdiro abonn/i, "follow"],
  [/\blink in (?:my )?bio\b|\blien (?:en|dans (?:la|ma)) bio\b|\blink f (?:l'?)?bio\b|\blien f (?:l'?)?bio\b/i, "link in bio"],
  [/\b(?:swipe|tap) (?:through|left|right|for|to)\b|\bswipe\b|\bglisse[zr]?\b|\bdouz\b/i, "swipe or tap"],
  [/\btell me\b|\bwhat would you\b|\bwhich one\b|\bdis[- ]moi\b|\bdites[- ]moi\b|\bgoul(?:i|o) (?:liya|lina)\b|\bach (?:ban|katban|kayban) (?:lik|likom)\b/i, "answer a question"],
];

const FILLER_TAGS = new Set([
  "#viral", "#fyp", "#explore", "#explorepage", "#foryou", "#foryoupage", "#trending", "#instagood", "#love", "#follow",
  "#like4like", "#reels", "#reelsinstagram", "#viralreels", "#instadaily", "#explorer", "#pourtoi", "#tendance",
]);

export type CaptionCheck = { check: string; status: "PASS" | "WARN" | "FAIL"; detail: string };

export type CaptionReport = {
  characters: number;
  visible: string;
  truncated: boolean;
  firstLineChars: number;
  hashtags: string[];
  mentions: string[];
  links: string[];
  emoji: number;
  asks: string[];
  checks: CaptionCheck[];
  verdict: "READY" | "REVIEW" | "FIX";
};

function all(re: RegExp, text: string, group = 1): string[] {
  return [...text.matchAll(re)].map((match) => match[group] ?? match[0]);
}

export function lintCaption(text: string, keywords: string[] = [], cut = TRUNCATE): CaptionReport {
  const stripped = text.trim();
  const chars = [...stripped].length;
  const firstLine = (stripped.split("\n")[0] ?? "").trim();
  const tags = all(HASHTAG_RE, stripped);
  const mentions = all(MENTION_RE, stripped);
  const links = stripped.match(LINK_RE) ?? [];
  const emoji = stripped.match(EMOJI_RE) ?? [];
  /* the feed cuts mid-word, so this does too */
  const visible = chars <= cut ? stripped : [...stripped].slice(0, cut).join("");
  const truncated = chars > cut;
  const asks = ASKS.filter(([pattern]) => pattern.test(stripped)).map(([, name]) => name);
  const filler = tags.filter((tag) => FILLER_TAGS.has(tag.toLowerCase()));
  const wanted = keywords.map((keyword) => keyword.trim()).filter(Boolean);
  const concreteInWindow = count(NUMBER_SOURCE, visible).length + count(PROPER_SOURCE, visible, "gmu").length;

  const checks: CaptionCheck[] = [];
  const add = (check: string, status: CaptionCheck["status"], detail: string) => checks.push({ check, status, detail });

  add("LENGTH", chars > CAPTION_LIMIT ? "FAIL" : "PASS", `${chars} / ${CAPTION_LIMIT} characters` + (chars > CAPTION_LIMIT ? `, ${chars - CAPTION_LIMIT} over the limit` : ""));

  if (!firstLine) add("FIRST LINE", "FAIL", "the caption opens on a blank line");
  else if (firstLine.startsWith("#") || firstLine.startsWith("@")) add("FIRST LINE", "FAIL", "opens on a hashtag or a mention, which is the one position worth a sentence");
  else if ([...firstLine].length > cut)
    add("FIRST LINE", "WARN", `${[...firstLine].length} characters, so it gets cut at ${cut} mid-thought. Fine if the cut is a cliffhanger, bad if it is a subordinate clause`);
  else add("FIRST LINE", "PASS", `${[...firstLine].length} characters, lands whole`);

  add(
    "HOOK IS CONCRETE",
    concreteInWindow ? "PASS" : "WARN",
    `${concreteInWindow} number(s) or name(s) in the visible window` + (concreteInWindow ? "" : " - nothing checkable before the tap"),
  );

  if (tags.length > HASHTAG_LIMIT)
    add("HASHTAGS", "FAIL", `${tags.length} tags, over Instagram's cap of ${HASHTAG_LIMIT}. Tags past the fifth do not count and the block reads as old`);
  else if (tags.length === HASHTAG_LIMIT && filler.length)
    add("HASHTAGS", "WARN", `${tags.length} tags, at the cap, and ${filler.length} of them generic. Spend the five on topics`);
  else if (filler.length) add("HASHTAGS", "WARN", `${tags.length} tags, ${filler.length} of them generic (${filler.slice(0, 3).join(", ")}). Those describe nothing`);
  else add("HASHTAGS", "PASS", `${tags.length} tag(s)` + (tags.length ? `: ${tags.join(" ")}` : ""));

  if (!tags.length) add("TAG PLACEMENT", "PASS", "no tags to place");
  else if (tags.some((tag) => visible.includes(tag))) add("TAG PLACEMENT", "WARN", "a hashtag is inside the visible window, spending feed space on a label");
  else add("TAG PLACEMENT", "PASS", "tags are below the fold");

  add(
    "LINKS",
    links.length ? "WARN" : "PASS",
    links.length ? `${links.length} link(s) in the caption, and captions are not clickable. Move it to the bio or the DM` : "no dead links in the body",
  );

  if (asks.length === 1) add("ONE ASK", "PASS", `one call to action: ${asks[0]}`);
  else if (!asks.length) add("ONE ASK", "WARN", "no call to action. Decide what this post is for");
  else add("ONE ASK", "WARN", `${asks.length} asks (${asks.join(", ")}). Two asks is the same as none`);

  const density = (emoji.length * 100) / Math.max(chars, 1);
  add("EMOJI", density > 4 ? "WARN" : "PASS", `${emoji.length} emoji, ${density.toFixed(1)} per 100 characters` + (density > 4 ? " - reads as decoration" : ""));

  if (wanted.length) {
    const low = stripped.toLowerCase();
    const found = wanted.filter((keyword) => low.includes(keyword.toLowerCase()));
    const missing = wanted.filter((keyword) => !low.includes(keyword.toLowerCase()));
    const inWindow = found.filter((keyword) => visible.toLowerCase().includes(keyword.toLowerCase()));
    add(
      "SEARCH TERMS",
      !missing.length ? "PASS" : found.length ? "WARN" : "FAIL",
      `${found.length}/${wanted.length} present` + (found.length ? `, ${inWindow.length} in the visible window` : "") + (missing.length ? `. Missing: ${missing.join(", ")}` : ""),
    );
  }

  const fails = checks.filter((check) => check.status === "FAIL").length;
  const warns = checks.filter((check) => check.status === "WARN").length;
  return {
    characters: chars,
    visible,
    truncated,
    firstLineChars: [...firstLine].length,
    hashtags: tags,
    mentions,
    links,
    emoji: emoji.length,
    asks,
    checks,
    verdict: fails ? "FIX" : warns ? "REVIEW" : "READY",
  };
}
