"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { showOutOfTokens, useSession } from "@/app-shell/session-store";
import {
  CATEGORIES,
  FILM_FORMATS,
  FILM_LANGUAGES,
  FILM_LENGTHS,
  FILMS_REPO,
  OPUSCAR98_PAGE,
  TOPIC_IDEAS,
  attachmentName,
  demoFilm,
  duration,
  filmBrief,
  filmMessage,
  fullFilm,
  guessLanguage,
  libraryStyleText,
  oscarClip,
  oscarFrame,
  oscarStyleText,
  styleFrame,
  stylePage,
  type FilmFormat,
  type FilmLanguage,
  type FilmLength,
  type LibraryStyle,
  type OscarData,
  type OscarStyle,
} from "@/films/films";
import { CHAT_PREFILL_KEY, type ChatPrefill } from "@/router-ui/prefill";
import { addStockToMontage, deliverToMontage } from "@/montage/inbox";

/* /films: pick one of 157 film styles (Lemo-Opuscar by LemoLab), watch its demo film, write a
   topic — the chat draws the film as one canvas page and records it as an MP4. */

type Tab = "library" | "oscar";
type Picked = { kind: "library"; style: LibraryStyle } | { kind: "oscar"; style: OscarStyle };
type Form = { topic: string; format: FilmFormat; seconds: FilmLength; language: FilmLanguage };

const FORM_KEY = "zin.films.form";
const DEFAULT_FORM: Form = { topic: "", format: "9:16", seconds: 30, language: "auto" };

let libraryLoad: Promise<LibraryStyle[]> | null = null;
let oscarLoad: Promise<OscarData> | null = null;

function getJson<T>(url: string): Promise<T> {
  return fetch(url).then(async (response) => {
    if (!response.ok) throw new Error(`Could not load the styles (${response.status}) — reload the page.`);
    return (await response.json()) as T;
  });
}

function loadLibrary(): Promise<LibraryStyle[]> {
  libraryLoad ??= getJson<LibraryStyle[]>("/films/library.json").catch((error: unknown) => {
    libraryLoad = null;
    throw error;
  });
  return libraryLoad;
}

function loadOscar(): Promise<OscarData> {
  oscarLoad ??= getJson<OscarData>("/films/opuscar98.json").catch((error: unknown) => {
    oscarLoad = null;
    throw error;
  });
  return oscarLoad;
}

const words = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);
const has = (text: string, list: string[]) => list.every((word) => text.includes(word));

function hashFor(picked: Picked | null, tab: Tab): string {
  if (picked?.kind === "library") return `#${picked.style.slug}`;
  if (picked?.kind === "oscar") return `#o98-${picked.style.no}`;
  return tab === "oscar" ? "#opuscar98" : "";
}

export function FilmsClient({ siteCost }: { siteCost: number }) {
  const { me } = useSession();
  const [tab, setTab] = useState<Tab>("library");
  const [library, setLibrary] = useState<LibraryStyle[] | null>(null);
  const [oscar, setOscar] = useState<OscarData | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [chapter, setChapter] = useState("all");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [form, setForm] = useState<Form>(DEFAULT_FORM);

  /* the form is kept, so one topic can be tried in several styles */
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(FORM_KEY) || "null") as Partial<Form> | null;
      if (saved)
        setForm({
          topic: typeof saved.topic === "string" ? saved.topic.slice(0, 1500) : "",
          format: FILM_FORMATS.some((item) => item.id === saved.format) ? (saved.format as FilmFormat) : DEFAULT_FORM.format,
          seconds: (FILM_LENGTHS as readonly number[]).includes(Number(saved.seconds)) ? (Number(saved.seconds) as FilmLength) : DEFAULT_FORM.seconds,
          language: FILM_LANGUAGES.some((item) => item.id === saved.language) ? (saved.language as FilmLanguage) : DEFAULT_FORM.language,
        });
    } catch {
      /* nothing saved */
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(FORM_KEY, JSON.stringify(form));
    } catch {
      /* private mode */
    }
  }, [form]);

  useEffect(() => {
    let live = true;
    loadLibrary()
      .then((list) => live && setLibrary(list))
      .catch((reason: unknown) => live && setError(reason instanceof Error ? reason.message : String(reason)));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (tab !== "oscar" || oscar) return;
    let live = true;
    loadOscar()
      .then((data) => live && setOscar(data))
      .catch((reason: unknown) => live && setError(reason instanceof Error ? reason.message : String(reason)));
    return () => {
      live = false;
    };
  }, [tab, oscar]);

  /* links: /films#watercolor, /films#o98-12, /films#opuscar98 */
  const hashDone = useRef(false);
  useEffect(() => {
    if (hashDone.current) return;
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (!hash) {
      hashDone.current = true;
      return;
    }
    if (hash === "opuscar98" || hash.startsWith("o98-")) {
      setTab("oscar");
      if (!oscar) return;
      hashDone.current = true;
      const style = oscar.styles.find((item) => `o98-${item.no}` === hash);
      if (style) setPicked({ kind: "oscar", style });
      return;
    }
    if (!library) return;
    hashDone.current = true;
    const style = library.find((item) => item.slug === hash);
    if (style) setPicked({ kind: "library", style });
  }, [library, oscar]);

  useEffect(() => {
    if (!hashDone.current) return;
    const next = hashFor(picked, tab);
    if (window.location.hash !== next) window.history.replaceState(null, "", next || window.location.pathname + window.location.search);
  }, [picked, tab]);

  const libraryList = useMemo(() => {
    if (!library) return [];
    const list = words(query);
    return library.filter(
      (style) =>
        (category === "all" || style.category === category) &&
        has(`${style.name} ${style.category} ${style.film} ${style.line} ${style.uses.join(" ")} ${style.look}`.toLowerCase(), list),
    );
  }, [library, query, category]);

  const libraryGroups = useMemo(() => {
    const order = category === "all" ? CATEGORIES : [category];
    return order.map((name) => ({ name, styles: libraryList.filter((style) => style.category === name) })).filter((group) => group.styles.length);
  }, [libraryList, category]);

  const oscarList = useMemo(() => {
    if (!oscar) return [];
    const list = words(query);
    return oscar.styles.filter(
      (style) =>
        (chapter === "all" || style.chapter === chapter) &&
        has(`${style.style} ${style.title} ${style.year} ${style.render} ${style.tone} ${style.blend.join(" ")} ${style.desc}`.toLowerCase(), list),
    );
  }, [oscar, query, chapter]);

  const pickTab = (next: Tab) => {
    setTab(next);
    setQuery("");
  };

  return (
    <main className="zn-page fl-page">
      <header className="fl-hero">
        <div className="fl-hero-text">
          <span className="fl-eyebrow">
            <span className="zn-badge zn-badge-accent">New</span> Films drawn in code
          </span>
          <h1 className="zn-h1">Film styles</h1>
          <p className="zn-sub">
            157 looks for short films — watercolor, ink, woodcut, anime, Swiss design, keynote, pixel games, 3D and more. Pick a style and watch its demo, write your topic, and Zin
            draws the film; then record it as a video for Reels, TikTok or YouTube.
          </p>
        </div>
        <ol className="fl-steps" aria-label="How it works">
          <li>
            <b>1</b>
            <span>
              Pick a style<small>Watch its demo film</small>
            </span>
          </li>
          <li>
            <b>2</b>
            <span>
              Write your topic<small>Choose shape and length</small>
            </span>
          </li>
          <li>
            <b>3</b>
            <span>
              Record the video<small>MP4, ready to post</small>
            </span>
          </li>
        </ol>
      </header>

      <div className="fl-tabs" role="tablist" aria-label="Collections">
        <button type="button" role="tab" aria-selected={tab === "library"} onClick={() => pickTab("library")}>
          Style library <span>59</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "oscar"} onClick={() => pickTab("oscar")}>
          OPUSCAR 98 <span>98</span>
        </button>
      </div>

      <div className="fl-tools">
        <input
          className="zn-input fl-search"
          type="search"
          placeholder={tab === "library" ? "Search: watercolor, anime, paper, news, 3D…" : "Search: noir, woodcut, 3D, a film title, a year…"}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search the styles"
        />
        <div className="fl-chips" role="radiogroup" aria-label={tab === "library" ? "Category" : "Era"}>
          {tab === "library" ? (
            <>
              <button type="button" role="radio" aria-checked={category === "all"} onClick={() => setCategory("all")}>
                All
              </button>
              {CATEGORIES.map((name) => (
                <button key={name} type="button" role="radio" aria-checked={category === name} onClick={() => setCategory(name)}>
                  {name}
                </button>
              ))}
            </>
          ) : (
            <>
              <button type="button" role="radio" aria-checked={chapter === "all"} onClick={() => setChapter("all")}>
                All years
              </button>
              {(oscar?.chapters ?? []).map((item) => (
                <button key={item.id} type="button" role="radio" aria-checked={chapter === item.id} onClick={() => setChapter(item.id)} title={item.name}>
                  {item.years}
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {error ? <p className="zn-error">⚠ {error}</p> : null}

      {tab === "library" ? (
        !library ? (
          <SkeletonGrid />
        ) : libraryGroups.length ? (
          libraryGroups.map((group) => (
            <section key={group.name} className="fl-group">
              <h2 className="fl-group-title">
                {group.name} <span>{group.styles.length}</span>
              </h2>
              <div className="fl-grid">
                {group.styles.map((style) => (
                  <button key={style.slug} type="button" className="fl-card" onClick={() => setPicked({ kind: "library", style })}>
                    <span className="fl-thumb">
                      <img src={styleFrame(style.slug)} alt="" loading="lazy" decoding="async" />
                      <span className="fl-play" aria-hidden>
                        ▶
                      </span>
                      {style.dur ? <span className="fl-dur">{duration(style.dur)}</span> : null}
                    </span>
                    <span className="fl-card-body">
                      <strong>{style.name}</strong>
                      <span className="fl-line">{style.look}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))
        ) : (
          <p className="zn-faint">No style matches — try another word.</p>
        )
      ) : !oscar ? (
        <SkeletonGrid wide />
      ) : (
        <>
          <p className="fl-intro">
            <b>OPUSCAR 98</b> walks through all 98 Best Picture winners (1927–2025), each one redrawn in code in a style that fits the film. Every style is a short, reusable prompt:
            use it for your own topic.{" "}
            <a href={OPUSCAR98_PAGE} target="_blank" rel="noreferrer noopener">
              Watch the full film ↗
            </a>
          </p>
          {oscarList.length ? (
            <div className="fl-grid fl-grid--wide">
              {oscarList.map((style) => (
                <button key={style.no} type="button" className="fl-card" onClick={() => setPicked({ kind: "oscar", style })}>
                  <span className="fl-thumb fl-thumb--wide">
                    <img src={oscarFrame(style.no)} alt="" loading="lazy" decoding="async" />
                    <span className="fl-play" aria-hidden>
                      ▶
                    </span>
                    <span className="fl-dur">
                      {style.render}
                      {style.tone ? ` · ${style.tone}` : ""}
                    </span>
                  </span>
                  <span className="fl-card-body">
                    <span className="fl-kicker">
                      No. {style.no} · {style.title} · {style.year}
                    </span>
                    <strong>{style.style}</strong>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="zn-faint">No style matches — try another word.</p>
          )}
        </>
      )}

      <p className="fl-credit">
        Styles, style prompts and demo films:{" "}
        <a href={FILMS_REPO} target="_blank" rel="noreferrer noopener">
          Lemo-Opuscar
        </a>{" "}
        by LemoLab — code and prompts under MIT, demo films and stills under CC BY 4.0. Their films were made with Claude Opus 5.5 over many steps; here the free models write a shorter
        film in one go, so expect a simpler result — press Make again or ask the chat for changes. Films you make are yours.
      </p>

      {picked ? (
        <StyleDialog
          picked={picked}
          oscar={oscar}
          form={form}
          setForm={setForm}
          siteCost={siteCost}
          tokens={me ? (me.role === "admin" ? Number.POSITIVE_INFINITY : me.tokens) : null}
          onClose={() => setPicked(null)}
        />
      ) : null}
    </main>
  );
}

function SkeletonGrid({ wide = false }: { wide?: boolean }) {
  return (
    <div className={`fl-grid${wide ? " fl-grid--wide" : ""}`} aria-hidden>
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="fl-card fl-card--ghost">
          <span className={`fl-thumb${wide ? " fl-thumb--wide" : ""}`} />
          <span className="fl-card-body">
            <span className="fl-ghost-line" />
            <span className="fl-ghost-line fl-ghost-line--short" />
          </span>
        </div>
      ))}
    </div>
  );
}

function StyleDialog({
  picked,
  oscar,
  form,
  setForm,
  siteCost,
  tokens,
  onClose,
}: {
  picked: Picked;
  oscar: OscarData | null;
  form: Form;
  setForm: (update: (form: Form) => Form) => void;
  siteCost: number;
  /** null while the account loads; Infinity for admins */
  tokens: number | null;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const topicRef = useRef<HTMLTextAreaElement>(null);

  const name = picked.kind === "library" ? picked.style.name : picked.style.style;

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const styleText = useCallback(async (): Promise<string> => {
    if (picked.kind === "oscar") return oscarStyleText(picked.style);
    const response = await fetch(`/films/styles/${picked.style.slug}.txt`);
    if (!response.ok) throw new Error("Could not load this style — check your connection and try again.");
    return libraryStyleText(picked.style, await response.text());
  }, [picked]);

  const make = async () => {
    const topic = form.topic.trim();
    if (topic.length < 4) {
      setProblem("Write what your film is about first.");
      topicRef.current?.focus();
      return;
    }
    if (tokens !== null && tokens < siteCost) {
      showOutOfTokens({ needed: siteCost, balance: tokens });
      return;
    }
    setBusy(true);
    setProblem("");
    try {
      const source = picked.kind === "library" ? `Lemo-Opuscar style library, No. ${picked.style.num}` : `OPUSCAR 98, No. ${picked.style.no}`;
      const language = form.language === "auto" ? (guessLanguage(topic) ?? "the language of the topic the user typed") : form.language;
      const text = filmBrief(name, form.format, form.seconds, source, language) + (await styleText());
      const prefill: ChatPrefill = {
        text: filmMessage(name, form.format, form.seconds, topic),
        mode: "film",
        send: true,
        files: [{ name: attachmentName(name), text }],
      };
      sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify(prefill));
      window.location.href = "/chat";
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };

  /* ── « Mets ce plan dans le montage » ───────────────────────────────────────────────────────────
   * Ce qu'un style de film peut donner au montage, ici, c'est son **plan** : l'image réellement
   * rendue dans ce style (`/films/frames/<slug>.webp` pour la bibliothèque, `/films/o98/NN.webp`
   * pour OPUSCAR 98). Elle entre comme une image sur V1, à sa place dans la timeline, et elle
   * s'exporte avec le reste.
   *
   * Ce n'est pas un filtre : le moteur FFmpeg du montage ne connaît pas les 157 styles, et prétendre
   * « style appliqué à votre vidéo » alors qu'aucun pixel ne change serait exactement le genre de
   * mensonge que le reste du site évite. Le bouton dit « le plan », pas « le look ».
   */
  const toMontage = async () => {
    const frame = picked.kind === "library" ? styleFrame(picked.style.slug) : oscarFrame(picked.style.no);
    const name = picked.kind === "library" ? picked.style.name : picked.style.style;
    await addStockToMontage([
      {
        name: `Plan · ${name}`,
        src: frame,
        kind: "image",
        seconds: 3,
        credit: `Style de film · ${name}`,
      },
    ]);
    onClose();
    deliverToMontage(`Plan · ${name}`);
  };

  const copy = async () => {
    try {
      /* The whole brief, exactly what “Make the film” sends: without it the style prompt alone
         leaves out the shape, the length, the language and the <meta> the recorder reads. */
      const source = picked.kind === "library" ? `Lemo-Opuscar style library, No. ${picked.style.num}` : `OPUSCAR 98, No. ${picked.style.no}`;
      const language = form.language === "auto" ? (guessLanguage(form.topic) ?? "the language of the topic the user typed") : form.language;
      await navigator.clipboard.writeText(filmBrief(name, form.format, form.seconds, source, language) + (await styleText()));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setProblem("Could not copy — your browser blocked the clipboard.");
    }
  };

  const video =
    picked.kind === "library"
      ? { src: demoFilm(picked.style.slug), poster: styleFrame(picked.style.slug), wide: false }
      : oscar
        ? { src: oscarClip(oscar, picked.style), poster: oscarFrame(picked.style.no), wide: true }
        : null;

  return (
    <div className="fl-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="fl-dialog" role="dialog" aria-modal="true" aria-labelledby="fl-dialog-title">
        <button ref={closeRef} type="button" className="fl-close" onClick={onClose} aria-label="Close">
          ✕
        </button>
        <section className="fl-watch">
          {video ? (
            <div className={`fl-video${video.wide ? " fl-video--wide" : ""}`}>
              <video key={video.src} src={video.src} poster={video.poster} controls playsInline preload="none" />
            </div>
          ) : null}
          {picked.kind === "library" ? (
            <div className="fl-info">
              <span className="fl-kicker">
                {picked.style.category} · No. {picked.style.num}
              </span>
              <h2 id="fl-dialog-title">{picked.style.name}</h2>
              <p className="fl-look">{picked.style.look}</p>
              <p className="fl-demo">
                <b>Demo film:</b> {picked.style.film}
                {picked.style.dur ? ` (${duration(picked.style.dur)})` : ""} — {picked.style.line}
              </p>
              {picked.style.uses.length ? (
                <div className="fl-uses">
                  <span>Good for</span>
                  {picked.style.uses.map((use) => (
                    <span key={use} className="zn-badge">
                      {use}
                    </span>
                  ))}
                </div>
              ) : null}
              {picked.style.real ? (
                <p className="fl-note">The demo was cut from real footage and data. Your film is drawn entirely in code, with drawn stand-ins in the same look.</p>
              ) : null}
              <div className="fl-links">
                <a href={fullFilm(picked.style.slug)} target="_blank" rel="noreferrer noopener">
                  Full film 1080p ↗
                </a>
                <a href={stylePage(picked.style.slug)} target="_blank" rel="noreferrer noopener">
                  Style prompt ↗
                </a>
                <button type="button" onClick={() => void copy()}>
                  {copied ? "Copied ✓" : "Copy brief + style"}
                </button>
                <button type="button" className="zn-btn zn-btn-primary" onClick={() => void toMontage()}>
                  Put this frame in the montage ↓
                </button>
              </div>
            </div>
          ) : (
            <div className="fl-info">
              <span className="fl-kicker">
                OPUSCAR 98 · No. {picked.style.no} · {picked.style.title} ({picked.style.year})
              </span>
              <h2 id="fl-dialog-title">{picked.style.style}</h2>
              <p className="fl-look">{picked.style.desc}</p>
              <div className="fl-uses">
                <span>Blends</span>
                {picked.style.blend.map((item) => (
                  <span key={item} className="zn-badge">
                    {item}
                  </span>
                ))}
              </div>
              <p className="fl-note fl-note--plain">The clip is this style&apos;s 5 seconds in OPUSCAR 98. Your film uses the look only — never the original film&apos;s characters or story.</p>
              <div className="fl-links">
                <a href={`${OPUSCAR98_PAGE}#styles`} target="_blank" rel="noreferrer noopener">
                  All 98 styles ↗
                </a>
                <button type="button" onClick={() => void copy()}>
                  {copied ? "Copied ✓" : "Copy brief + style"}
                </button>
                <button type="button" className="zn-btn zn-btn-primary" onClick={() => void toMontage()}>
                  🎞 Put this frame in the montage
                </button>
              </div>
            </div>
          )}
          <button
            type="button"
            className="zn-btn zn-btn-primary fl-jump"
            onClick={() => {
              topicRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
              topicRef.current?.focus({ preventScroll: true });
            }}
          >
            🎬 Make a film in this style
          </button>
        </section>

        <section className="fl-make" aria-label="Make your film">
          <h3>Make your film in this style</h3>
          <label className="zn-label" htmlFor="fl-topic">
            What is your film about?
          </label>
          <textarea
            id="fl-topic"
            ref={topicRef}
            className="zn-textarea fl-topic"
            rows={4}
            maxLength={1500}
            placeholder="A topic, a story or a message — add names, numbers, colours, a slogan. Any language."
            value={form.topic}
            onChange={(event) => {
              const topic = event.target.value;
              setForm((current) => ({ ...current, topic }));
              if (problem) setProblem("");
            }}
          />
          <div className="fl-ideas">
            <span>Try:</span>
            {TOPIC_IDEAS.slice(0, 3).map((idea) => (
              <button key={idea} type="button" onClick={() => setForm((current) => ({ ...current, topic: idea }))}>
                {idea.length > 42 ? `${idea.slice(0, 40).trimEnd()}…` : idea}
              </button>
            ))}
          </div>
          <div className="fl-field">
            <span className="fl-field-label">Shape</span>
            <div className="fl-seg" role="radiogroup" aria-label="Shape">
              {FILM_FORMATS.map((item) => (
                <button key={item.id} type="button" role="radio" aria-checked={form.format === item.id} onClick={() => setForm((current) => ({ ...current, format: item.id }))}>
                  <b>{item.label}</b>
                  <small>{item.hint}</small>
                </button>
              ))}
            </div>
          </div>
          <div className="fl-row">
          <div className="fl-field">
            <span className="fl-field-label">Length</span>
            <div className="fl-seg fl-seg--small" role="radiogroup" aria-label="Length">
              {FILM_LENGTHS.map((seconds) => (
                <button key={seconds} type="button" role="radio" aria-checked={form.seconds === seconds} onClick={() => setForm((current) => ({ ...current, seconds }))}>
                  <b>{seconds} s</b>
                </button>
              ))}
            </div>
          </div>
          <label className="fl-field">
            <span className="fl-field-label">Words on screen</span>
            <select
              className="zn-select fl-lang"
              value={form.language}
              onChange={(event) => {
                const language = event.target.value as FilmLanguage;
                setForm((current) => ({ ...current, language }));
              }}
            >
              {FILM_LANGUAGES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          </div>
          {problem ? <p className="zn-error fl-problem">{problem}</p> : null}
          <button type="button" className="zn-btn zn-btn-primary zn-btn-lg fl-go" onClick={() => void make()} disabled={busy}>
            {busy ? "Opening the chat…" : "🎬 Make my film"}
            {!busy ? <span className="fl-cost">{siteCost > 0 ? `${siteCost} tokens` : "Free"}</span> : null}
          </button>
          <p className="fl-hint">
            The chat writes your film in about a minute. When it plays, press <b>🎥 Record</b> to save it as an MP4 — and ask the chat for any change (&quot;bigger titles&quot;,
            &quot;add our phone number&quot;).
          </p>
        </section>
      </div>
    </div>
  );
}
