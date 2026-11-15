"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { askAgent, onAgentBusy, onAgentSaid } from "@/app-shell/agent-bus";
import { useSession } from "@/app-shell/session-store";

import { CHIPS } from "./commands";
import { MicIcon, PawIcon, SendIcon, StopIcon } from "./cp-icons";
import { Jmara, type FoxPose } from "./jmara";

/* The copilot bar: what makes /agent an agent page and not a marketing page.
 *
 * It is a microphone, a text box, a fox and a stop button, wired to the agent that already exists
 * on this page. Nothing here invents an answer: a spoken or typed task is handed to AgentClient
 * over `agent-bus`, AgentClient streams the real run and the real steps, and when it finishes the
 * finished answer comes back here to be read out loud in Zin's own voice.
 *
 * A few short commands are local on purpose — "stop", "repeat that", "open the Face" — because
 * sending "stop talking" to a language model and waiting nine seconds for it to stop talking is
 * exactly the kind of thing that makes a voice assistant feel fake.
 */

type Mode = "idle" | "listen" | "think" | "work" | "talk";

const LANGS = [
  { id: "arabic", tag: "ar-MA", label: "AR" },
  { id: "english", tag: "en-US", label: "EN" },
  { id: "french", tag: "fr-FR", label: "FR" },
] as const;
type LangId = (typeof LANGS)[number]["id"];

const PET_LINES = [
  "Ha ha, refais-moi ça ! Je suis au travail.",
  "Merci ! Je suis de nouveau en forme — donnez-moi une tâche.",
  "La braise est contente. Dites-moi simplement ce que vous voulez.",
  "Le meilleur moment de la journée. Bon, on travaille ?",
];

const STOP_WORDS = /\b(stop|chut|silence|enough|tais[- ]toi|arrête)\b/i;
const REPEAT_WORDS = /\b(repeat|again|encore|répète|répétez)\b/i;
const MUTE_WORDS = /\b(mute|muet|sans son)\b/i;
const FAST_WORDS = /\b(faster|plus vite|accélère)\b/i;
const SLOW_WORDS = /\b(slower|plus lent|ralentis)\b/i;
const HELP_WORDS = /\b(what can you do|que sais[- ]tu faire|aide|help me|les commandes)\b/i;
const CLEAR_WORDS = /\b(clear|efface|vide)\b/i;
const PET_WORDS = /\b(pet|braise|fox|caress|caresse)\b/i;
const ROUTES: { re: RegExp; href: string; say: string }[] = [
  { re: /\b(face|visage)\b/i, href: "/apex", say: "Voilà le visage de Zin." },
  { re: /\b(desk|os|bureau)\b/i, href: "/os", say: "Voilà votre bureau." },
  { re: /\b(studio|create|creer)\b/i, href: "/studio", say: "Voilà le studio." },
  { re: /\b(voice|voix|sawt)\b/i, href: "/voice", say: "Voilà la salle de la voix." },
  { re: /\b(download|telecharger|install|installer|telechargi)\b/i, href: "/download", say: "Voilà la page de téléchargement, Windows et Mac." },
  { re: /\b(home|accueil|dashboard)\b/i, href: "/home", say: "Voilà l’accueil." },
];

const OPEN_WORDS = /\b(open|ouvre|affiche|show|monte)\b/i;

export function CopilotConsole() {
  const router = useRouter();
  const { me, loaded } = useSession();
  const [mode, setMode] = useState<Mode>("idle");
  const [lang, setLang] = useState<LangId>("french");
  const [heard, setHeard] = useState("");
  const [said, setSaid] = useState("");
  const [typing, setTyping] = useState("");
  const [log, setLog] = useState<{ kind: "ask" | "say" | "sys"; text: string }[]>([]);
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const [petted, setPetted] = useState(false);

  const audio = useRef<HTMLAudioElement | null>(null);
  const recog = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const finalText = useRef("");
  const lastAnswer = useRef("");
  const muted = useRef(false);
  const rate = useRef(1);
  const input = useRef<HTMLInputElement>(null);
  const petTimer = useRef<number | null>(null);

  const addLog = useCallback((kind: "ask" | "say" | "sys", text: string) => {
    setLog((current) => [...current.slice(-7), { kind, text: text.length > 110 ? `${text.slice(0, 110)}…` : text }]);
  }, []);

  const stopAudio = useCallback(() => {
    const el = audio.current;
    if (el) {
      el.pause();
      el.src = "";
      audio.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setMode((current) => (current === "talk" ? "idle" : current));
  }, []);

  /* Speak one line in Zin's own voice. The server does the talking (`preset=jmara` keeps it on the
     free neural rung); if the server cannot, the browser's own voice finishes the sentence rather
     than leaving the fox silent with no explanation. */
  const speak = useCallback(
    async (text: string) => {
      const clean = text.replace(/\s+/g, " ").trim().slice(0, 900);
      if (!clean) return;
      setSaid(clean);
      if (muted.current) return;
      stopAudio();
      setMode("talk");
      try {
        const response = await fetch(`/api/voice/say?preset=jmara&download=0&text=${encodeURIComponent(clean)}`);
        if (!response.ok) throw new Error(`voice ${response.status}`);
        const url = URL.createObjectURL(await response.blob());
        const el = new Audio(url);
        el.playbackRate = rate.current;
        audio.current = el;
        el.onended = () => {
          URL.revokeObjectURL(url);
          if (audio.current === el) audio.current = null;
          setMode((current) => (current === "talk" ? "idle" : current));
        };
        await el.play();
      } catch {
        if (!("speechSynthesis" in window)) {
          setMode("idle");
          return;
        }
        const utterance = new SpeechSynthesisUtterance(clean.slice(0, 400));
        utterance.lang = LANGS.find((row) => row.id === lang)?.tag ?? "ar-MA";
        utterance.rate = rate.current;
        utterance.onend = () => setMode((current) => (current === "talk" ? "idle" : current));
        window.speechSynthesis.speak(utterance);
      }
    },
    [lang, stopAudio],
  );

  const pet = useCallback(() => {
    setPetted(true);
    if (petTimer.current) window.clearTimeout(petTimer.current);
    petTimer.current = window.setTimeout(() => setPetted(false), 2400);
    const line = PET_LINES[Math.floor(Math.random() * PET_LINES.length)]!;
    addLog("say", line);
    void speak(line);
  }, [addLog, speak]);

  /* the short commands: answered here, in this tab, in less than a second */
  const local = useCallback(
    (text: string): boolean => {
      if (STOP_WORDS.test(text)) {
        stopAudio();
        setMode("idle");
        addLog("sys", "stop — sawt t7bes");
        void speak("D’accord, j’arrête.");
        return true;
      }
      if (REPEAT_WORDS.test(text)) {
        const last = lastAnswer.current;
        void speak(last || "Je n’ai rien à répéter pour l’instant — donnez-moi une tâche et je la refais.");
        return true;
      }
      if (MUTE_WORDS.test(text)) {
        muted.current = !muted.current;
        addLog("sys", muted.current ? "sawt t7bes" : "sawt rje3");
        if (muted.current) {
          stopAudio();
          setSaid("Son coupé. J’écris seulement.");
        } else {
          void speak("Sawt rje3.");
        }
        return true;
      }
      if (FAST_WORDS.test(text)) {
        rate.current = Math.min(1.8, Number((rate.current + 0.2).toFixed(2)));
        if (audio.current) audio.current.playbackRate = rate.current;
        void speak(`Un peu plus vite : ${rate.current.toFixed(1)}×.`);
        return true;
      }
      if (SLOW_WORDS.test(text)) {
        rate.current = Math.max(0.6, Number((rate.current - 0.2).toFixed(2)));
        if (audio.current) audio.current.playbackRate = rate.current;
        void speak(`Un peu plus lent : ${rate.current.toFixed(1)}×.`);
        return true;
      }
      if (CLEAR_WORDS.test(text)) {
        setLog([]);
        setHeard("");
        addLog("sys", "n9at l-liste");
        return true;
      }
      if (PET_WORDS.test(text) && !OPEN_WORDS.test(text)) {
        pet();
        return true;
      }
      if (HELP_WORDS.test(text)) {
        void speak(
          "Je peux chercher sur le web, lire une page, dessiner une image ou un logo, construire un site, trouver l’adresse et le téléphone d’entreprises, faire une vidéo et une voix. Parlez ou écrivez, de la même façon.",
        );
        return true;
      }
      if (OPEN_WORDS.test(text)) {
        const route = ROUTES.find((row) => row.re.test(text));
        if (route) {
          addLog("sys", `→ ${route.href}`);
          void speak(route.say);
          router.push(route.href);
          return true;
        }
      }
      return false;
    },
    [addLog, pet, router, speak, stopAudio],
  );

  const run = useCallback(
    (raw: string, from: "voice" | "chip" | "type") => {
      const text = raw.trim();
      if (!text) return;
      setHeard(text);
      addLog("ask", text);
      if (local(text)) return;
      setMode("think");
      askAgent(text, from);
    },
    [addLog, local],
  );

  /* the agent comes back: read it out loud, or say why it could not */
  useEffect(
    () =>
      onAgentSaid(({ text, ok }) => {
        if (ok && text) {
          lastAnswer.current = text;
          addLog("say", text);
          void speak(text);
        } else {
          const line = "L’agent n’a pas terminé. Regardez la chronologie dans l’atelier — et redemandez-moi si vous voulez.";
          addLog("sys", line);
          void speak(line);
        }
      }),
    [addLog, speak],
  );
  useEffect(
    () =>
      onAgentBusy(({ busy }) => {
        setMode((current) => (busy ? "work" : current === "work" ? "idle" : current));
      }),
    [],
  );

  /* microphone */
  useEffect(() => {
    const holder = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    setSupported(Boolean(holder.SpeechRecognition || holder.webkitSpeechRecognition));
  }, []);

  const stopListening = useCallback(() => {
    try {
      recog.current?.stop();
    } catch {
      /* already stopped */
    }
    recog.current = null;
    setListening(false);
    setMode((current) => (current === "listen" ? "idle" : current));
  }, []);

  const startListening = useCallback(() => {
    const holder = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Recognition = holder.SpeechRecognition ?? holder.webkitSpeechRecognition;
    if (!Recognition) {
      setSupported(false);
      input.current?.focus();
      addLog("sys", "ce navigateur n’a pas de micro — écrivez dans le champ et appuyez sur Entrée");
      return;
    }
    stopAudio();
    finalText.current = "";
    setHeard("");
    const rec = new Recognition();
    rec.lang = LANGS.find((row) => row.id === lang)?.tag ?? "ar-MA";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (event) => {
      let interim = "";
      let done = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]!;
        if (result.isFinal) done += result[0]!.transcript;
        else interim += result[0]!.transcript;
      }
      if (done) finalText.current += done;
      setHeard(`${finalText.current}${interim}`);
    };
    rec.onerror = (event) => {
      const code = (event as unknown as { error?: string }).error ?? "";
      if (code !== "no-speech" && code !== "aborted") addLog("sys", `mic: ${code || "khata"}`);
      else if (code === "no-speech") addLog("sys", "ma sme3t walo — 3awd");
      setListening(false);
      setMode((current) => (current === "listen" ? "idle" : current));
    };
    rec.onend = () => {
      setListening(false);
      setMode((current) => (current === "listen" ? "idle" : current));
      const text = finalText.current.trim();
      if (text) run(text, "voice");
    };
    recog.current = rec;
    try {
      rec.start();
      setListening(true);
      setMode("listen");
    } catch {
      addLog("sys", "mic ma bdach — 3awd");
    }
  }, [addLog, lang, run, stopAudio]);

  const modeLine = useMemo(() => {
    switch (mode) {
      case "listen":
        return "j’écoute";
      case "think":
        return "je réfléchis";
      case "work":
        return "je travaille";
      case "talk":
        return "je parle";
      default:
        return "wajed";
    }
  }, [mode]);

  const pose: FoxPose = petted ? "pet" : mode === "listen" ? "listen" : mode === "talk" ? "talk" : mode === "think" || mode === "work" ? "think" : "idle";

  return (
    <div className="cp-copilot" data-testid="copilot-console">
      <div className="cp-copilot-top">
        <span>zin copilot</span>
        <span className="cp-state" data-mode={mode}>
          <i />
          co-pilot mode · {modeLine}
        </span>
      </div>

      <div className="cp-orb" data-mode={mode} data-testid="copilot-orb">
        <div className="cp-orb-glow" />
        <div className="cp-orb-dots" />
        <Jmara pose={pose} />
      </div>

      <div className="cp-heard">
        <span className="cp-heard-label">{listening ? "j’écoute · parlez" : "ce que vous avez dit / écrit"}</span>
        <div className="cp-heard-text" data-empty={heard ? "0" : "1"} data-testid="copilot-heard">
          {heard || "Appuyez sur le micro et parlez, ou écrivez ici…"}
        </div>
        {said ? <div className="cp-said" data-testid="copilot-said">{said}</div> : null}
      </div>

      <div className="cp-bar">
        <button
          type="button"
          className="cp-mic"
          data-on={listening ? "1" : "0"}
          aria-label={listening ? "Stop listening" : "Talk to Zin"}
          title={supported ? "Parlez-moi" : "Ce navigateur n’a pas de micro — écrivez dans le champ"}
          onClick={() => (listening ? stopListening() : startListening())}
          data-testid="copilot-mic"
        >
          {listening ? <StopIcon /> : <MicIcon />}
        </button>
        <form
          className="cp-typebox"
          onSubmit={(event) => {
            event.preventDefault();
            const text = typing.trim();
            if (!text) return;
            setTyping("");
            run(text, "type");
          }}
        >
          <input
            ref={input}
            value={typing}
            onChange={(event) => setTyping(event.target.value)}
            placeholder="Ou écrivez la consigne ici, et appuyez sur Entrée…"
            aria-label="Type a command for Zin"
            data-testid="copilot-input"
          />
          <button type="submit" className="cp-pet" style={{ width: 34, height: 34 }} aria-label="Send" disabled={!typing.trim()}>
            <SendIcon />
          </button>
        </form>
        <button type="button" className="cp-pet" aria-label="Pet Jmara" title="Pet Jmara — she likes it" onClick={pet} data-testid="copilot-pet">
          <PawIcon />
        </button>
        <button type="button" className="cp-stop" aria-label="Stop" title="Stop talking / stop listening" onClick={() => { stopAudio(); stopListening(); }} data-testid="copilot-stop">
          <StopIcon />
        </button>
      </div>

      <div className="cp-chips-scroll" aria-label="Try one">
        {CHIPS.map((chip) => (
          <button key={chip.label} type="button" className="cp-chip" title={chip.text} onClick={() => run(chip.text, "chip")}>
            {chip.label}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <span className="cp-kicker" style={{ fontSize: 9.5 }}>s-sawt</span>
        {LANGS.map((row) => (
          <button
            key={row.id}
            type="button"
            className="cp-chip"
            style={row.id === lang ? { background: "rgba(255,107,44,.22)", borderColor: "rgba(255,160,100,.5)", color: "var(--cream)" } : undefined}
            onClick={() => setLang(row.id)}
          >
            {row.label}
          </button>
        ))}
        {loaded && !me ? (
          <Link href="/login" className="cp-chip" style={{ marginLeft: "auto", textDecoration: "none" }}>
            Sign in for the agent →
          </Link>
        ) : null}
      </div>

      {log.length ? (
        <ul className="cp-log" data-testid="copilot-log">
          {log.map((row, index) => (
            <li key={index} data-kind={row.kind}>
              <b>{row.kind === "ask" ? "you" : row.kind === "say" ? "jmara" : "zin"}</b> {row.text}
            </li>
          ))}
        </ul>
      ) : (
        <p className="cp-hint">
          The bars here are the real thing: a command typed or spoken below runs the same agent as the workbench, and the fox reads the answer back.
        </p>
      )}
    </div>
  );
}

/** The slice of the Web Speech API this file touches — typed here rather than pulled from a package. */
type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { resultIndex: number; results: { length: number; [index: number]: { isFinal: boolean; [index: number]: { transcript: string } } } }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onend: (() => void) | null;
};
