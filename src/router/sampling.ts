/* Sampling policy — one temperature per task, not one temperature for everything.
 *
 * Read from a general explainer of generative models (GANs, transformers, diffusion, VAEs), the one
 * line that applies to a studio like this is the plainest: the last step of a language model is a
 * softmax over the next token, and *how* you sample from it is a decision the caller makes. The same
 * model at 0.15 returns a JSON tool call; at 0.8 it returns a slogan. This repository was sending
 * **0.4 for every step of every job** — the tool choice, the code, the Darija voice-over and the
 * brand name — which is neither determinate where it must be nor alive where it should be.
 *
 * So the temperature is now a function of the task, decided in one place, and reported back to the
 * user in the run's own `model` event so it can be checked:
 *
 *   tool / json / repair   0.15 / 0.10 / 0.05   a tool call is a data structure, not prose
 *   code                   0.20                a wrong brace is not a creative choice
 *   factual                0.30                numbers, prices, lists, addresses
 *   translate              0.25                a linter would catch a wrong word
 *   long-form              0.50                a lesson or a plan needs room to move
 *   creative               0.75                names, slogans, logos, stories
 *
 * `top_p` is set alongside it and forwarded to the provider (src/router/engine.ts). Written as a
 * table with a reason per row, because "why 0.3" is the question a person will ask.
 */

export type TaskProfile = "tool" | "repair" | "code" | "factual" | "translate" | "long" | "creative" | "general";

export type Sampling = {
  profile: TaskProfile;
  temperature: number;
  topP: number;
  /** one line a person can read in the run log */
  why: string;
};

const TABLE: Record<TaskProfile, { temperature: number; topP: number; why: string }> = {
  tool: { temperature: 0.15, topP: 0.9, why: "a tool call is JSON: the words are fixed, only the arguments are free" },
  repair: { temperature: 0.05, topP: 0.9, why: "a repair must change the one thing that was wrong and nothing else" },
  code: { temperature: 0.2, topP: 0.95, why: "code has a right answer: a different brace is a bug, not a style" },
  factual: { temperature: 0.3, topP: 0.95, why: "numbers, prices and names must be repeated, not improvised" },
  translate: { temperature: 0.25, topP: 0.9, why: "a translation is checked word by word; drift is the failure mode" },
  long: { temperature: 0.5, topP: 0.95, why: "a plan or a lesson needs room to move without losing the thread" },
  creative: { temperature: 0.75, topP: 0.95, why: "names, slogans and stories are where the same answer twice is a bad answer" },
  general: { temperature: 0.4, topP: 0.95, why: "a conversation, where both extremes are wrong" },
};

/** Words that decide the profile, in the four languages this studio answers in. Lower-cased, and
 *  Darija is written the way people type it (3, 7, 9, 2). Order matters: the first table that
 *  matches wins, so the most deterministic task is checked first. */
const SIGNALS: { profile: TaskProfile; words: string[] }[] = [
  {
    profile: "code",
    words: [
      "code", "function", "bug", "debug", "typescript", "javascript", "python", "regex", "api endpoint", "sql",
      "html", "css", "react", "compile", "refactor", "stack trace",
      "كود", "برمجه", "برمجة", "خطا", "خطأ", "دالة", "كودات", "ديباغ",
      "dekhl", "khata", "code m3a", "koud",
    ],
  },
  {
    profile: "translate",
    words: [
      "translate", "translation", "traduis", "traduction", "ترجم", "ترجمة", "بالعربية", "بالفرنسية", "بالإنجليزية",
      "b l-francais", "b l-anglais", "tarjem",
    ],
  },
  {
    profile: "factual",
    words: [
      "price", "how much", "how many", "cost", "phone", "address", "email", "list of", "провер", "open now",
      "list", "find", "search for", "leads", "competitors",
      "audit", "security", "vulnerability", "test my", "check my", "review my",
      "افحص", "فحص", "امن", "أمن", "تدقيق", "ثغرة", "اختبر", "دقق",
      "شحال", "بشحال", "كم", "الثمن", "الاثمنة", "الأثمنة", "قائمة", "لائحة", "عنوان", "تيليفون", "هاتف", "بريد",
      "قائمة الزبناء", "زبناء", "منافس", "ابحث", "لقا", "شوف",
      "bch7al", "ch7al", "chhal", "9a2ima", "zbnа", "zban", "bghit list",
    ],
  },
  {
    profile: "long",
    words: [
      "plan", "lesson", "course", "report", "strategy", "roadmap", "explain in detail", "guide", "document",
      "build", "website", "landing page", "app", "dashboard", "redesign",
      "ابني", "بناء", "صاوب", "موقع", "تطبيق", "لوحة تحكم", "صفحة هبوط",
      "خطة", "خطّه", "درس", "دروس", "تقرير", "استراتيجية", "شرح مفصل", "دليل", "برنامج",
      "khata", "dars", "ta9rir", "char7",
    ],
  },
  {
    profile: "creative",
    words: [
      "name", "slogan", "tagline", "brand", "logo", "caption", "headline", "story", "poem", "jingle", "punchline",
      "creativity", "write me", "invent", "مبهر",
      "شعار", "لوغو", "سمية", "اسم", "سلوغان", "براند", "قصيدة", "حكاية", "قصة", "عنوان جذاب", "كتب لي",
      "ktab li", "smiya", "lougho", "ch3ar", "9issa",
    ],
  },
];

function hits(text: string, words: string[]): number {
  const hay = ` ${text.toLowerCase()} `;
  let found = 0;
  for (const word of words) if (hay.includes(word)) found += 1;
  return found;
}

/** Which kind of job is this? Deterministic, cheap, and inspectable — no model call. */
export function classifyTask(text: string): TaskProfile {
  const clean = (text ?? "").slice(0, 600);
  let best: { profile: TaskProfile; score: number } = { profile: "general", score: 0 };
  for (const row of SIGNALS) {
    const score = hits(clean, row.words);
    if (score > best.score) best = { profile: row.profile, score };
  }
  return best.profile;
}

/**
 * The sampling for a working step — with a ceiling.
 *
 * A step is supposed to be a tool call, which wants 0.15. But a free model very often answers the
 * question on step 1 without calling anything, and then that answer — three brand names, a slogan —
 * was written at 0.15 and came out flat. So a step runs at the *lower* of the answer's own
 * temperature and 0.35: cold enough that a JSON block still parses, warm enough that a model which
 * decides to answer directly is not frozen into the same three words.
 */
export function stepSampling(answer: Sampling): Sampling {
  const temperature = Math.max(0.15, Math.min(answer.temperature, 0.35));
  return {
    profile: "tool",
    temperature,
    topP: 0.9,
    why: `a step, capped at 0.35: the answer profile is ${answer.profile} (${answer.temperature}), and a step may not run colder than the answer it is about to write`,
  };
}

/**
 * The sampling for one model call.
 *
 * `phase` exists because the same sentence is two different jobs inside one run: choosing and
 * filling a tool call is deterministic, and writing the answer to the person is not.
 */
export function samplingFor(text: string, phase: "step" | "answer" | "repair" = "answer"): Sampling {
  if (phase === "repair") return { profile: "repair", ...TABLE.repair };
  if (phase === "step") return { profile: "tool", ...TABLE.tool };
  const profile = classifyTask(text);
  return { profile, ...TABLE[profile] };
}

/** The line the run log shows. Short on purpose: it sits next to the model's name. */
export function samplingNote(sampling: Sampling): string {
  return `${sampling.profile} · temp ${sampling.temperature} · top_p ${sampling.topP}`;
}
