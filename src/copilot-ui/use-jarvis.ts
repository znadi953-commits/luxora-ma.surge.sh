"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { matchJarvisCommand, stripWakeWord, type JarvisMode } from "./jarvis";

/* Zin JARVIS — الحلقة الصوتية الكاملة فـ /copilot :
   listen (Web Speech, continuous) → wake-word « يا زين » → command → (callback) → TTS يجاوب → يرجع يسمع.
   الحقيقة كاملة : هاد الشي كتعتمد على Web Speech API ديال المتصفح (Chrome/Edge مزيانين) — ماشي
   on-device keyword spotting حقيقي، وماكيخدمش بلا سماعة/مايك. الـ mic كيبقا مفتوح غير فاش الوضع مفعّل.
   الأوامر: « وقف / stop » كسدو الوضع · « وضع الصورة/التصميم/الوكيل/العادي » كتقيد الـ mode. */

export type JarvisState = "off" | "idle" | "engaged" | "speaking";

type BrowserSpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }>; resultIndex: number }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getSpeechCtor(): (new () => BrowserSpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRec;
    webkitSpeechRecognition?: new () => BrowserSpeechRec;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const cleanForSpeech = (text: string) =>
  text
    .replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_`#>|~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function useJarvis({
  active,
  busy,
  onCommand,
  onMode,
  onExit,
}: {
  active: boolean;
  busy: boolean;
  /** تفريغ مقيّد بلا wake-word — التطبيق يقرر يبعتو ولا يرفضو */
  onCommand: (text: string) => void;
  onMode: (mode: JarvisMode) => void;
  /** « وقف » — طلب صريح بسد الوضع */
  onExit: () => void;
}) {
  const [state, setState] = useState<JarvisState>("off");
  const [supported, setSupported] = useState(true);

  const stateRef = useRef<JarvisState>("off");
  stateRef.current = state;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const activeRef = useRef(active);
  activeRef.current = active;

  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;
  const onModeRef = useRef(onMode);
  onModeRef.current = onMode;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  const recRef = useRef<BrowserSpeechRec | null>(null);
  const engagedAtRef = useRef(0);

  const stopRecognition = useCallback(() => {
    const rec = recRef.current;
    recRef.current = null;
    if (!rec) return;
    rec.onend = null;
    rec.onresult = null;
    rec.onerror = null;
    try {
      rec.abort();
    } catch {
      /* already stopped */
    }
  }, []);

  /* نطق النص — كيختار اللغة من فيها العربية/الفرنسية، وكيعلم الحلقة إن Zin كيهضر باش مايسمعش راسو */
  const speak = useCallback((text: string) => {
    try {
      const synth = window.speechSynthesis;
      if (!synth) return false;
      const clean = cleanForSpeech(text).slice(0, 900);
      if (!clean) return false;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = /[\u0600-\u06ff]/.test(clean) ? "ar-MA" : /\b(le|la|les|est|pour|avec|vous|des)\b|[éèêàçù]/i.test(clean) ? "fr-FR" : "en-US";
      utterance.rate = 1.02;
      utterance.onend = () => {
        if (activeRef.current) setState("idle");
      };
      utterance.onerror = utterance.onend;
      synth.speak(utterance);
      setState("speaking");
      return true;
    } catch {
      return false;
    }
  }, []);

  const handleUtterance = useCallback((rawText: string) => {
    const raw = rawText.trim();
    if (!raw) return;
    const { woke, command } = stripWakeWord(raw);
    const spoken = command || (woke ? "" : raw);
    const jarvisCmd = matchJarvisCommand(spoken || raw);

    /* « وقف » — حتى أثناء النطق: كنسدو الوضع كامل */
    if (jarvisCmd.type === "exit") {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* noop */
      }
      onExitRef.current();
      return;
    }

    /* أثناء النطق: كنقبلو غير wake-word (barge-in) — باقي ماشي ملتفتين */
    if (stateRef.current === "speaking") {
      if (woke) {
        try {
          window.speechSynthesis?.cancel();
        } catch {
          /* noop */
        }
        if (spoken) {
          if (busyRef.current) return;
          onCommandRef.current(spoken);
          setState("idle");
        } else {
          engagedAtRef.current = Date.now();
          setState("engaged");
        }
      }
      return;
    }

    /* تبديل الوضع بصوت : « وضع الصورة » · « وضع التصميم » · « وضع الوكيل » · « وضع عادي » */
    if (jarvisCmd.type === "mode") {
      onModeRef.current(jarvisCmd.mode);
      return;
    }

    /* واش هاد التفريغ موجه لـ Zin؟ (wake-word دابا ولا engaged من شوية) */
    const engagedRecently = stateRef.current === "engaged" && Date.now() - engagedAtRef.current < 12_000;
    if (!woke && !engagedRecently) return; // كلام عادي فالبيت — ماشي لينا

    if (woke && !spoken) {
      /* « يا زين » وحدها — تأكيد قصير ونفتح نافذة الأمر */
      engagedAtRef.current = Date.now();
      setState("engaged");
      try {
        const synth = window.speechSynthesis;
        if (synth) {
          synth.cancel();
          const ack = new SpeechSynthesisUtterance("سمعت");
          ack.lang = "ar-MA";
          ack.onend = () => {
            if (activeRef.current && stateRef.current === "speaking") setState("engaged");
          };
          ack.onerror = ack.onend;
          synth.speak(ack);
          setState("speaking");
        }
      } catch {
        setState("engaged");
      }
      return;
    }

    if (busyRef.current) {
      /* Zin مازال كيجاوب — نعتذرو بصوت ونكملو الاستماع */
      try {
        const synth = window.speechSynthesis;
        if (synth) {
          synth.cancel();
          const ack = new SpeechSynthesisUtterance("لحظة — مازال كنكتب الجواب");
          ack.lang = "ar-MA";
          synth.speak(ack);
        }
      } catch {
        /* noop */
      }
      return;
    }

    const finalText = spoken || raw;
    setState("idle");
    onCommandRef.current(finalText);
  }, []);

  const startRecognition = useCallback(() => {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setSupported(false);
      setState("off");
      return;
    }
    stopRecognition();
    const rec = new Ctor();
    rec.lang = "fr-FR"; // كيمشي مزيان مع الدارجة اللاتينية والفرنسية — العربية كيتقرات تقريبياً (مذكور فالـ UI)
    rec.continuous = true;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result?.isFinal) continue;
        const text = result[0]?.transcript?.trim();
        if (text) handleUtterance(text);
      }
    };
    rec.onerror = () => {
      /* onend غادي يعاود يشعل — مانطراوش crash على permission/no-speech */
    };
    rec.onend = () => {
      /* الجلسات كتسد راسا ~دقيقة — كنعاودو نشعلو طالما الوضع مفعّل و Zin ماشي كيهضر */
      if (activeRef.current && stateRef.current !== "speaking") {
        try {
          rec.start();
        } catch {
          window.setTimeout(() => {
            if (activeRef.current && stateRef.current !== "speaking") startRecognition();
          }, 700);
        }
      }
    };
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      window.setTimeout(() => activeRef.current && startRecognition(), 700);
    }
  }, [handleUtterance, stopRecognition]);

  /* تشغيل/إطفاء الحلقة كاملة */
  useEffect(() => {
    if (active) {
      setSupported(true);
      setState("idle");
      startRecognition();
      return () => {
        stopRecognition();
        try {
          window.speechSynthesis?.cancel();
        } catch {
          /* noop */
        }
      };
    }
    stopRecognition();
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* noop */
    }
    setState("off");
    return undefined;
  }, [active, startRecognition, stopRecognition]);

  return { state, supported, speak };
}
