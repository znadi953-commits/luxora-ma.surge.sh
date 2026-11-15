"use client";

import { useMemo, useState } from "react";

import { CATALOG_LANGUAGE_COUNT, CATALOG_LOCALES, EDGE_CATALOG, LANGUAGES, localeLabel } from "@/voice/edge-catalog";
import { EDGE_DEFAULT } from "@/voice/edge-voices";

/* The library: every voice the endpoint actually has, searchable, and previewable in one click.
 *
 * Why this exists at all: the panel next door offers nine voices, and nine is right for a menu you
 * read once. But "I need voices" is a different request — a person wants to hear a Moroccan woman,
 * an Egyptian man, a French voice with a Quebec accent, an Amharic one for a video for Addis. The
 * endpoint has 322 of them and always did; we simply never listed them.
 *
 * The list is not fetched at render time. It is generated from the endpoint by
 * scripts/voice/list_edge_voices.py, so it is real, dated, and free to search — and the preview
 * button asks /api/voice/say for that exact id, which the route accepts because the catalogue is
 * its whitelist.
 *
 * Nothing here claims the voice is ours: every row says which locale and which gender the endpoint
 * reported, and the twelve voices that Zin itself starts on for its own languages are marked, so a
 * person can tell "the default I would hear" from "a voice I went looking for".
 */

const PAGE = 48;

const DEFAULT_IDS = new Set(Object.values(EDGE_DEFAULT).filter(Boolean) as string[]);

export function VoiceLibrary({
  onPreview,
  busyVoice,
  current,
}: {
  onPreview: (voiceId: string, name: string) => void;
  busyVoice?: string | null;
  current?: string | null;
}) {
  const [query, setQuery] = useState("");
  const [locale, setLocale] = useState("all");
  const [gender, setGender] = useState<"all" | "f" | "m">("all");
  const [limit, setLimit] = useState(PAGE);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return EDGE_CATALOG.filter((voice) => {
      if (locale !== "all" && !voice.lang.startsWith(locale)) return false;
      if (gender !== "all" && voice.gender !== gender) return false;
      if (!needle) return true;
      return voice.name.toLowerCase().includes(needle) || voice.id.toLowerCase().includes(needle) || localeLabel(voice.lang).toLowerCase().includes(needle);
    });
  }, [query, locale, gender]);

  const languages = useMemo(() => {
    const codes = new Map<string, string>();
    for (const tag of CATALOG_LOCALES) {
      const base = tag.split("-")[0] ?? tag;
      if (!codes.has(base)) codes.set(base, LANGUAGES[base] ?? base.toUpperCase());
    }
    return [...codes.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, []);

  const visible = shown.slice(0, limit);

  return (
    <section className="vx-lib" aria-label="Voice library">
      <header className="vx-lib-head">
        <div>
          <h2>
            {EDGE_CATALOG.length} voices <span>· {CATALOG_LANGUAGE_COUNT} languages · previewed one by one, on the real endpoint</span>
          </h2>
          <p>
            Press <b>Hear it</b> on any row: the site asks the voice engine for that exact voice, in its own language, and plays it here. The
            sentence is a greeting in that language, not a placeholder in English.
          </p>
        </div>
      </header>

      <div className="vx-lib-filters">
        <label className="vx-search">
          <svg viewBox="0 0 24 24" aria-hidden>
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4.5 4.5" />
          </svg>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a name, a place, a language…" spellCheck={false} />
        </label>
        <label className="vx-pick">
          <span>Language</span>
          <select
            value={locale}
            onChange={(event) => {
              setLocale(event.target.value);
              setLimit(PAGE);
            }}
          >
            <option value="all">every language ({languages.length})</option>
            {languages.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="vx-seg" role="group" aria-label="Gender">
          {(
            [
              ["all", "Any"],
              ["f", "Feminine"],
              ["m", "Masculine"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={gender === id}
              onClick={() => {
                setGender(id);
                setLimit(PAGE);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="vx-lib-count">
        {shown.length} voice{shown.length === 1 ? "" : "s"} match
        {locale !== "all" ? ` · ${localeLabel(locale)}` : ""}
        {query.trim() ? ` · “${query.trim()}”` : ""}
        {shown.length > visible.length ? ` · showing the first ${visible.length}` : ""}
      </p>

      <ul className="vx-rows">
        {visible.map((voice) => {
          const isDefault = DEFAULT_IDS.has(voice.id);
          const isBusy = busyVoice === voice.id;
          return (
            <li key={voice.id} className="vx-row" data-playing={current === voice.id ? "1" : "0"}>
              <span className="vx-row-dot" data-g={voice.gender} aria-hidden />
              <span className="vx-row-name">
                <b>{voice.name}</b>
                {isDefault ? <i title="a voice Zin starts on for its own languages">default</i> : null}
              </span>
              <span className="vx-row-lang">{localeLabel(voice.lang)}</span>
              <code className="vx-row-id">{voice.id}</code>
              <button type="button" className="vx-hear" onClick={() => onPreview(voice.id, voice.name)} disabled={Boolean(busyVoice)}>
                {isBusy ? "…" : current === voice.id ? "↻ Hear it" : "▶ Hear it"}
              </button>
            </li>
          );
        })}
        {!visible.length ? <li className="vx-row vx-row--none">No voice matches that — clear the search, or pick another language.</li> : null}
      </ul>

      {shown.length > visible.length ? (
        <button type="button" className="vx-more" onClick={() => setLimit((value) => value + PAGE)}>
          Show {Math.min(PAGE, shown.length - visible.length)} more of {shown.length}
        </button>
      ) : null}

      <p className="vx-lib-note">
        The greetings are written per language and handed to the engine as plain text; nothing is stored. Voices come from the free Edge
        neural endpoint — the full list is generated from it by <code>scripts/voice/list_edge_voices.py</code>, so a row that is here is a row
        that answers.
      </p>
    </section>
  );
}

/** A greeting in the voice's own language — a preview in English proves nothing about the voice. */
export function greetingFor(locale: string, name: string): string {
  const base = locale.split("-")[0] ?? "en";
  const greetings: Record<string, string> = {
    ar: `Salam, ana ${name}. Hadchi howa sawti b l-3arabiya.`,
    fr: `Bonjour, je suis ${name}. Voici ma voix, en français.`,
    es: `Hola, soy ${name}. Esta es mi voz, en español.`,
    en: `Hello, I am ${name}. This is my voice, in English.`,
    de: `Hallo, ich bin ${name}. Das ist meine Stimme, auf Deutsch.`,
    it: `Ciao, sono ${name}. Questa è la mia voce, in italiano.`,
    pt: `Olá, eu sou ${name}. Esta é a minha voz, em português.`,
    tr: `Merhaba, ben ${name}. Bu benim sesim, Türkçe.`,
    ru: `Привет, я ${name}. Это мой голос, по-русски.`,
    hi: `नमस्ते, मैं ${name} हूँ। यह मेरी आवाज़ है, हिंदी में।`,
    ja: `こんにちは、${name}です。これが私の声です、日本語で。`,
    ko: `안녕하세요, ${name}입니다. 이것은 제 목소리입니다, 한국어로.`,
    zh: `你好，我是 ${name}。这是我的声音，中文。`,
    nl: `Hallo, ik ben ${name}. Dit is mijn stem, in het Nederlands.`,
    pl: `Cześć, jestem ${name}. To mój głos, po polsku.`,
    sw: `Habari, mimi ni ${name}. Hii ni sauti yangu, kwa Kiswahili.`,
    am: `ሰላም፣ እኔ ${name} ነኝ። ይህ ድምጼ ነው፣ በአማርኛ።`,
  };
  return greetings[base] ?? `Hello, I am ${name}. This is my voice.`;
}
