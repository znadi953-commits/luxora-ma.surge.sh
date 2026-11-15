import { userFromRequest } from "@/auth/current";
import { EDGE_VOICES, speakEdge } from "@/voice/edge";
import { CATALOG_IDS } from "@/voice/edge-catalog";
import { ZIN_VOICE, ZIN_VOICE_IDS } from "@/voice/edge-voices";
import { ELEVEN_VOICES, elevenAvailable, speakEleven, type ElevenError } from "@/voice/eleven";
import { speakKeyless } from "@/voice/keyless";
import { OPENAI_LANGS, OPENAI_VOICES } from "@/voice/openai-voices";
import { openaiTtsAvailable, OpenAIError, speakOpenAI } from "@/voice/openai-tts";
import { detectSpeechLanguage } from "@/voice/language";
import { readRegister, type Register } from "@/agent/register";
import { forSpeech } from "@/voice/readable";
import { engineNote, PERSONAS, persona } from "@/voice/pro";
import { GEMINI_VOICES, speakGemini } from "@/voice/tts-gemini";

export const runtime = "nodejs";
/* A long answer is several turns of speech on one socket; give the function room for that. */
export const maxDuration = 60;

/* /api/voice/say — one voice, asked in the URL.
 *
 *   /api/voice/say?text=salam&lang=darija
 *   /api/voice/say?text=…&engine=keyless&download=1
 *   /api/voice/say?text=…&voice=Charon&persona=khabar
 *
 * The order is the ladder in src/voice/pro.ts: ElevenLabs' studio voices where they are best
 * (English, French, Spanish — a small monthly allowance, so not spent on Darija), then the Edge
 * neural voices for everything and always, then the free Gemini voices, then the plain keyless voice,
 * and the answer always says which one spoke in `x-zin-voice-engine` — a page that plays a plain
 * voice and calls it a studio voice would be lying.
 *
 * Public on purpose: a link to a voice is a link to a voice, and the person receiving it has no
 * account here. The text is not stored anywhere.
 */

const MAX_CHARS = 1200;

/* Une limite par adresse pour les appels anonymes : l'étage gratuit ne coûte pas de clé, mais il
 * coûte du CPU et de la bande passante, et un robot qui boucle est un robot qui ralentit tout le
 * monde. 120 phrases par heure et par adresse — de quoi lire une page entière, pas de quoi miner. */
const ANON_CALLS = new Map<string, { count: number; reset: number }>();
const ANON_LIMIT = 120;
const ANON_WINDOW = 60 * 60 * 1000;

function addressOf(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return (forwarded.split(",")[0] || request.headers.get("x-real-ip") || "local").trim();
}

function anonymousAllowed(ip: string): boolean {
  const now = Date.now();
  const entry = ANON_CALLS.get(ip);
  if (!entry || entry.reset < now) {
    ANON_CALLS.set(ip, { count: 1, reset: now + ANON_WINDOW });
    if (ANON_CALLS.size > 10_000) for (const [key, value] of ANON_CALLS) if (value.reset < now) ANON_CALLS.delete(key);
    return true;
  }
  if (entry.count >= ANON_LIMIT) return false;
  entry.count += 1;
  return true;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const text = (url.searchParams.get("text") ?? url.searchParams.get("q") ?? "").slice(0, MAX_CHARS);
  const asked = (url.searchParams.get("lang") ?? "").trim();
  /* `preset=jmara` is Zin's own voice, the fox on /agent: always the Edge rung (a cute mascot is not
     a reason to spend the studio allowance), always the same voice for the language it is speaking */
  const preset = (url.searchParams.get("preset") ?? "").trim().toLowerCase();
  const shape = persona(url.searchParams.get("persona"));
  const download = url.searchParams.get("download") === "1";

  if (!text.trim()) {
    return Response.json({ error: "write something in ?text=", voices: GEMINI_VOICES.map((row) => row.id), personas: PERSONAS.map((row) => row.id) }, { status: 400 });
  }
  const lang = (["darija", "arabic", "english", "french", "spanish", "other"] as const).includes(asked as never)
    ? (asked as ReturnType<typeof detectSpeechLanguage>)
    : detectSpeechLanguage(text);

  /* One normalisation for every engine: Markdown out (a voice reading "##" and "**" is noise in any
     language), and the Darija/Babel step inside it for the Arabic voices. Edge does this again for
     itself — it is idempotent — but doing it here means the other rungs are fixed too, and the answer
     can report the exact string that was spoken. */
  /* `register=fusha` (or the zin_register cookie the agent page keeps) decides the alphabet and the
     voice: MSA answers are read by a neural voice trained on MSA, Darija by the Moroccan one. */
  const register: Register = readRegister(url.searchParams.get("register") ?? cookieValue(request.headers.get("cookie") ?? "", "zin_register"));
  const prepared = forSpeech(text, register === "fusha" ? "arabic" : lang, register);
  /* the MSA voice: Hamed (ar-SA) reads الفصحى the way it is written; Zariyah if a woman is asked for */
  const fushaVoice = url.searchParams.get("gender") === "f" ? "ar-SA-ZariyahNeural" : "ar-SA-HamedNeural";

  let chosen = preset === "jmara" ? "edge" : (url.searchParams.get("engine") ?? "auto");

  /* ── la porte d'argent ────────────────────────────────────────────────────────────────────────
   * Trois des cinq étages de cette route coûtent de l'argent à chaque appel : ElevenLabs, OpenAI et
   * Gemini. La route est publique (une page de démonstration doit parler sans compte), donc sans ce
   * garde-fou n'importe quel robot qui découvre l'URL peut vider le compte du studio en boucle —
   * `GET /api/voice/say?text=ok` répondait `engine: eleven` à un visiteur anonyme.
   *
   * La règle : un visiteur non connecté obtient les étages gratuits (Edge puis keyless), et une
   * demande explicite d'une voix payante reçoit un 402 qui dit où est le compte. Un appelant connecté
   * garde tout. Rien n'est facturé pour un inconnu. */
  const paid = new Set(["eleven", "openai", "gemini"]);
  if (!(await userFromRequest(request))) {
    if (paid.has(chosen)) {
      return Response.json(
        {
          error: "Les voix ElevenLabs, OpenAI et Gemini coûtent au studio à chaque appel : elles demandent un compte.",
          free: "Sans compte : ?engine=edge ou ?engine=keyless — les mêmes phrases, voix neurales gratuites.",
          signin: "/login",
        },
        { status: 402, headers: { "x-zin-voice-engine": "edge" } },
      );
    }
    if (!anonymousAllowed(addressOf(request))) {
      return Response.json(
        { error: "Trop d'appels depuis cette adresse. Réessayez dans une heure, ou créez un compte." },
        { status: 429 },
      );
    }
    /* une voix précise a été demandée : garder l'étage qui la sert, sinon viser le gratuit */
    if (chosen !== "device" && chosen !== "keyless") chosen = "edge";
  }
  const voice = preset === "jmara" ? (ZIN_VOICE[lang] ?? "") : (url.searchParams.get("voice") ?? "");

  const tried: string[] = [];
  const failures: string[] = [];

  /* `voice=` speaks two dialects: an Edge id (`ar-MA-MounaNeural`) is a voice somebody picked on
     purpose, so it goes to rung 0 and does not fall through to a different engine first; a Gemini
     name (`Kore`) keeps the old meaning. */
  /* any voice the endpoint really has (src/voice/edge-catalog.ts, generated from the endpoint
     itself) may be asked for by id: the catalogue is the whitelist, so an id we do not know cannot
     turn this route into an open proxy for arbitrary SSML names */
  const edgeVoice = EDGE_VOICES.find((row) => row.id === voice)?.id ?? (ZIN_VOICE_IDS.includes(voice) || CATALOG_IDS.has(voice) ? voice : "");
  const elevenVoice = ELEVEN_VOICES.find((row) => row.id === voice)?.id ?? "";
  const openaiVoice = OPENAI_VOICES.find((row) => row.id === voice)?.id ?? "";

  /* rung 0 — the studio voices, where they are best, while the monthly allowance lasts. The rung
     remembers its own refusals (src/voice/eleven.ts), so a spent quota costs one 402 a half hour,
     not one per visitor. */
  const wantsEleven = chosen === "eleven" || Boolean(elevenVoice) || ((chosen === "auto" || chosen === "") && !edgeVoice && elevenAvailable().up && ["english", "french", "spanish"].includes(lang));
  if (wantsEleven && chosen !== "keyless" && chosen !== "edge" && chosen !== "gemini" && chosen !== "device") {
    try {
      const speech = await speakEleven(text, { voice: elevenVoice || undefined, lang });
      return audio(speech.audio, speech.mime, "eleven", `${engineNote("eleven", lang)} · ${speech.label} · ${speech.model}`, {
        download,
        lang,
        pieces: speech.pieces,
        seconds: speech.seconds,
        persona: shape.id,
        extra: {
          ...(failures.length ? { "x-zin-voice-why": encodeURIComponent(failures.join(" · ").slice(0, 300)) } : {}),
          "x-zin-voice-eleven-voice": speech.voice,
          "x-zin-voice-pieces": String(speech.pieces),
          "x-zin-voice-seconds": String(speech.seconds),
          /* what the engine actually read — the check the T122-style audits assert on */
          "x-zin-voice-read": encodeURIComponent(prepared.spoken.slice(0, 400)),
          "x-zin-voice-markdown": prepared.markdown ? "stripped" : "none",
          "x-zin-voice-transliterated": prepared.transliterated ? "yes" : "no",
        },
      });
    } catch (error) {
      const failure = (error as ElevenError).failure ?? "network";
      const message = error instanceof Error ? error.message : String(error);
      failures.push(message);
      tried.push("eleven");
      /* a voice the plan does not allow, or a key that is gone, is not a reason to keep the request
         waiting — but it is a reason to say so when the person asked for it by name */
      if (chosen === "eleven" && (failure === "no-key" || failure === "key")) return failed(failures, 502);
    }
  }

  /* rung 1 — OpenAI's voices: a very good second, paid by the owner's key. It answers English,
     French and Spanish by itself, and anything at all when somebody asks for it by name. */
  const wantsOpenAI =
    Boolean(openaiVoice) ||
    chosen === "openai" ||
    ((chosen === "auto" || chosen === "") && !edgeVoice && !elevenVoice && OPENAI_LANGS.includes(lang));
  if (wantsOpenAI && chosen !== "keyless" && chosen !== "edge" && chosen !== "gemini" && chosen !== "device" && !elevenVoice) {
    const state = openaiTtsAvailable();
    if (!state.up) {
      /* skipped is not the same as failed, and a page that hides the difference is lying by omission */
      failures.push(`openai: ma tjerrebch — ${state.why}`);
      if (chosen === "openai") return failed(failures, 502, "openai");
    } else {
      try {
        const speech = await speakOpenAI(text, { voice: openaiVoice || undefined, lang, speed: shape.rate });
        return audio(speech.audio, speech.mime, "openai", `${engineNote("openai", lang)} · ${speech.label} · ${speech.model}`, {
          download,
          lang,
          pieces: speech.pieces,
          seconds: speech.seconds,
          persona: shape.id,
          extra: {
            ...(failures.length ? { "x-zin-voice-why": encodeURIComponent(failures.join(" · ").slice(0, 300)) } : {}),
            "x-zin-voice-openai-voice": speech.voice,
            "x-zin-voice-pieces": String(speech.pieces),
            "x-zin-voice-seconds": String(speech.seconds),
          },
        });
      } catch (error) {
        const failure = (error as OpenAIError).failure ?? "network";
        failures.push(error instanceof Error ? error.message : String(error));
        tried.push("openai");
        if (chosen === "openai" && (failure === "no-key" || failure === "key")) return failed(failures, 502, "openai");
      }
    }
  }

  /* rung 2 — the neural voices: free, keyless, no allowance to run out of */
  if (chosen !== "gemini" && chosen !== "keyless" && chosen !== "device" && !elevenVoice) {
    try {
      const speech = await speakEdge(prepared.spoken, {
        voice: edgeVoice || (register === "fusha" && !voice ? fushaVoice : undefined),
        lang: register === "fusha" ? "arabic" : lang,
        rate: shape.rate,
        pitch: shape.pitch,
        register,
      });
      return audio(speech.audio, speech.mime, "edge", `${engineNote("edge", lang)} · ${EDGE_VOICES.find((row) => row.id === speech.voice)?.label ?? speech.voice} ${speech.lang}`, {
        download,
        lang: speech.lang,
        pieces: speech.pieces,
        seconds: speech.seconds,
        persona: shape.id,
        extra: {
          ...(failures.length ? { "x-zin-voice-why": encodeURIComponent(failures.join(" · ").slice(0, 300)) } : {}),
          "x-zin-voice-edge-voice": speech.voice,
          "x-zin-voice-pieces": String(speech.pieces),
          "x-zin-voice-seconds": String(speech.seconds),
          /* what the engine actually read — the check the T122-style audits assert on */
          "x-zin-voice-read": encodeURIComponent(speech.spoken.slice(0, 400)),
          "x-zin-voice-markdown": prepared.markdown ? "stripped" : "none",
          "x-zin-voice-transliterated": prepared.transliterated ? "yes" : "no",
          "x-zin-voice-register": register,
        },
      });
    } catch (error) {
      tried.push("edge");
      failures.push(edgeReason(error instanceof Error ? error.message : String(error)));
      if (chosen === "edge") return failed(failures, 502);
    }
  }

  /* rung 3 — the good voices, if their allowance has not run out */
  if (chosen !== "keyless" && chosen !== "edge" && chosen !== "device" && !edgeVoice) {
    try {
      const wav = await speakGemini(text, voice || "Kore");
      return audio(wav, "audio/wav", "gemini", engineNote("gemini", lang), { download, lang, pieces: 1 });
    } catch (error) {
      tried.push("gemini");
      failures.push(geminiReason(error instanceof Error ? error.message : String(error)));
      if (chosen === "gemini") return failed(failures, 429);
    }
  }

  /* rung 4 — the plain voice that has no allowance to run out of either */
  if (chosen !== "device") {
    try {
      const speech = await speakKeyless(text, lang);
      return audio(speech.audio, speech.mime, "keyless", `${engineNote("keyless", lang)} · ${speech.pieces} 9ta3`, {
        download,
        /* the code the endpoint actually spoke in — that is the useful fact, not the language name
           the caller used */
        lang: speech.lang,
        pieces: speech.pieces,
        seconds: speech.seconds,
        persona: shape.id,
        extra: {
          "x-zin-voice-pieces": String(speech.pieces),
          "x-zin-voice-seconds": String(speech.seconds),
          /* what the engine actually read — the check the T122-style audits assert on */
          "x-zin-voice-read": encodeURIComponent(prepared.spoken.slice(0, 400)),
          "x-zin-voice-markdown": prepared.markdown ? "stripped" : "none",
          "x-zin-voice-transliterated": prepared.transliterated ? "yes" : "no",
          /* and why the better voice did not answer, in the same breath: a fallback that hides its
             reason is indistinguishable from a lie about quality */
          ...(failures.length ? { "x-zin-voice-why": encodeURIComponent(failures.join(" · ").slice(0, 300)) } : {}),
        },
      });
    } catch (error) {
      tried.push("keyless");
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }

  /* rung 5 — the device's own voices are the caller's job; say so plainly rather than 500 */
  return Response.json(
    {
      error: "no voice found on the server right now — use the device voice (speechSynthesis)",
      tried,
      why: failures,
      lang,
      device: true,
      note: shape.note,
    },
    { status: 503, headers: { "x-zin-voice-engine": "device" } },
  );
}

function audio(
  body: Buffer,
  mime: string,
  engine: string,
  note: string,
  options: {
    download: boolean;
    lang: string;
    pieces: number;
    seconds?: number;
    persona?: string;
    extra?: Record<string, string>;
  },
) {
  return new Response(new Uint8Array(body), {
    status: 200,
    headers: {
      "content-type": mime,
      "content-length": String(body.length),
      /* a voice is worth caching: the same text and the same voice are the same bytes */
      "cache-control": "public, max-age=86400",
      "x-zin-voice-engine": engine,
      "x-zin-voice-note": encodeURIComponent(note),
      "x-zin-voice-lang": options.lang,
      ...(options.persona ? { "x-zin-voice-persona": options.persona } : {}),
      ...(options.extra ?? {}),
      ...(options.download
        ? { "content-disposition": `attachment; filename="zin-${engine}-${options.lang}.${mime === "audio/wav" ? "wav" : "mp3"}"` }
        : {}),
    },
  });
}

/** The Gemini voices have a daily allowance, and their own words for it are in English and in
 *  seconds. A person reading "try again in 3402 s" learns nothing; say it in Darija and in minutes. */
function geminiReason(message: string): string {
  const seconds = Number(/try again in (\d+(?:\.\d+)?)\s*s/i.exec(message)?.[1]) || 0;
  if (/quota|allowance|429|rate/i.test(message)) {
    if (seconds > 600) return `Gemini: l-quota l-majjaniya msalya — katrje3 f ~${Math.round(seconds / 60)} min`;
    if (seconds > 0) return `Gemini: the free quota is spent right now — it returns in about ${Math.round(seconds)} s`;
    return "Gemini: l-quota l-majjaniya msalya";
  }
  if (/key|401|403/i.test(message)) return "Gemini: l-key ma m9abla-ch";
  return `Gemini: ${message}`.slice(0, 160);
}

/** The Edge rung fails in three ways: the handshake, the voice's name, or silence. Say which. */
function edgeReason(message: string): string {
  if (/refused|403/i.test(message)) return "Edge: l-socket ma t7elch (403)";
  if (/in time|timeout/i.test(message)) return "Edge: ma jawbch f l-wa9t";
  return `Edge: ${message}`.replace(/^Edge: Edge: /, "Edge: ").slice(0, 140);
}

function failed(why: string[], status: number, engine = "gemini") {
  return Response.json({ error: why.join(" · ") || "ma qdertch n9ra", engine }, { status });
}

/** One cookie, read without the auth helpers: this route only wants `zin_register`. */
function cookieValue(header: string, name: string): string {
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}
