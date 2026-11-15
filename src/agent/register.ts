/* Register: which Arabic this studio talks in.
 *
 * Two registers, and they are not dialects of a feature — they are two different readers:
 *
 *   darija  what people say in Casablanca. Written in Latin letters by the person, answered in the
 *           same script, and read aloud by a Moroccan voice (the answer is transliterated first, see
 *           src/voice/readable.ts).
 *   fusha   العربية الفصحى: the written standard. Answered in Arabic script, no Latin transliteration
 *           anywhere in the sentence, read by a Gulf/Egyptian neural voice that is trained on it.
 *
 * The choice is the person's, not the model's: it travels as `register` in the request body, is kept
 * in the browser, and every consumer (the agent's prompt, the voice route's choice of voice, the
 * transliteration step) reads it from here. One constant decides the default.
 *
 * Why a whole file: the two failure modes people hate are a Fusha answer that drifts into Darija
 * halfway, and a Darija answer that comes back in Fusha because the model felt formal. Both are
 * prevented by saying the rule once, in one place, and applying it in three.
 */

export type Register = "darija" | "fusha";

/** The studio's default. T124b: the owner asked for Fusha everywhere. */
export const DEFAULT_REGISTER: Register = "fusha";

export function readRegister(value: unknown): Register {
  const asked = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (asked === "fusha" || asked === "fos7a" || asked === "fus7a" || asked === "ar" || asked === "msa") return "fusha";
  if (asked === "darija" || asked === "darija_latin" || asked === "ma") return "darija";
  return DEFAULT_REGISTER;
}

/** The lines the agent's system prompt carries, per register. Short: a rule the model can hold. */
export const REGISTER_RULES: Record<Register, string> = {
  darija: `- ANSWER REGISTER: the person's own language — French in French, English in English, standard Arabic (فصحى) in Arabic script for anything they wrote in Arabic. Never Darija, never Latin-letter Arabic.`,
  fusha: `- ANSWER REGISTER: العربية الفصحى (Modern Standard Arabic), in Arabic script — this is a hard rule, not a preference.
  * Every sentence is Fusha: no Darija words (بغيت، دابا، مزيان، ديال، كاين، خاصني، كيفاش، علاش، غادي، بزاف، واخا، فحال), no French, no Latin-script transliteration of Arabic.
  * Use the standard connectives: و، ثم، كما، لكن، لذلك، ومن أجل ذلك، بالإضافة إلى، في المقابل، لذلك فإن. Not "و" chained five times without a subject.
  * A technical term with no settled Arabic word stays in Latin between parentheses on first use — dashboard (لوحة التحكم)، SEO (تحسين محركات البحث)، API (واجهة برمجية) — and afterwards the Arabic one alone.
  * Numbers, dates and currencies in Arabic words or Western digits with the Arabic unit: 3000 درهم، 9 دقائق، 61 أداة.
  * Diacritics are not written (no تشكيل); the text stays clean, but the orthography must be standard: الهمزات (إ، أ، ؤ، ئ) written correctly, التاء المربوطة where it belongs, no Egyptian or Gulf vocabulary.
  * Keep the same three-section shape as any other answer, and the same rule: the first sentence IS the answer.`,
};

export function registerRules(register: Register): string {
  return REGISTER_RULES[register];
}

/** The same rule again, at the END of the prompt.
 *
 * A register instruction competes with everything after it — and with `brain_search` the library
 * brief now arrives after the system prompt, in English. A free 70B model read that and answered in
 * Darija with the register set to Fusha. The rule is therefore repeated as the last line the model
 * sees, in one sentence, which is the form that survives a long context. */
export const REGISTER_TAIL: Record<Register, string> = {
  darija: "LAST LINE: reply in the person's own language — French, English or standard Arabic. Never Darija.",
  fusha: "LAST LINE: reply in العربية الفصحى only — Arabic script, no Darija word, no Latin word except a bracketed technical term on first use.",
};

export function registerTail(register: Register): string {
  return REGISTER_TAIL[register];
}
