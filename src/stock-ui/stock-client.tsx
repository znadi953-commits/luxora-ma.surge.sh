"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { deliverToMontage, sendStockToMontage } from "@/montage/inbox";

/* /stock — real footage from three free archives, ready to cut.

   Internet Archive, Wikimedia Commons and NASA all answer without a key, so the
   search costs nothing and nothing is scraped. Pick a few clips, send them to
   the montage and they arrive on the timeline as shots you can trim, caption
   and export as one MP4 (FFmpeg runs in the browser). */

type Clip = {
  id: string;
  source: "archive" | "wikimedia" | "nasa";
  sourceLabel: string;
  kind: "video" | "image";
  title: string;
  pageUrl: string;
  src: string;
  thumb: string;
  seconds: number;
  width: number;
  height: number;
  license: string;
  credit: string;
};

type Answer = { clips: Clip[]; took: number; errors: string[] };

const EXAMPLES = [
  "rain on a window",
  "casablanca medina",
  "mars rover landing",
  "1960s new york traffic",
  "ocean waves at sunset",
  "space station orbit",
];

const SOURCES: { id: "archive" | "wikimedia" | "nasa"; label: string; hint: string }[] = [
  { id: "archive", label: "Internet Archive", hint: "Prelinger films, public domain" },
  { id: "wikimedia", label: "Wikimedia Commons", hint: "CC video and photos" },
  { id: "nasa", label: "NASA", hint: "Missions, launches, planets" },
];

function clock(seconds: number): string {
  if (!seconds) return "—";
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function StockClient() {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"video" | "image" | "all">("video");
  const [sources, setSources] = useState<("archive" | "wikimedia" | "nasa")[]>(["archive", "wikimedia", "nasa"]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState<string>("");
  const [picked, setPicked] = useState<Clip[]>([]);
  const [sent, setSent] = useState(false);
  const [staging, setStaging] = useState("");
  const [copied, setCopied] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const input = useRef<HTMLInputElement | null>(null);

  /* the shot list on /remix links here with the search already typed */
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("q");
    if (!asked) return;
    setQuery(asked);
    void search(asked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = useCallback(
    async (what: string) => {
      const q = what.trim();
      if (!q) {
        input.current?.focus();
        return;
      }
      setBusy(true);
      setError("");
      setPlaying("");
      setSent(false);
      try {
        const params = new URLSearchParams({ q, kind, limit: "18" });
        if (sources.length && sources.length < 3) params.set("source", sources.join(","));
        const response = await fetch(`/api/stock?${params.toString()}`);
        const data = (await response.json()) as Answer & { error?: string };
        if (!response.ok && !data.clips) throw new Error(data.error ?? "The archives did not answer");
        setAnswer({ clips: data.clips ?? [], took: data.took ?? 0, errors: data.errors ?? [] });
        setLastQuery(q);
        setPicked([]);
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : "The archives did not answer");
        setAnswer(null);
      } finally {
        setBusy(false);
      }
    },
    [kind, sources],
  );

  useEffect(() => {
    setPlaying("");
  }, [answer]);

  const togglePick = (clip: Clip) => {
    setSent(false);
    setPicked((current) => (current.some((entry) => entry.id === clip.id) ? current.filter((entry) => entry.id !== clip.id) : [...current, clip]));
  };

  const toMontage = async () => {
    if (!picked.length || staging) return;
    setSent(false);
    setStaging(`Bringing ${picked.length} clip${picked.length === 1 ? "" : "s"} over…`);
    const items = [];
    for (const clip of picked) {
      const entry = {
        name: clip.title.slice(0, 60) || clip.sourceLabel,
        src: clip.src,
        kind: clip.kind,
        seconds: clip.kind === "image" ? 4 : Math.min(12, Math.max(3, clip.seconds || 5)),
        credit: `${clip.sourceLabel} · ${clip.license}`,
        blob: undefined as Blob | undefined,
      };
      /* Pull the bytes now, while the user is watching, so the render later has
         a local file and cannot be stopped by a slow or rate-limited archive. */
      try {
        const response = await fetch(clip.src);
        if (response.ok) {
          const size = Number(response.headers.get("content-length") ?? 0);
          if (size < 60 * 1024 * 1024) entry.blob = await response.blob();
        }
      } catch {
        /* keep the link: the montage can still stream it */
      }
      items.push(entry);
    }
    setStaging("");
    await sendStockToMontage(items);
    setSent(true);
    setStaging("Opening the montage…");
    deliverToMontage(`${items.length} plan(s)`);
  };

  const copy = async (clip: Clip) => {
    try {
      await navigator.clipboard.writeText(clip.src);
      setCopied(clip.id);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      setCopied("");
    }
  };

  const toggleSource = (id: "archive" | "wikimedia" | "nasa") =>
    setSources((current) => (current.includes(id) ? (current.length === 1 ? current : current.filter((entry) => entry !== id)) : [...current, id]));

  const count = answer?.clips.length ?? 0;
  const summary = useMemo(() => {
    if (!answer) return "";
    if (!count) return "Nothing on that. Try fewer words, or the loose search below.";
    return `${count} clip${count === 1 ? "" : "s"} in ${(answer.took / 1000).toFixed(1)}s`;
  }, [answer, count]);

  return (
    <main className="zk-page">
      <header className="zk-head">
        <p className="zk-kicker">Footage</p>
        <h1>Real clips, from free archives</h1>
        <p>
          Internet Archive, Wikimedia Commons and NASA — no key, no card, nothing uploaded. Pick clips and send them to the{" "}
          <Link href="/montage">montage</Link>: trim them, put words on them, export one MP4. This is what the films are cut from.
        </p>
      </header>

      <form
        className="zk-form"
        onSubmit={(event) => {
          event.preventDefault();
          void search(query);
        }}
      >
        <input
          ref={input}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="What should the shot show? e.g. rain on a window"
          aria-label="What the footage should show"
          autoComplete="off"
        />
        <button type="submit" className="zk-go" disabled={busy}>
          {busy ? "Searching…" : "Find footage"}
        </button>
      </form>

      <div className="zk-row">
        <div className="zk-chips" role="group" aria-label="Kind">
          {(["video", "image", "all"] as const).map((one) => (
            <button key={one} type="button" aria-pressed={kind === one} onClick={() => setKind(one)}>
              {one === "all" ? "Video + photos" : one === "video" ? "Video" : "Photos"}
            </button>
          ))}
        </div>
        <div className="zk-chips" role="group" aria-label="Archives">
          {SOURCES.map((source) => (
            <button key={source.id} type="button" title={source.hint} aria-pressed={sources.includes(source.id)} onClick={() => toggleSource(source.id)}>
              {source.label}
            </button>
          ))}
        </div>
      </div>

      {!answer && !busy ? (
        <div className="zk-examples">
          <span>Try</span>
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setQuery(example);
                void search(example);
              }}
            >
              {example}
            </button>
          ))}
        </div>
      ) : null}

      {error ? <p className="zk-error">{error}</p> : null}
      {answer && !error ? <p className="zk-summary">{summary}</p> : null}
      {answer?.errors.length ? <p className="zk-warn">{answer.errors.join(" · ")}</p> : null}

      {busy ? (
        <div className="zk-grid">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="zk-skel" aria-hidden="true" />
          ))}
        </div>
      ) : null}

      {!busy && answer && count === 0 ? (
        <div className="zk-empty">
          <p>
            The archives had nothing for <b>{lastQuery}</b>.
          </p>
          <button type="button" onClick={() => void search(lastQuery.split(/\s+/).slice(0, 1).join(" "))}>
            Search just “{lastQuery.split(/\s+/)[0]}”
          </button>
        </div>
      ) : null}

      <div className="zk-grid">
        {(answer?.clips ?? []).map((clip) => {
          const on = picked.some((entry) => entry.id === clip.id);
          const show = playing === clip.id;
          return (
            <article key={clip.id} className={`zk-card${on ? " is-picked" : ""}`}>
              <button
                type="button"
                className="zk-frame"
                aria-label={show ? "Stop the preview" : `Preview ${clip.title}`}
                onClick={() => setPlaying(show ? "" : clip.id)}
              >
                {show && clip.kind === "video" ? (
                  // eslint-disable-next-line jsx-a11y/media-has-caption
                  <video src={clip.src} poster={clip.thumb} controls autoPlay playsInline preload="metadata" />
                ) : clip.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={clip.thumb} alt="" loading="lazy" />
                ) : (
                  <span className="zk-nothumb">{clip.kind === "video" ? "Video" : "Photo"}</span>
                )}
                <span className="zk-badges">
                  <i>{clip.kind === "video" ? clock(clip.seconds) : "photo"}</i>
                  <i>{clip.sourceLabel}</i>
                </span>
                {!show ? <span className="zk-play" aria-hidden="true">▶</span> : null}
              </button>
              <div className="zk-body">
                <b title={clip.title}>{clip.title}</b>
                <small>
                  {clip.width && clip.height ? `${clip.width}×${clip.height} · ` : ""}
                  {clip.license}
                </small>
                <small className="zk-credit">{clip.credit}</small>
                <div className="zk-actions">
                  <button type="button" className={on ? "zk-pick is-on" : "zk-pick"} aria-pressed={on} onClick={() => togglePick(clip)}>
                    {on ? "On the timeline ✓" : "Add to timeline"}
                  </button>
                  <button type="button" className="zk-mini" onClick={() => void copy(clip)} title="Copy the direct link">
                    {copied === clip.id ? "Copied" : "Link"}
                  </button>
                  <a className="zk-mini" href={clip.pageUrl} target="_blank" rel="noreferrer noopener" title="Open the archive page">
                    Source
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {picked.length ? (
        <div className="zk-tray" role="region" aria-label="Timeline">
          <span>
            <b>{picked.length}</b> picked
          </span>
          <div className="zk-tray-list">
            {picked.map((clip) => (
              <button key={clip.id} type="button" title={`Remove ${clip.title}`} onClick={() => togglePick(clip)}>
                {clip.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={clip.thumb} alt="" />
                ) : null}
                <i>×</i>
              </button>
            ))}
          </div>
          <div className="zk-tray-end">
            {staging ? <span className="zk-sent">{staging}</span> : sent ? <span className="zk-sent">Sent — opening the montage…</span> : null}
            <Link href="/montage" className="zk-mini">
              Open montage
            </Link>
            <button type="button" className="zk-go" disabled={Boolean(staging)} onClick={() => void toMontage()}>
              {staging ? "Preparing…" : `Cut these ${picked.length}`}
            </button>
          </div>
        </div>
      ) : null}

      <p className="zk-foot">
        Every clip keeps its archive page and licence — hover “Source” to check before you publish. Nothing here leaves the free tier: the
        archives are open, the search runs on our server, and the rendering happens on your device.
      </p>
    </main>
  );
}
