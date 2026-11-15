"use client";

/* The voice picker: a short list of names, a sentence each, and a mark of what actually worked.
 *
 * Two lists, because they fail in opposite ways:
 *
 *   Zin's voices (Gemini) — the deep Moroccan ones the face is built around. Beautiful, but the
 *     free key allows only a few calls a minute and, when the day's allowance is gone, none until
 *     it resets. Every trial is marked (✓ 2.4s / ✕ quota) so nobody has to guess.
 *
 *   The device's voices — whatever the phone or laptop already has installed. No network, no key,
 *     no quota, no 429: a tap and it speaks. This is the list to use when the free voice is out.
 *
 * A sample is cached in memory for the life of the page, so hearing the same name twice costs
 * nothing.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import {
  SAMPLES,
  SAMPLE_LANGS,
  SAMPLE_LANG_LABEL,
  VOICE_CHOICES,
  autoVoice,
  choiceId,
  choiceLabel,
  markFor,
  markVoice,
  parseChoice,
  readMarks,
  readVoiceChoice,
  saveVoiceChoice,
  type SampleLang,
  type VoiceMark,
} from "@/voice/choice";
import { VOICES } from "@/voice/language";

type DeviceVoice = { uri: string; name: string; lang: string };

export function VoicePicker({ onPick }: { onPick?: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("auto");
  const [lang, setLang] = useState<SampleLang>("darija");
  const [marks, setMarks] = useState<Record<string, VoiceMark>>({});
  const [devices, setDevices] = useState<DeviceVoice[]>([]);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const cache = useRef<Map<string, string>>(new Map());
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setChoice(readVoiceChoice());
    setMarks(readMarks());
  }, []);

  /* the device's own voices arrive asynchronously (and change when a language pack is installed) */
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const read = () => {
      const wanted = VOICES[lang].browser.map((code) => code.slice(0, 2).toLowerCase());
      const all = window.speechSynthesis.getVoices().filter((voice) => voice.lang);
      const sameFamily = all.filter((voice) => wanted.includes(voice.lang.slice(0, 2).toLowerCase()));
      const list = (sameFamily.length ? sameFamily : all).slice(0, 6);
      setDevices(list.map((voice) => ({ uri: voice.voiceURI, name: voice.name, lang: voice.lang })));
    };
    read();
    window.speechSynthesis.addEventListener("voiceschanged", read);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", read);
  }, [lang]);

  const play = useCallback((url: string) => {
    const el = audio.current ?? new Audio();
    audio.current = el;
    el.src = url;
    el.playbackRate = 0.96;
    void el.play().catch(() => setNote("l-browser 7bes l-audio — 3awd kliki"));
  }, []);

  const hearDevice = useCallback(
    (voice: DeviceVoice) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setNote("this device has no browser voice");
        return;
      }
      const utter = new SpeechSynthesisUtterance(SAMPLES[lang]);
      const found = window.speechSynthesis.getVoices().find((item) => item.voiceURI === voice.uri);
      if (found) utter.voice = found;
      utter.lang = found?.lang ?? voice.lang;
      utter.rate = 0.96;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
      setNote("");
    },
    [lang],
  );

  const hear = useCallback(
    async (pickId: string) => {
      const parsed = parseChoice(pickId);
      /* a device voice never leaves the machine: nothing to fetch, nothing to wait for */
      if (parsed.kind === "device") {
        const voice = devices.find((item) => item.uri === parsed.uri);
        if (voice) hearDevice(voice);
        return;
      }
      /* "auto" is not a voice: hear the one your language would get, so the choice is honest */
      const voice = parsed.kind === "gemini" ? parsed.voice : autoVoice(lang);
      const key = `${voice}|${lang}`;
      const cached = cache.current.get(key);
      if (cached) {
        setNote("");
        play(cached);
        return;
      }
      setBusy(key);
      setNote("");
      const started = Date.now();
      try {
        const res = await fetch("/api/voice/speak", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: SAMPLES[lang], lang, voice }),
          signal: AbortSignal.timeout(25_000),
        });
        if (!res.ok) {
          const info = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(info.error || `voice ${res.status}`);
        }
        const url = URL.createObjectURL(await res.blob());
        cache.current.set(key, url);
        const mark: VoiceMark = { ok: true, ms: Date.now() - started, at: Date.now() };
        markVoice(voice, lang, mark);
        setMarks(readMarks());
        play(url);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        markVoice(voice, lang, { ok: false, ms: Date.now() - started, at: Date.now(), note: reason });
        setMarks(readMarks());
        /* say what to do about it, in the same breath as what went wrong */
        setNote(
          /quota/i.test(reason)
            ? `${reason} — try the device voice below (no quota, works right now).`
            : reason,
        );
      } finally {
        setBusy("");
      }
    },
    [devices, hearDevice, lang, play],
  );

  const choose = (id: string) => {
    setChoice(id);
    saveVoiceChoice(id);
    onPick?.(id);
    void hear(id);
  };

  const currentLabel = choiceLabel(choice);
  /* If Zin's own voices were refused because the day's allowance is gone, say it at the top of the
     panel instead of letting the person tap through the same refusal seven times. */
  const spentToday =
    VOICE_CHOICES.filter((voice) => voice.id !== "auto").filter((voice) => {
      const mark = markFor(marks, voice.id, lang);
      return mark && !mark.ok && /today|allowance/i.test(mark.note || "");
    }).length >= 2;

  return (
    <div className="apex-voice">
      <button
        type="button"
        className="apex-voice-btn"
        data-device={parseChoice(choice).kind === "device" ? "1" : undefined}
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        title="Choose Zin voice"
      >
        <span className="apex-voice-dot" />
        voice: {currentLabel}
      </button>

      {open ? (
        <div className="apex-voice-panel" role="dialog" aria-label="voice choice">
          <header>
            <b>SAWT</b>
            <span>click a name to hear it</span>
          </header>

          <div className="apex-voice-langs" role="group" aria-label="sample language">
            {SAMPLE_LANGS.map((code) => (
              <button
                key={code}
                type="button"
                data-on={lang === code ? "1" : undefined}
                onClick={() => {
                  setLang(code);
                  setNote("");
                }}
              >
                {SAMPLE_LANG_LABEL[code]}
              </button>
            ))}
          </div>

          {spentToday ? (
            <p className="apex-voice-banner">
              Zin voices are used up for today — take the <b>device voice</b> below: no quota, works right now.
            </p>
          ) : null}
          <p className="apex-voice-sub">Zin voices · Gemini free</p>
          <ul>
            {VOICE_CHOICES.map((voice) => {
              const id = voice.id === "auto" ? "auto" : `gemini:${voice.id}`;
              const real = voice.id === "auto" ? autoVoice(lang) : voice.id;
              const mark = markFor(marks, real, lang);
              const busyHere = busy === `${real}|${lang}`;
              return (
                <li key={voice.id}>
                  <button
                    type="button"
                    data-on={choice === id ? "1" : undefined}
                    data-fail={mark && !mark.ok ? "1" : undefined}
                    onClick={() => choose(id)}
                    disabled={busyHere}
                  >
                    <i className="apex-voice-radio" />
                    <span className="apex-voice-name">{voice.name}</span>
                    <span className="apex-voice-hint">{voice.hint}</span>
                    <span className="apex-voice-mark">
                      {busyHere ? "…" : mark ? (mark.ok ? `✓ ${(mark.ms / 1000).toFixed(1)}s` : "✕ quota") : "hear"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <p className="apex-voice-sub">
            device voice · no quota{devices.length ? ` (${devices.length})` : ""}
          </p>
          {devices.length ? (
            <ul>
              {devices.map((voice) => {
                const id = choiceId({ kind: "device", uri: voice.uri });
                return (
                  <li key={voice.uri}>
                    <button type="button" data-on={choice === id ? "1" : undefined} onClick={() => choose(id)}>
                      <i className="apex-voice-radio" />
                      <span className="apex-voice-name">{voice.name.slice(0, 14)}</span>
                      <span className="apex-voice-hint">{voice.lang} · no internet needed</span>
                      <span className="apex-voice-mark">hear</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="apex-voice-empty">
              this device has no installed browser voices — Chrome and Safari carry the most.
            </p>
          )}

          <footer>
            {note ? (
              <span className="apex-voice-note">{note}</span>
            ) : (
              <span>
                l-mokhtar: <b>{currentLabel}</b> — kayt7fad f had l-appareil
              </span>
            )}
          </footer>
        </div>
      ) : null}
    </div>
  );
}
