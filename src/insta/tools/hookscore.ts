import { END, NUMBER_SOURCE, PROPER_SOURCE, START, clamp, count, lowerWords, mean, words } from "./text";

/* hookscore — scores the first line of a Reel on the five things strong hooks
   share: sayable in under three seconds, something concrete, something at
   stake, the payload up front, and a viewer to aim at. Port of hookscore.py
   (instagram-agent-skill, MIT), with French and Darija vocabulary added.

   Not a view predictor: on 74 real hooks it told real from deliberately bad
   ones well (AUC 0.83) and a creator's hits from their misses barely at all
   (AUC 0.56). It catches greetings, preambles, vague and slow hooks. */

const SPOKEN_NUMBERS = new Set(
  (
    "zero two three four five six seven eight nine ten eleven twelve fifteen twenty thirty forty fifty sixty seventy " +
    "eighty ninety hundred thousand million billion dozen half twice triple " +
    "deux trois quatre cinq six sept huit neuf dix onze douze quinze vingt trente quarante cinquante soixante cent " +
    "cents mille million millions milliard moitié double " +
    "jouj jooj zouj tlata tlta rb3a reb3a khamsa stta setta sb3a seb3a tmnya tmenya ts3ud tes3oud 3achra 3echra " +
    "3ichrin 3echrin tlatin khamsin mya miya alf alef alaf melyon nos ness"
  ).split(" "),
);
const MONEY_WORDS = new Set(
  (
    "dollars dollar bucks grand percent cents millionaire billionaire revenue profit salary rent " +
    "dh dhs mad dirham dirhams drahm derham euro euros € flous flouss salaire loyer bénéfice chiffre prix " +
    "ri7 rbe7 rb7 khlas taman tmn kra"
  ).split(" "),
);
const STAKES = new Set(
  (
    "stop never wrong mistake mistakes lost lose losing cost costs broke broken failed failure fail nobody no not " +
    "don't dont doesn't didn't can't won't quit quitting fired deleted delete killed kills kill replaced replaces cut " +
    "beat free paid charged hired saved first banned illegal worst hate hated wasted waste scam lie lied lying truth " +
    "secret hidden stole stolen before until instead but except unless problem risk danger warning regret wish should " +
    "shouldn't still already only without versus vs actually " +
    // French
    "jamais arrête arrêtez erreur erreurs faux perdu perdre perte coûte coûté échec personne ne pas sans mais avant " +
    "secret vérité piège pire gratuit payé viré seulement déjà encore interdit danger attention regret arnaque " +
    // Darija (Latin letters)
    "ma machi walo hta 7ta ghalat ghlat ghalta ghaltin khsart khser khsara tkhser khsarti majanich mabghitch 3omri " +
    "3emmri matdirch bla ghir wa9ila khatar 7ram 7chouma s7i7 sir l7a9i9a 7a9i9a akhir awel bezzaf bzaf chwiya " +
    "walakin walayni 9bel moraha baqi ba9i fabor flous mchat mcha daba"
  ).split(" "),
);
const WEAK_OPENERS = [
  "so", "ok", "okay", "hey", "hi", "hello", "guys", "yo", "alright", "welcome", "today", "basically", "honestly",
  "look", "listen", "um", "just", "let", "lets", "let's", "i wanted", "i want", "one of", "have you", "did you",
  "do you", "are you", "in this", "in today", "the thing", "a lot", "there is", "there are", "this is", "it is",
  "as a", "when it", "if you've", "you know",
  // French
  "alors", "bon", "bonjour", "salut", "coucou", "donc", "aujourd'hui", "dans cette", "dans ce", "je vais", "on va",
  "voilà", "en fait", "il y", "c'est", "est-ce", "vous savez", "tu sais",
  // Darija
  "salam", "slm", "salamo", "ahlan", "mrhba", "marhba", "lyoum", "lyouma", "f had", "daba ghadi", "ghadi n",
  "bghit ngoul", "bghit nhder", "kima", "wach", "chno", "chnou", "ach", "smhoo", "khouti", "drari",
];
const IMPERATIVES = new Set(
  (
    "stop steal copy delete try watch read save use build make write send take start quit never always don't dont do " +
    "put run check " +
    "arrête arrêtez essaie essayez regarde regardez copie sauvegarde enregistre utilise fais faites écris envoie " +
    "prends commence évite " +
    "sir dir chouf khod kteb sift jreb 7bes w9ef bda khlli zid sme3 tsna matdirch 3lla9 3la9"
  ).split(" "),
);
const YOU_RE = new RegExp(
  `${START}(you|your|you're|youre|yourself|tu|toi|ton|ta|tes|vous|votre|vos|nta|nti|ntoma|ntouma|dyalk|dyalek|dyalkom|lik|lek|likom|3ndk|3andek|3endek|rask|rasek|bghiti|anta|anti|أنت|انت|ديالك|عندك)${END}`,
  "iu",
);
const ME_RE = new RegExp(
  `${START}(i|my|me|we|our|je|j'|moi|mon|ma|mes|nous|notre|nos|on|ana|dyali|liya|3ndi|3andi|7na|dyalna|انا|أنا|ديالي)${END}`,
  "iu",
);
const NUMBER_TOKEN = new RegExp(`^(?:${NUMBER_SOURCE})$`, "u");
const PROPER_TOKEN = /^\p{Lu}\p{Ll}{2,}$/u;
const HASHTAG_RE = /(?:^|\s)#[\p{L}\p{N}_]+/u;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

const DEALBREAKERS: Array<[RegExp, string]> = [
  [/^\s*(?:stop scrolling|don'?t scroll|arr[eê]te de scroller|matscrollich|7bes ma tscrollich)/i, 'Opens with "stop scrolling". Asking for attention proves you have not earned it.'],
  [
    /\b(?:in (?:this|today'?s) (?:video|reel)|i'?m going to show you|i'?ll show you how|dans (?:cette|la) vid[ée]o|je vais (?:vous|te) montrer|f had (?:l'?|l )?(?:video|vid[ée]o|reel)|ghadi nwerrik|ghadi nwarikom)\b/i,
    "Video preamble. Delete it and open on the payoff.",
  ],
  [/^\s*(?:hey |hi |what'?s up |welcome |salut |bonjour |coucou |salam |slm |ahlan |mrhba |marhba )/i, "Greeting. Nobody came to the feed to be greeted."],
  [HASHTAG_RE, "Hashtag in the hook. Hashtags belong at the bottom of the caption, if anywhere."],
  [EMOJI_RE, "Emoji in the hook. On-screen text at hook size has room for words or for an emoji, not both."],
];

export const HOOK_CHECKS = ["LENGTH", "SPECIFICITY", "STAKES", "FRONTLOAD", "ADDRESS"] as const;
export type HookCheck = (typeof HOOK_CHECKS)[number];

export type HookResult = {
  hook: string;
  checks: Record<HookCheck, { score: number; detail: string }>;
  weakest: HookCheck;
  flags: string[];
  score: number;
  verdict: "STRONG" | "OK" | "WEAK";
};

function checkLength(text: string): [number, string] {
  const n = words(text).length;
  const secs = n / 2.75; // ~165 words per minute, spoken
  const chars = text.trim().length;
  let score = n >= 5 && n <= 12 ? 100 : n < 5 ? clamp(100 - (5 - n) * 20) : clamp(100 - (n - 12) * 11);
  if (chars > 60) score -= 12; // two lines of big on-screen text
  return [clamp(score), `${n} words, ${chars} chars, ~${secs.toFixed(1)}s spoken (want 5-12 words)`];
}

function checkSpecificity(text: string): [number, string] {
  const nums = count(NUMBER_SOURCE, text).map((value) => value.trim()).filter(Boolean);
  const propers = [...new Set(count(PROPER_SOURCE, text, "gmu"))];
  const spoken = lowerWords(text).filter((word) => SPOKEN_NUMBERS.has(word) || MONEY_WORDS.has(word));
  const hits = nums.length + propers.length + spoken.length;
  const score = hits === 0 ? 15 : clamp(45 + hits * 30);
  const found = [...nums.slice(0, 2), ...propers.sort().slice(0, 2), ...spoken.slice(0, 2)].join(", ");
  return [score, `${hits} concrete marker(s)` + (found ? `: ${found}` : " - no number, no name, nothing checkable")];
}

function checkStakes(text: string): [number, string] {
  const markers = [...new Set(lowerWords(text).filter((word) => STAKES.has(word)))].sort();
  if (/\$\s?\d|\d\s?(?:dh|dhs|mad|€)\b/i.test(text)) markers.push("a price");
  const n = markers.length;
  const score = n === 0 ? 20 : n === 1 ? 70 : 100;
  return [score, `${n} tension marker(s)` + (n ? `: ${markers.slice(0, 4).join(", ")}` : " - nothing is at stake in this line")];
}

function checkFrontload(text: string): [number, string] {
  const raw = words(text);
  if (!raw.length) return [0, "empty"];
  const low = lowerWords(text);
  const opener = low.slice(0, 2).join(" ");
  let penalty = 0;
  let hitOpener: string | null = null;
  for (const weak of WEAK_OPENERS) {
    if (opener.startsWith(weak) || low[0] === weak) {
      penalty = 30;
      hitOpener = weak;
      break;
    }
  }
  let payload: number | null = null;
  for (let i = 0; i < low.length; i++) {
    const token = low[i]!;
    if (
      STAKES.has(token) ||
      SPOKEN_NUMBERS.has(token) ||
      MONEY_WORDS.has(token) ||
      NUMBER_TOKEN.test(raw[i]!) ||
      (i > 0 && PROPER_TOKEN.test(raw[i]!))
    ) {
      payload = i;
      break;
    }
  }
  let base: number;
  let where: string;
  if (payload === null) {
    base = 30;
    where = "no payload word anywhere in the line";
  } else if (payload <= 3) {
    base = 100;
    where = `payload at word ${payload + 1}`;
  } else if (payload <= 6) {
    base = 70;
    where = `payload at word ${payload + 1}, could move forward`;
  } else {
    base = 40;
    where = `payload at word ${payload + 1}, too late`;
  }
  return [clamp(base - penalty), where + (hitOpener ? `; weak opener "${hitOpener}"` : "")];
}

function checkAddress(text: string): [number, string] {
  const low = lowerWords(text);
  if (YOU_RE.test(text)) return [100, "speaks to the viewer"];
  if (low[0] && IMPERATIVES.has(low[0])) return [90, `imperative opener ("${low[0]}")`];
  if (ME_RE.test(text)) return [70, "first person, no viewer named"];
  return [35, "third person, nobody in the room"];
}

export function scoreHook(text: string): HookResult {
  const hook = text.trim();
  const raw = {
    LENGTH: checkLength(hook),
    SPECIFICITY: checkSpecificity(hook),
    STAKES: checkStakes(hook),
    FRONTLOAD: checkFrontload(hook),
    ADDRESS: checkAddress(hook),
  } satisfies Record<HookCheck, [number, string]>;
  const flags = DEALBREAKERS.filter(([pattern]) => pattern.test(hook)).map(([, message]) => message);
  const scores = HOOK_CHECKS.map((check) => raw[check][0]);
  /* the weakest property caps the hook: one bad one is enough for the thumb */
  const overall = clamp(mean(scores) * 0.6 + Math.min(...scores) * 0.4 - flags.length * 15);
  const verdict = overall >= 70 && Math.min(...scores) >= 55 && !flags.length ? "STRONG" : overall >= 50 ? "OK" : "WEAK";
  const checks = Object.fromEntries(
    HOOK_CHECKS.map((check) => [check, { score: round1(raw[check][0]), detail: raw[check][1] }]),
  ) as HookResult["checks"];
  const weakest = HOOK_CHECKS.reduce((low, check) => (raw[check][0] < raw[low][0] ? check : low), HOOK_CHECKS[0]);
  return { hook, checks, weakest, flags, score: round1(overall), verdict };
}

/** Scores several hooks (one per line) and ranks them, best first. */
export function rankHooks(text: string): HookResult[] {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").replace(/^["“«]+|["”»]+$/g, "").trim())
    .filter(Boolean)
    .map(scoreHook)
    .sort((a, b) => b.score - a.score);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
