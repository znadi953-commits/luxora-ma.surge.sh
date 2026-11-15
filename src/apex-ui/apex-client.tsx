"use client";

import { choiceLabel, markVoice, parseChoice, readVoiceChoice } from "@/voice/choice";
import { arabiziIfDarija, detectSpeechLanguage, VOICES } from "@/voice/language";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { ApexMap } from "@/apex/map";
import { ApexHead } from "./apex-head";
import "./apex-head.css";
import { ApexSalah, salamAnswer } from "./apex-salah";
import { asksAboutSalaat, CITIES, findCity, isGreeting, salaatInfo, salaatText } from "@/islam/prayer";
import { asksForMatch, leagueAsked, matchLine } from "@/sports/matches";
import { doorFor } from "./apex-doors";
import { ApexHud, type HudStats } from "./apex-hud";
import { VoicePicker } from "./voice-picker";

/* The face of Zin. You talk to it; it answers out loud.
 *
 * Voice in  → the microphone records, Whisper (src/voice/stt.ts) writes it down.
 * Thinking  → the same agent as /agent, with every tool it has, plus the site's own numbers as a
 *             brief — so it can answer about Zin itself without guessing.
 * Voice out → Gemini's free voices read the answer, after src/voice/convert.ts turns Latin Darija
 *             into Arabic letters (it is read far better that way).
 *
 * Nothing here is a mock: no step is skipped if the free tier answers, and every failure is said
 * out loud instead of being hidden behind an animation.
 */

type Turn = { who: "me" | "zin"; text: string; pending?: boolean; signup?: boolean };
type Msg = { role: "user" | "assistant"; content: string };
type State = "idle" | "listening" | "thinking" | "speaking";
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: { length: number; [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  start: () => void;
  stop: () => void;
};

const MAX_RECORD_MS = 30_000;

/* A free voice engine that just refused (quota for the minute, GPU for the day) is remembered
   for half an hour, so the next answer goes straight to the engine that still works instead of
   waiting for the same refusal again. Learning, kept on the device. */
const VOICE_MEMORY = "zin_voice_down";
function refusedRecently(label: string): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem(VOICE_MEMORY) || "{}") as Record<string, number>;
    return Date.now() - (saved[label] ?? 0) < 30 * 60_000;
  } catch {
    return false;
  }
}
function noteRefused(label: string): void {
  try {
    const saved = JSON.parse(localStorage.getItem(VOICE_MEMORY) || "{}") as Record<string, number>;
    saved[label] = Date.now();
    localStorage.setItem(VOICE_MEMORY, JSON.stringify(saved));
  } catch {
    /* private mode: nothing to remember */
  }
}
function forgetRefused(label: string): void {
  try {
    const saved = JSON.parse(localStorage.getItem(VOICE_MEMORY) || "{}") as Record<string, number>;
    delete saved[label];
    localStorage.setItem(VOICE_MEMORY, JSON.stringify(saved));
  } catch {
    /* ignore */
  }
}
const SILENCE_MS = 1_200;

/* Browsers ship a handful of voices; the deep male one is what the face should sound like when
   the free Gemini quota is spent. */
function siteVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  return window.speechSynthesis.getVoices();
}

function MicIcon({ on }: { on: boolean }) {
  return on ? (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

export function ApexClient({ map, brief }: { map: ApexMap; brief: string }) {
  const [state, setState] = useState<State>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [note, setNote] = useState("");
  const [node, setNode] = useState<string>("");
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [heard, setHeard] = useState("");
  const [learned, setLearned] = useState<string[]>([]);
  const [stats, setStats] = useState<HudStats>({ questions: 0, lastMs: 0, avgMs: 0, model: "", lane: "" });
  /* the face itself: the orb that reacts to the real sound, or the masked head drawn in T74. Both
     are our own drawing; which one a person prefers is their call and is remembered on the device. */
  /* T162: one face. The head is the one that breathes, blinks and speaks with the visitor's own
     voice; the orb and the mask were two other pictures of the same thing, and asking which one you
     wanted was a question nobody had. `ApexOrb` and `ApexFigure` stay in the tree, unused — they are
     three hundred lines of drawing that may come back for a poster. */
  /* the chain of what the agent actually did for the last question — the visible half of the idea */
  const [chain, setChain] = useState<{ id: string; label: string; ok?: boolean }[]>([]);
  /* the city whose prayer clock the face answers from — the same key the strip writes */
  const [cityId, setCityId] = useState("casablanca");
  /* the match the face just opened for this person: kept in the corner of the screen as well, for
     the case where the browser refused the window (a popup blocker with no gesture left to argue) */
  const [matchDoor, setMatchDoor] = useState<{ href: string; label: string } | null>(null);

  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const audio = useRef<HTMLAudioElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const analyser = useRef<AnalyserNode | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const silenceTimer = useRef<number | null>(null);
  const maxTimer = useRef<number | null>(null);
  const history = useRef<Msg[]>([]);
  const aborter = useRef<AbortController | null>(null);
  /* two engines on one utterance: Whisper (server, better Darija) records the audio, and the
     browser's own recogniser writes a live transcript as a second opinion — so a missing Groq
     key or a bad upload never leaves the face deaf. */
  const recognition = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const liveText = useRef("");
  const whisperFailed = useRef("");
  const talkRef = useRef<HTMLDivElement | null>(null);
  /* the level the orb paints: the microphone while listening, the voice while speaking. The state
     is read through a ref so the callback the canvas holds never changes identity mid-animation. */
  const levelState = useRef<State>("idle");
  levelState.current = state;
  const voiceAnalyser = useRef<AnalyserNode | null>(null);
  const voiceCtx = useRef<AudioContext | null>(null);
  const voiceBound = useRef<HTMLAudioElement | null>(null);
  const meter = useRef<Uint8Array<ArrayBuffer> | null>(null);

  const positions = useMemo(
    () =>
      map.nodes.map((n) => {
        const rad = (n.angle * Math.PI) / 180;
        return { ...n, x: 50 + Math.cos(rad) * 44 * n.radius, y: 50 - Math.sin(rad) * 39 * n.radius };
      }),
    [map.nodes],
  );

  useEffect(() => {
    const el = talkRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns]);

  useEffect(
    () => () => {
      stopEverything();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [],
  );

  function stopEverything() {
    if (silenceTimer.current) window.clearTimeout(silenceTimer.current);
    if (maxTimer.current) window.clearTimeout(maxTimer.current);
    silenceTimer.current = null;
    maxTimer.current = null;
    if (recorder.current && recorder.current.state !== "inactive") {
      try {
        recorder.current.stop();
      } catch {
        /* already stopped */
      }
    }
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (audioCtx.current && audioCtx.current.state !== "closed") void audioCtx.current.close().catch(() => {});
    audioCtx.current = null;
    analyser.current = null;
  }

  const stopSpeaking = useCallback(() => {
    if (audio.current) {
      audio.current.pause();
      audio.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setState("idle");
  }, []);

  /* the city a person last chose, and the level the face is painted with */
  useEffect(() => {
    try {
      const city = localStorage.getItem("zin:city");
      if (city) setCityId(city);
      const onCity = (event: Event) => {
        const detail = (event as CustomEvent<string>).detail;
        if (detail) setCityId(detail);
      };
      window.addEventListener("zin:city", onCity);
      return () => window.removeEventListener("zin:city", onCity);
    } catch {
      /* private mode: the default stands */
      return undefined;
    }
  }, []);

  /* A voice played by the audio element can be measured: the orb then moves with the real sound of
     the answer instead of a guessed rhythm. The browser's own speechSynthesis gives no level, so
     there the face breathes slowly — it is never claimed to be measuring something it cannot. */
  const bindVoiceLevel = useCallback((element: HTMLAudioElement) => {
    try {
      if (voiceBound.current === element) return;
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      voiceCtx.current ??= new Ctor();
      const source = voiceCtx.current.createMediaElementSource(element);
      const node = voiceCtx.current.createAnalyser();
      node.fftSize = 512;
      source.connect(node);
      node.connect(voiceCtx.current.destination);
      voiceAnalyser.current = node;
      voiceBound.current = element;
    } catch {
      /* the level is decoration: it must never be the reason the voice fails */
    }
  }, []);

  const readLevel = useCallback(() => {
    const mode = levelState.current;
    const node = mode === "speaking" ? voiceAnalyser.current : mode === "listening" ? analyser.current : null;
    if (node) {
      meter.current ??= new Uint8Array(new ArrayBuffer(512));
      const buffer = meter.current;
      node.getByteTimeDomainData(buffer);
      let sum = 0;
      for (const value of buffer) {
        const centred = (value - 128) / 128;
        sum += centred * centred;
      }
      return Math.min(1, Math.sqrt(sum / buffer.length) * 3.4);
    }
    if (mode === "speaking") return 0.16 + 0.1 * Math.sin(Date.now() / 220);
    return 0;
  }, []);

  /* ── speak the answer ──────────────────────────────────────────────── */
  const speak = useCallback(async (text: string) => {
    /* what is READ is the answer, not a summary of it: lists become sentences and the block marks
       go, but no sentence is dropped — a person who asked a question hears all of the reply */
    const clean = text
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/^\s*[-*•]\s*/gm, ". ")
      .replace(/[*_#>`]/g, "")
      .replace(/\s+/g, " ")
      .replace(/\.\s*\./g, ".")
      .trim();
    if (!clean) {
      setState("idle");
      return;
    }
    setState("speaking");
    const spoken = clean.slice(0, 2_000);
    /* two free engines, in order of how good they sound:
       1. Gemini's Algenib — low, gravelly, the hood in the picture;
       2. VoiceStudio's OmniVoice on the free Hugging Face GPU, Darija voice, male and low —
          this is the one that still speaks Darija when Gemini's free minute is spent.
       Only when BOTH are unavailable does the browser read it. */
    /* The voice follows the language of the answer: Darija and Arabic get the deep Moroccan pick,
       English/French/Spanish get their own. `arabize` is left off on purpose — the route converts
       arabizi with its own table in milliseconds instead of a model call. */
    const lang = detectSpeechLanguage(spoken);
    const pick = VOICES[lang];
    /* The person's own choice wins over the language default; "auto" keeps following the language.
       A voice already installed on the device is spoken there: no request, no quota, no 429 — it
       answers in the same breath as the click. */
    const chosen = parseChoice(readVoiceChoice());
    const voiceId = chosen.kind === "gemini" ? chosen.voice : pick.gemini;
    if (chosen.kind === "device" && typeof window !== "undefined" && "speechSynthesis" in window) {
      const installed = window.speechSynthesis.getVoices().find((voice) => voice.voiceURI === chosen.uri);
      if (installed) {
        /* a Moroccan voice reading Latin letters reads the LETTERS ("three-andi"): convert the words
           first, exactly as the server does for the Gemini voices */
        const utter = new SpeechSynthesisUtterance(installed.lang.toLowerCase().startsWith("ar") ? arabiziIfDarija(spoken).text : spoken);
        utter.voice = installed;
        utter.lang = installed.lang;
        utter.pitch = pick.pitch;
        utter.rate = 0.96;
        utter.onend = () => setState("idle");
        utter.onerror = () => setState("idle");
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
        return;
      }
    }
    /* Five rungs now, and the first is the point of T106: the Edge neural voices, free and keyless,
       with the two Moroccan ones reading Darija properly. Then Gemini (good, small allowance), then
       omnivoice for Darija, then the plain keyless voice — so the face keeps a voice on the day both
       quota engines are spent, which is exactly the day a person notices that a face has no voice. */
    const engines: { label: string; body?: Record<string, unknown>; url?: string }[] = [
      {
        label: "edge",
        url: `/api/voice/say?engine=edge&lang=${encodeURIComponent(lang)}&persona=${encodeURIComponent("3adi")}&text=${encodeURIComponent(spoken.slice(0, 1150))}`,
      },
      { label: "gemini", body: { text: spoken, lang, voice: voiceId } },
      ...(lang === "darija" || lang === "arabic"
        ? [{ label: "omnivoice", body: { text: spoken, engine: "omnivoice", mode: "design", language: "darija", gender: "male", age: "adult", pitch: "low", speed: 0.95 } }]
        : []),
      {
        label: "keyless",
        url: `/api/voice/say?engine=keyless&lang=${encodeURIComponent(lang)}&persona=${encodeURIComponent("3adi")}&text=${encodeURIComponent(spoken.slice(0, 1150))}`,
      },
    ];
    let lastError = "";
    for (const engine of engines) {
      /* a free engine that refused a minute ago still refuses now: remember it for half an
         hour instead of making every answer wait for the same 429 and the same 502 */
      if (refusedRecently(engine.label)) {
        lastError = `${engine.label} refused a moment ago`;
        continue;
      }
      try {
        const res = await fetch(engine.url ?? "/api/voice/speak", {
          ...(engine.url
            ? { signal: AbortSignal.timeout(12_000) }
            : {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify(engine.body),
                signal: AbortSignal.timeout(12_000),
              }),
        });
        if (!res.ok) {
          if (res.status === 429 || res.status >= 500) noteRefused(engine.label);
          const info = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(info.error || `voice ${res.status}`);
        }
        forgetRefused(engine.label);
        if (engine.label === "gemini") markVoice(voiceId, lang, { ok: true, ms: 0, at: Date.now() });
        const type = res.headers.get("content-type") || "";
        let url = "";
        if (type.includes("json")) {
          const info = (await res.json()) as { url?: string };
          if (!info.url) throw new Error("no audio");
          url = info.url;
        } else {
          url = URL.createObjectURL(await res.blob());
        }
        const el = audio.current ?? new Audio();
        audio.current = el;
        bindVoiceLevel(el);
        el.src = url;
        el.playbackRate = 0.94;
        el.onended = () => setState("idle");
        el.onerror = () => setState("idle");
        await el.play();
        return;
      } catch (error) {
        if (error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError")) noteRefused(engine.label);
        lastError = error instanceof Error ? error.message : String(error);
      }
    }
    {
      /* both free engines refused (quota, a missing key, a blocked autoplay): read it with the
         browser's own voice instead of leaving the face silent */
      const message = lastError;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        /* a device voice in Arabic must not be handed Latin letters either */
        const utter = new SpeechSynthesisUtterance(spoken);
        /* the device's own voice in the right language: ar-MA when it has one, then ar, then the
           installed voices of that language. A phone that ships a Moroccan voice sounds right. */
        const voices = siteVoices().filter((voice) => voice.lang);
        const preferred = pick.browser
          .map((wanted) => voices.find((voice) => voice.lang.toLowerCase() === wanted.toLowerCase()))
          .find(Boolean);
        const sameFamily = preferred ?? voices.find((voice) => pick.browser.some((wanted) => voice.lang.toLowerCase().startsWith(wanted.slice(0, 2))));
        utter.lang = sameFamily?.lang ?? (pick.browser[0] ?? "en-GB");
        if (sameFamily) utter.voice = sameFamily;
        utter.pitch = pick.pitch;
        utter.rate = 0.96;
        if (utter.lang.toLowerCase().startsWith("ar")) utter.text = arabiziIfDarija(spoken).text;
        const deep = voices.find((voice) => /male|homme|masc|Mehdi|Jamal|Google UK English Male/i.test(voice.name));
        if (deep && (!sameFamily || deep.lang.slice(0, 2) === sameFamily.lang.slice(0, 2))) utter.voice = deep;
        utter.onend = () => setState("idle");
        utter.onerror = () => setState("idle");
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
        setNote(`Zin voice did not start (${message}) — reading it with the browser voice.`);
      } else {
        setNote(`Voice did not start: ${message}`);
        setState("idle");
      }
    }
  }, [bindVoiceLevel]);

  /* Two kinds of question do not go to a model at all.
   *
   * "What do you have?" and a tap on a node are facts about THIS build, not a conversation. A free
   * model happily invents a plausible industry list ("penetration testing, key management…") when
   * the truthful answer is the four tools in this codebase. So the face answers those itself, from
   * the map, instantly and exactly — and reads the answer out loud the same way. */
  const sayLocally = useCallback(
    async (question: string, body: string) => {
      stopSpeaking();
      /* answered from this build's own numbers: say so in the chain, so a short answer is not
         mistaken for a model that skipped the work */
      setChain([{ id: "map", label: "answered from this build — no model, no tool", ok: true }]);
      setTurns((prev) => [...prev.slice(-4), { who: "me", text: question }, { who: "zin", text: body }]);
      history.current = [...history.current, { role: "user" as const, content: question }, { role: "assistant" as const, content: body }].slice(-8);
      await speak(body);
    },
    [speak, stopSpeaking],
  );

  const nodeAnswer = useCallback(
    async (id: string) => {
      const found = map.nodes.find((item) => item.id === id);
      if (!found) return;
      setNode(id);
      setChain([{ id: `node:${id}`, label: `node · ${found.label} — from Zin map`, ok: true }]);
      const lines = [
        `${found.label} — ${found.line}.`,
        `Tools: ${found.tools.join(", ")}.`,
        found.page ? `And Zin has a page for it: ${found.page.label} (${found.page.href}).` : "",
      ].filter(Boolean);
      await sayLocally(`${found.label}?`, lines.join("\n"));
    },
    [map.nodes, sayLocally],
  );

  /* "machi haka", "ghalti", "3awd goulha b darija", "ma fhemtch", and the French equivalents. */
  const looksLikeCorrection = (text: string): boolean =>
    /(ghalat|ghalti|ghalta|machi haka|mashi haka|ma fhemtch|mafhemtch|3awd goul|3awd gol|3awed|b darija|bled dyalna|faux|c'est pas ça|pas comme ça|tu t'es tromp|réponds en darija)/i.test(
      text,
    );

  /* what the face has been taught this session — shown in the bar, so learning is visible */
  const learnedNote = learned.length
    ? `${learned.length} correction${learned.length > 1 ? "s" : ""} learned from you — I will use them from now on`
    : "";

  const ABOUT_SELF = /(chnou|chnow|ch7al|what|which|kifach|wach|fin)\b[\s\S]{0,40}\b(adawat|tools?|skills?|capacit|t9der|can you|3ndek)/i;

  const selfAnswer = useCallback(async (question: string) => {
    const lower = question.toLowerCase();
    const named = map.nodes.find((item) => lower.includes(item.label.toLowerCase()) || (item.id === "security" && /securit|sécurit|amni/i.test(question)));
    if (named) {
      const lines = [`${named.label} — ${named.line}.`, `L-adawat: ${named.tools.join(", ")}.`, named.page ? `f Zin: ${named.page.label} (${named.page.href}).` : ""].filter(Boolean);
      await sayLocally(question, lines.join("\n"));
      return true;
    }
    if (!ABOUT_SELF.test(question)) return false;
    const groups = map.nodes.map((item) => `${item.label}: ${item.tools.join(", ")}`).join("\n");
    await sayLocally(question, `${map.summary}\n\n${groups}`);
    return true;
  }, [map.nodes, map.summary, sayLocally]);

  /* ── ask the agent ─────────────────────────────────────────────────── */
  const ask = useCallback(
    async (questionGiven: string) => {
      let question = questionGiven;
      const text = question.trim();
      if (!text) return;
      setNote("");
      /* A correction is worth more than any prompt: it is how THIS person wants to be answered.
         It is saved on the account's shelf (the same one the agent is briefed from), so the mistake
         does not come back tomorrow. Nothing is saved unless the words really are a correction. */
      if (looksLikeCorrection(text)) {
        const was = [...turns].reverse().find((turn) => turn.who === "zin")?.text ?? "";
        const said = text.slice(0, 400);
        setLearned((prev) => [...prev, said].slice(-6));
        void fetch("/api/apex/correction", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ said, was }),
        }).catch(() => null);
      }
      /* A greeting deserves the greeting back, and the clock is not a question for a model: the sun
         already answered it. Both are computed here, in this tab, with no request at all. */
      /* the city named in the question wins over the one remembered on the device */
      const city = findCity(text) ?? findCity(cityId) ?? CITIES[0];
      const aboutSalaat = asksAboutSalaat(text);
      if (aboutSalaat || (isGreeting(text) && text.trim().split(/\s+/).length <= 6)) {
        const info = salaatInfo({ city, when: new Date() });
        const answer = aboutSalaat ? salaatText(info, "fr") : salamAnswer(city, new Date());
        stopSpeaking();
        setChain([{ id: "salah", label: "hisab s-salat — mn l-chems, f had l-device", ok: true }]);
        setTurns((prev) => [...prev.slice(-4), { who: "me", text }, { who: "zin", text: answer }]);
        history.current = [...history.current, { role: "user" as const, content: text }, { role: "assistant" as const, content: answer }].slice(-8);
        await speak(answer);
        return;
      }
      /* ── the match: the wish, not the command ────────────────────────────
         "BAGHI ntfarrje f match li kayn l-yom" is not a syntax to learn. The window opens here,
         inside the same gesture as the click or the end of the microphone, so the browser counts it
         as the person's own act; then it is pointed at the match itself — the live one first, then
         the biggest league, then the nearest kick-off. Nothing is asked of them in between. */
      if (asksForMatch(text)) {
        const league = leagueAsked(text);
        const door = window.open("/match?from=face", "zin-match", "popup,width=1120,height=860");
        stopSpeaking();
        setChain([{ id: "match", label: "today’s fixtures — public feed, no key", ok: true }]);
        try {
          const response = await fetch(`/api/match?say=1${league ? `&league=${league}` : ""}`);
          const data = (await response.json()) as { matches?: { id: string }[]; say?: string; error?: string };
          if (!response.ok) throw new Error(data.error || `match ${response.status}`);
          const list = data.matches ?? [];
          if (!list.length) throw new Error("no match in the feed today");
          const top = list[0];
          const href = `/match?id=${encodeURIComponent(top.id)}${league ? `&league=${encodeURIComponent(league)}` : ""}&from=face`;
          if (door && !door.closed) door.location.href = href;
          else setMatchDoor({ href, label: "Open the match" });
          const answer =
            data.say?.trim() ||
            (list.length ? `Today’s match: ${matchLine(top as never)}` : "No match found today in the public feed.");
          setTurns((prev) => [...prev.slice(-4), { who: "me", text }, { who: "zin", text: `${answer}\n\nThe match window is open.` }]);
          history.current = [...history.current, { role: "user" as const, content: text }, { role: "assistant" as const, content: answer }].slice(-8);
          await speak(answer);
        } catch (caught) {
          const why = caught instanceof Error ? caught.message : String(caught);
          const answer = `The fixtures feed did not answer (${why}). The match page still opens — the official link is always there.`;
          if (door && !door.closed) door.location.href = "/match?from=face";
          else setMatchDoor({ href: "/match?from=face", label: "Open the match" });
          setTurns((prev) => [...prev.slice(-4), { who: "me", text }, { who: "zin", text: answer }]);
          await speak(answer);
        }
        return;
      }
      /* ── the other doors ──────────────────────────────────────────────────
         The same idea, for the pages that do not need a ranking: "holl liya l-watch", "bghit nchouf
         tayarat f sma'i", "dini l l-studio". A door opens only when the person is asking to be taken
         somewhere and names a page we actually serve — otherwise the sentence is answered in words,
         which is what a question deserves. */
      const door = doorFor(text);
      if (door) {
        window.open(door.href, "zin-door", "popup,width=1120,height=860");
        stopSpeaking();
        setChain([{ id: `door-${door.id}`, label: `${door.label} — open in the window`, ok: true }]);
        const answer = `Hahowa: ${door.label}. L-fentre t7el.`;
        setTurns((prev) => [...prev.slice(-4), { who: "me", text }, { who: "zin", text: answer }]);
        history.current = [...history.current, { role: "user" as const, content: text }, { role: "assistant" as const, content: answer }].slice(-8);
        await speak(answer);
        return;
      }
      if (await selfAnswer(text)) return;
      stopSpeaking();
      setState("thinking");
      setChain([]);
      history.current = [...history.current, { role: "user" as const, content: text }].slice(-8);
      setTurns((prev) => [...prev.slice(-4), { who: "me", text }, { who: "zin", text: "…", pending: true }]);

      const control = new AbortController();
      aborter.current = control;

      /* THE FAST LANE. One model call with the site's brief — two to five seconds instead of the
         agent's planning loop. The same route turns an Arabic-script transcript into Latin Darija
         first, and repairs an answer that drifts into another language. It hands the question back
         ("needTool") only when the question really needs a tool. */
      try {
        const fast = await fetch("/api/apex/answer", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ messages: history.current, brief }),
          signal: control.signal,
        });
        if (fast.status === 429) {
          /* the three free questions are spent: say so, in the face's own line, and stop — walking
             on to the agent would only 401 in the person's face */
          const spent = (await fast.json().catch(() => ({}))) as { error?: string; signup?: boolean };
          const said = spent.error || "You have used the free questions. Create a free account and carry on.";
          setTurns((prev) => prev.map((turn) => (turn.pending ? { who: "zin", text: said, signup: Boolean(spent.signup) } : turn)));
          setState("idle");
          return;
        }
        if (fast.ok) {
          const quick = (await fast.json()) as { text?: string; needTool?: boolean; question?: string; ms?: number; model?: string; trial?: number };
          if (typeof quick.ms === "number" && quick.ms > 0 && !quick.needTool) {
            setStats((prev) => {
              const questions = prev.questions + 1;
              return {
                questions,
                lastMs: quick.ms ?? 0,
                avgMs: Math.round((prev.avgMs * prev.questions + (quick.ms ?? 0)) / questions),
                model: quick.model ?? prev.model,
                lane: "face",
              };
            });
          } else if (quick.needTool) {
            setStats((prev) => ({ ...prev, questions: prev.questions + 1, lane: "agent" }));
          }
          if (!quick.needTool && quick.text && quick.text.trim().length > 1) {
            const trial = typeof quick.trial === "number" ? ` · ${quick.trial} free questions left` : "";
            setChain([{ id: "face", label: `direct answer · ${quick.model ?? "model"}${trial}`, ok: true }]);
            const said = quick.text.trim();
            history.current = [...history.current, { role: "assistant" as const, content: said }].slice(-8);
            setTurns((prev) => prev.map((turn) => (turn.pending ? { who: "zin", text: said } : turn)));
            await speak(said);
            return;
          }
          /* it needs a tool: the agent takes over with the question it named */
          if (quick.needTool && quick.question) question = quick.question;
        }
      } catch {
        /* the fast lane is down or slow: the agent below still answers */
      }

      let answer = "";
      let steps: string[] = [];
      try {
        const res = await fetch("/api/agent", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ messages: history.current, mode: "quick", brief, face: true }),
          signal: control.signal,
        });
        if (!res.ok || !res.body) {
          const info = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(info.error || `agent ${res.status}`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            const line = frame.split("\n").find((part) => part.startsWith("data:"));
            if (!line) continue;
            let event: { type?: string; text?: string; tool?: string; label?: string; message?: string; id?: string; ok?: boolean };
            try {
              event = JSON.parse(line.slice(5).trim());
            } catch {
              continue;
            }
            if (event.type === "step" && (event.tool || event.label)) {
              steps = [...steps, event.label || event.tool || ""].slice(-3);
              setChain((prev) => [...prev.slice(-5), { id: event.id ?? event.tool ?? String(prev.length), label: event.label || event.tool || "" }]);
              setTurns((prev) =>
                prev.map((turn) => (turn.pending ? { ...turn, text: `${steps.join(" · ")}…` } : turn)),
              );
            } else if (event.type === "result" && event.id) {
              /* a step that finished is marked, so the chain reads as what happened, not a plan */
              setChain((prev) => prev.map((row) => (row.id === event.id ? { ...row, ok: event.ok !== false } : row)));
            } else if (event.type === "answer" && event.text) {
              answer = event.text;
            } else if (event.type === "error") {
              throw new Error(event.message || "the agent did not answer");
            }
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setTurns((prev) =>
          prev.map((turn) =>
            turn.pending ? { who: "zin", text: `Ma 9dertch njaweb: ${message}`, pending: false } : turn,
          ),
        );
        setNote(message);
        setState("idle");
        return;
      }

      if (!answer.trim()) {
        setTurns((prev) => prev.map((turn) => (turn.pending ? { who: "zin", text: "I found no answer.", pending: false } : turn)));
        setState("idle");
        return;
      }
      history.current = [...history.current, { role: "assistant" as const, content: answer }].slice(-8);
      setTurns((prev) => prev.map((turn) => (turn.pending ? { who: "zin", text: answer } : turn)));
      await speak(answer);
    },
    [brief, selfAnswer, speak, stopSpeaking],
  );

  /* ── listen ────────────────────────────────────────────────────────── */
  const stopListening = useCallback(() => {
    if (silenceTimer.current) window.clearTimeout(silenceTimer.current);
    if (maxTimer.current) window.clearTimeout(maxTimer.current);
    silenceTimer.current = null;
    maxTimer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (audioCtx.current && audioCtx.current.state !== "closed") void audioCtx.current.close().catch(() => {});
    audioCtx.current = null;
    try {
      recognition.current?.stop();
    } catch {
      /* already stopped */
    }
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  }, []);

  /* The browser's own speech recogniser, as a live second opinion while Whisper has the file. */
  const startBrowserRecogniser = useCallback(() => {
    const born = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = born.SpeechRecognition ?? born.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = "ar-MA";
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let text = "";
        for (let i = 0; i < event.results.length; i += 1) text += `${event.results[i]![0]!.transcript} `;
        liveText.current = text.trim();
        setHeard(liveText.current.slice(-120));
      };
      rec.onerror = () => {
        /* a phone without the language, or no permission: Whisper is still recording */
      };
      rec.start();
      recognition.current = rec as unknown as { stop: () => void; abort: () => void };
    } catch {
      /* no recogniser on this browser — the file still goes to Whisper */
    }
  }, []);

  const startListening = useCallback(async () => {
    if (state === "listening") {
      stopListening();
      return;
    }
    if (state === "speaking") stopSpeaking();
    setNote("");
    setHeard("");
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = media;
      chunks.current = [];
      liveText.current = "";
      whisperFailed.current = "";
      startBrowserRecogniser();
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(
        (type) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type),
      );
      const rec = new MediaRecorder(media, mime ? { mimeType: mime } : undefined);
      recorder.current = rec;

      /* stop by itself when the room goes quiet, so the person never has to press twice */
      try {
        const ctx = new AudioContext();
        audioCtx.current = ctx;
        const source = ctx.createMediaStreamSource(media);
        const node = ctx.createAnalyser();
        node.fftSize = 1024;
        source.connect(node);
        analyser.current = node;
        const data = new Uint8Array(node.fftSize);
        const tick = () => {
          if (!analyser.current) return;
          analyser.current.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i]! - 128));
          if (peak > 7) {
            if (silenceTimer.current) window.clearTimeout(silenceTimer.current);
            silenceTimer.current = window.setTimeout(() => stopListening(), SILENCE_MS);
          }
          if (recorder.current && recorder.current.state === "recording") requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      } catch {
        /* no analyser: the max timer still ends it */
      }
      maxTimer.current = window.setTimeout(() => stopListening(), MAX_RECORD_MS);

      rec.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data);
      };
      rec.onstop = async () => {
        setState("thinking");
        const blob = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
        chunks.current = [];
        if (blob.size < 2000) {
          setNote("I heard nothing — speak again.");
          setState("idle");
          return;
        }
        try {
          const form = new FormData();
          form.append("file", new File([blob], "sawt.webm", { type: blob.type || "audio/webm" }));
          form.append("model", "fast");
          /* Whisper's <|lang|> tag decides the alphabet, and it was measured on a
             real recording: with <|ar|> the Darija comes back almost word for
             word ("بغيت نعرف شنو هي الأدوات اللي عندك في السيكوريتي"), without the
             tag it comes back as guessed letters ("chanuhi yal-adawati liya
             indakafi"). So the microphone keeps the accurate Arabic letters and
             the answer lane turns them into Latin Darija — that is the rule it
             already follows (3.3 s, verified). */
          form.append("language", "darija");
          const res = await fetch("/api/voice/transcribe", { method: "POST", body: form });
          if (!res.ok) {
            const info = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(info.error || `transcription ${res.status}`);
          }
          const info = (await res.json()) as { text?: string; script?: string };
          const text = (info.text ?? "").trim();
          if (!text) throw new Error("whisper came back empty");
          setHeard(text);
          setChain([{ id: "stt", label: `whisper · heard ${text.split(/\s+/).length} words`, ok: true }]);
          /* Whisper picks the alphabet with its <|lang|> tag. If it still wrote
             Arabic letters, say so — the answer is still Darija in Latin. */
          if (info.script === "arabic") setNote("Heard in Arabic script — the answer stays in standard Arabic.");
          await ask(text);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          /* second opinion: what the browser heard while Whisper had the file */
          const live = liveText.current.trim();
          if (live.length > 2) {
            setHeard(live);
            setChain([{ id: "stt", label: "the browser · text from the mic", ok: true }]);
            setNote(`Whisper did not run (${message}) — took the text from the browser instead.`);
            await ask(live);
            return;
          }
          setNote(`The mic could not be read: ${message}`);
          setTyping(true);
          setState("idle");
        }
      };
      rec.start();
      setState("listening");
    } catch (error) {
      /* Each failure has its own cure. The sandbox case is real: Windows
         Sandbox keeps the microphone until audio input is switched on
         (the three-dot menu, or AllowAudioInput=1 in the registry), so a
         Windows user who tests the face inside WSB gets NotReadableError. */
      const name = error instanceof DOMException || error instanceof Error ? error.name : "";
      const message = error instanceof Error ? error.message : String(error);
      setNote(
        name === "NotAllowedError" || name === "SecurityError" || /denied|not allowed/i.test(message)
          ? "The browser is blocking the microphone. Click the padlock in the address bar, allow the microphone, and try again — or type to me instead."
          : name === "NotFoundError" || name === "OverconstrainedError"
            ? "No microphone found on this device. In Windows Sandbox the microphone stays off until audio input is switched on (⋯ > Audio input, or AllowAudioInput=1)."
            : name === "NotReadableError" || name === "TrackStartError" || name === "AbortError"
              ? "Another application or a sandbox/antivirus is holding the microphone. Close it and try again — or type to me."
              : `The microphone did not start: ${message}. Type to me and I will answer.`,
      );
      setTyping(true);
      setState("idle");
    }
  }, [ask, startBrowserRecogniser, state, stopListening, stopSpeaking]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.code === "Space") {
        event.preventDefault();
        void startListening();
      } else if (event.key === "Escape") {
        stopSpeaking();
      } else if (event.key.toLowerCase() === "k") {
        setTyping((on) => !on);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [startListening, stopSpeaking]);

  const hint =
    state === "listening"
      ? "Listening… speak now."
      : state === "thinking"
        ? "Thinking and running Zin tools…"
        : state === "speaking"
          ? "Answering — Escape to stop."
          : "Press the mic and talk to me. You do not need to type anything.";

  return (
    <div className="apex" data-state={state}>
      {/* The face is a HUD, so the page name is kept out of the picture and in the document: without
          it /apex was the only page on the site that a screen reader announced as "nothing". */}
      <h1 className="apex-sr">Zin face — talk to the agent with your voice</h1>
      <div className="apex-stage">
        <ApexHud counts={map.counts} stats={stats} />
        <div className="apex-readout">
          <b>Zin · system</b>
          <div>
            tools <span>{map.counts.tools}</span>
          </div>
          <div>
            skills <span>{map.counts.skills}</span>
          </div>
          <div>
            game dev <span>{map.counts.gamedev}</span>
          </div>
          <div>
            repos ranked <span>{map.counts.radar}</span>
          </div>
          <div>
            providers <span>{map.counts.providers}</span>
          </div>
          <div>
            keyless <span>{map.counts.keyless}</span>
          </div>
        </div>
        <div className="apex-live">
          <i /> live
        </div>

        <div className="apex-field">
          <svg className="apex-arcs" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="apex-arc" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7ef0c0" stopOpacity="0.85" />
                <stop offset="55%" stopColor="#4aa3ff" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#4aa3ff" stopOpacity="0.18" />
              </linearGradient>
            </defs>
            {positions.map((p) => {
              const midX = (50 + p.x) / 2 + (p.y - 50) * 0.14;
              const midY = (50 + p.y) / 2 - (p.x - 50) * 0.14;
              return (
                <g key={p.id}>
                  <path
                    className={node === p.id ? "hot" : ""}
                    d={`M 50 50 Q ${midX.toFixed(2)} ${midY.toFixed(2)} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`}
                  />
                  <circle cx={p.x.toFixed(2)} cy={p.y.toFixed(2)} r="0.32" opacity="0.9" />
                </g>
              );
            })}
          </svg>

          {positions.map((p) => (
            <button
              key={p.id}
              type="button"
              className="apex-node"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              data-on={node === p.id ? "1" : undefined}
              onClick={() => {
                void nodeAnswer(p.id);
              }}
              aria-label={`${p.label} — ${p.line}`}
            >
              <u />
              {p.label}
              <em>{p.tools.length}</em>
              <small>
                {p.line}
                <br />
                {p.tools.join(" · ")}
                {p.page ? (
                  <>
                    <br />
                    in Zin: {p.page.label} ({p.page.href})
                  </>
                ) : null}
              </small>
            </button>
          ))}

          <button
            type="button"
            className="apex-core"
            data-on={state === "listening" ? "1" : undefined}
            onClick={() => (state === "speaking" ? stopSpeaking() : void startListening())}
            aria-label="Zin core — press to talk"
          >
            <span className="apex-halo" />
            <ApexHead state={state} getLevel={readLevel} label={`Zin face — ${state}`} />
            <span className="apex-core-label">{state === "listening" ? "listening" : state === "thinking" ? "thinking" : state === "speaking" ? "speaking" : "Zin core"}</span>
          </button>
        </div>

        <div className="apex-chain" data-empty={chain.length ? undefined : "1"} aria-live="polite">
          {chain.length ? (
            chain.map((row, index) => (
              <span key={`${row.id}-${index}`} className="apex-chain-row" data-ok={row.ok === undefined ? "run" : row.ok ? "1" : "0"}>
                <i>{row.ok === undefined ? "•" : row.ok ? "✓" : "✗"}</i>
                {row.label}
              </span>
            ))
          ) : (
            <span className="apex-chain-row" data-ok="run">
              <i>·</i>
              {state === "thinking" ? "running the tools…" : state === "listening" ? "listening — the work shows up here" : "every step I take shows up here, one by one"}
            </span>
          )}
        </div>

        <ApexSalah
          key={cityId}
          onAsk={(question) => {
            void ask(question);
          }}
        />

        {/* One face, not a menu of three: the head is the one that breathes, blinks and speaks with
            the visitor's own voice. The orb and the mask were two other pictures of the same thing —
            a choice that asked a question nobody had. */}

        <div className="apex-talk" ref={talkRef}>
          {turns.map((turn, index) => (
            <div key={index} className={`apex-bubble ${turn.who === "me" ? "me" : "zin"}${turn.pending ? " pending" : ""}`}>
              <span className="who">{turn.who === "me" ? "you" : "zin"}</span>
              {turn.text}
              {turn.signup ? (
                <>
                  {" "}
                  <Link href="/signup" className="apex-signup">
                    Create a free account ↗
                  </Link>
                </>
              ) : null}
            </div>
          ))}
        </div>

        {/* the desk: the same brain, laid out like a desk instead of a face. A person who wants the
            quiet version of this page should not have to know the URL. */}
        <Link href="/os" className="apex-to-desk">
          <span aria-hidden>▦</span>
          The desk (Zin OS)
        </Link>

        {matchDoor ? (
          <a className="apex-door" href={matchDoor.href} target="_blank" rel="noreferrer noopener">
            {matchDoor.label}
            <span aria-hidden>↗</span>
          </a>
        ) : null}

        {note ? <div className="apex-note">{note}</div> : null}

        {typing ? (
          <form
            className="apex-type"
            onSubmit={(event) => {
              event.preventDefault();
              const text = draft.trim();
              if (!text) return;
              setDraft("");
              /* back to the microphone: a typed question must not leave the face with no mic */
              setTyping(false);
              void ask(text);
            }}
          >
            <input
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Or type here (the mic comes first)…"
              aria-label="Type a question"
            />
            <button type="submit">Send</button>
          </form>
        ) : (
          <div className="apex-bar">
            <VoicePicker
              onPick={(id) =>
                setNote(id === "auto" ? "voice: every language in its own voice" : `voice changed: ${choiceLabel(id)} · saved on this device`)
              }
            />
            <div className="apex-wave" aria-hidden="true">
              {Array.from({ length: 13 }).map((_, index) => (
                <i key={index} style={{ animationDelay: `${index * 0.07}s` }} />
              ))}
            </div>
            <div className="apex-hint">
              {heard ? (
                <>
                  heard: <b>{heard}</b>
                </>
              ) : (
                learnedNote || hint
              )}
            </div>
            <div className="apex-kbd">
              <span>whisper</span>
              <span>speech</span>
            </div>
            <button
              type="button"
              className="apex-mic"
              data-on={state === "listening" ? "1" : undefined}
              onClick={() => (state === "listening" ? stopListening() : void startListening())}
              disabled={state === "thinking"}
              aria-label={state === "listening" ? "Stop the mic" : "Talk to Zin"}
              title="Space to talk · K to type · Escape to stop"
            >
              <MicIcon on={state === "listening"} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
