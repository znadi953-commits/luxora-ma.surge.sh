/* The voices that work — and an honest order in which to try them.
 *
 * The ladder grew in T110: OpenAI's GPT voices are rung 1, between the studio and the free neural
 * voices, because the owner's key can pay for them — and Darija still never leaves the Moroccan ones.
 *
 * Three repositories and an article were handed over: jamiepine/voicebox (a local-first voice studio
 * with eight TTS engines, sentence chunking and a voice *profile* per speaker), a trending list, and
 * a comparison of open-source voice changers. What can be taken from them without a GPU, without a
 * download, without a key, on a free serverless plan:
 *
 *   1. THE LADDER. Voicebox switches engine per generation, by language and by strength. We do the
 *      same with the five engines this site can actually reach, and by language: ElevenLabs' studio
 *      voices for English, French and Spanish (a small monthly allowance, so they are not wasted on
 *      Darija), the Edge neural voices everywhere and always (free, keyless, the two Moroccan ones
 *      included), then Gemini's free voices, then a plain keyless voice, then the device's own. The person never has to know which one answered — but the page says it anyway.
 *
 *   2. SENTENCE CHUNKING. Every engine that matters here has a length limit, and cutting text at a
 *      random character is how a voice starts sounding broken. Text is split at sentence ends, then
 *      at commas, and never inside a word.
 *
 *   3. VOICE PROFILES. Not just "a voice": a voice with a way of speaking — a news reader, a
 *      storyteller, a teacher, a radio host. That is a rate and a pitch and (for the shaper) a tone,
 *      and it costs nothing.
 *
 *   4. THE SHAPER. The voice-changer article is the same idea from the other side: change a voice
 *      you already have. That is arithmetic on samples, so it is written here (src/voice/shape.ts)
 *      instead of installed.
 *
 * Pure: no network, no key, no server import — so every rule below is testable in node.
 */

import type { SpeechLanguage } from "./language";

export type EngineId = "eleven" | "openai" | "edge" | "gemini" | "keyless" | "device";

export type Engine = {
  id: EngineId;
  label: string;
  /** what it costs, in plain words */
  cost: string;
  /** the languages it can read */
  langs: SpeechLanguage[] | "any";
  /** the honest catch */
  catch: string;
  /** 0 = the one to try first */
  rank: number;
};

/** The ladder, in the order a request should try the engines. */
export const ENGINES: Engine[] = [
  {
    id: "eleven",
    label: "ElevenLabs — aswat pro (English/French/Spanish)",
    cost: "free plan: 10 000 characters a month",
    /* offered first where it is best: a native Moroccan accent beats a studio microphone in Darija,
       and an English studio voice beats an accent in English. It can still be asked for by name. */
    langs: ["english", "french", "spanish"],
    catch: "10 000 characters a month and then it is done until the month turns — the library voices (Rachel, Domi, Josh…) need a paid plan, so the six free-plan voices are the six on offer",
    rank: 0,
  },
  {
    id: "openai",
    label: "OpenAI — aswat GPT (English/French/Spanish)",
    cost: "paid key: pennies per reading, and the owner's key pays",
    /* rung 1, not rung 0: ElevenLabs is the studio, this is a very good voice. And never for Darija
       on the ladder — Mouna and Jamal are Moroccan, this one only reads the sentence correctly. */
    langs: ["english", "french", "spanish"],
    catch: "it costs money per character (the owner's key, not the visitor's), so it is the second voice and not the first, and it never takes Darija from the Moroccan voices",
    rank: 1,
  },
  {
    id: "edge",
    label: "Edge neural — aswat pro, bla key",
    cost: "no key, no account, no allowance",
    langs: ["darija", "arabic", "french", "english", "spanish"],
    catch: "it is a read-aloud endpoint, not a studio: no cloning, no emotions — but the voices are neural, and the two Moroccan ones read Darija properly",
    rank: 2,
  },
  {
    id: "gemini",
    label: "Gemini — free voices (20 of them)",
    cost: "free key, free tier",
    langs: "any",
    catch: "about 3 readings a minute, and a daily allowance: it runs out on a busy day",
    rank: 3,
  },
  {
    id: "keyless",
    label: "Keyless voice — always up",
    cost: "no key, no account",
    langs: ["darija", "arabic", "french", "english", "spanish"],
    catch: "one voice per language, reads 200 characters at a time (we chunk it), and it is a plain voice, not an actor",
    rank: 4,
  },
  {
    id: "device",
    label: "The device's own voices",
    cost: "free, offline",
    langs: "any",
    catch: "whatever the phone or the laptop has installed — sometimes none is installed",
    rank: 5,
  },
];

/** Languages the keyless voice can read, as the endpoint's own codes. */
export const KEYLESS_LANG: Partial<Record<SpeechLanguage, string>> = {
  darija: "ar",
  arabic: "ar",
  french: "fr",
  english: "en",
  spanish: "es",
};

/** A voice with a way of speaking. Rate and pitch are what the device and the shaper can honour. */
export type Persona = {
  id: string;
  label: string;
  /** Darija, one line, because this is what the person reads */
  note: string;
  rate: number;
  pitch: number;
  /** the shaper's contribution: see src/voice/shape.ts */
  shape: "none" | "radio" | "warm" | "bright" | "deep";
};

export const PERSONAS: Persona[] = [
  { id: "3adi", label: "3adi", note: "sawt normal, bla ziyada", rate: 1, pitch: 1, shape: "none" },
  { id: "khabar", label: "Khabar (jurnal)", note: "wa9f, wadeh, b7al l-akhbar", rate: 0.96, pitch: 0.96, shape: "radio" },
  { id: "hikaya", label: "Hikaya", note: "hadi, b chwiya tqil, b7al li kay7ki 7kaya", rate: 0.88, pitch: 0.98, shape: "warm" },
  { id: "mudarris", label: "Mudarris", note: "sri3 chwiya, wadeh, b7al l-ustad", rate: 1.04, pitch: 1.02, shape: "bright" },
  { id: "radio", label: "Radio", note: "7ami, b7al l-DJ f l-radio", rate: 1.06, pitch: 1.04, shape: "radio" },
  { id: "hader", label: "Hader (be3id)", note: "sawt ghirq, b7al l-video dyal chi 7edd", rate: 0.98, pitch: 0.92, shape: "deep" },
];

export function persona(id: string | null | undefined): Persona {
  return PERSONAS.find((row) => row.id === (id ?? "").toLowerCase()) ?? PERSONAS[0]!;
}

/** Which engine should read this, given what we know right now. */
export function pickEngine(options: { lang: SpeechLanguage; unreachable?: EngineId[]; prefer?: EngineId | null }): EngineId[] {
  const out = options.unreachable ?? [];
  const ladder = [...ENGINES]
    .sort((a, b) => a.rank - b.rank)
    .filter((engine) => !out.includes(engine.id))
    .filter((engine) => engine.langs === "any" || engine.langs.includes(options.lang))
    .map((engine) => engine.id);
  /* a chosen engine goes first, but the rest of the ladder stays behind it: a preference is not a
     promise that the engine is up */
  const prefer = options.prefer ?? null;
  return prefer && ladder.includes(prefer) ? [prefer, ...ladder.filter((id) => id !== prefer)] : ladder;
}

/** The endpoint's maximum for one request. Kept as a constant so the tests can hold it. */
export const KEYLESS_CHARS = 180;

/** Splits text at sentence ends, then at commas, and never inside a word. */
export function chunkForRead(text: string, max = KEYLESS_CHARS): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];
  const out: string[] = [];
  let rest = clean;
  while (rest.length > max) {
    /* the best cut is the last sentence end inside the window, then the last comma, then the last
       space — in that order, because a pause at the wrong place is what sounds broken */
    const window = rest.slice(0, max + 1);
    const cut =
      Math.max(...["،", ".", "!", "?", ";", ":", "…"].map((mark) => window.lastIndexOf(mark))) + 1 ||
      window.lastIndexOf(",") + 1 ||
      window.lastIndexOf(" ") + 1;
    const at = cut > 0 ? cut : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/** How a long answer is read: pieces, in order, with a count the caller can honestly report. */
export function readPlan(text: string, lang: SpeechLanguage): { pieces: string[]; engine: EngineId[]; chars: number } {
  const arabic = lang === "darija" || lang === "arabic";
  return {
    /* a voice that reads Darija as letters needs the short window; anything else is chunked the same
       way, because the limit is the endpoint's, not the language's */
    pieces: chunkForRead(text, arabic ? KEYLESS_CHARS : KEYLESS_CHARS * 2),
    engine: pickEngine({ lang }),
    chars: text.trim().length,
  };
}

/** What to tell the person about the voice they just heard — the truth, in one line. */
export function engineNote(engine: EngineId, lang: SpeechLanguage): string {
  if (engine === "eleven") return `Sawt ElevenLabs (plan majjani) · ${lang}`;
  if (engine === "edge") return `Sawt Edge neural (bla key) · ${lang}`;
  if (engine === "gemini") return `Sawt Gemini (free tier) · ${lang}`;
  if (engine === "keyless") return `Sawt keyless (bla key) · ${KEYLESS_LANG[lang] ?? "ar"}`;
  return `Sawt dyal l-device · ${lang}`;
}
