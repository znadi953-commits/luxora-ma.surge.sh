"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

/* /remix — take a video that worked apart, then build your own from the pieces.

   The left column is the source: the transcript's structure with its real
   timings. The right column is what you do with it: a hook, a title, a shot
   list. The shot list is the point — every line of it links into /stock with the
   search already typed, so the plan ends in footage you can cut, not in a note. */

type Beat = { at: number; label: string; what: string; why: string };
type Shot = { query: string; seconds: number; caption: string };

type Plan = {
  video: { id: string; title: string; channel: string; views: number | null; likes: number | null; rating: number | null; thumbnail: string; url: string; language: string; words: number };
  read: string;
  beats: Beat[];
  hooks: string[];
  titles: string[];
  shots: Shot[];
  caption: string;
  hashtags: string[];
  cta: string;
  keep: string[];
  drop: string[];
  warning?: string;
};

function clock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function RemixClient() {
  const [url, setUrl] = useState("");
  const [subject, setSubject] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [only, setOnly] = useState<"all" | "hooks" | "shots">("all");

  const run = useCallback(async () => {
    if (!url.trim() || busy) return;
    setBusy(true);
    setError("");
    setPlan(null);
    try {
      const response = await fetch("/api/remix", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim(), subject: subject.trim() }),
      });
      const data = (await response.json()) as Plan & { error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? `The plan failed (${response.status})`);
      setPlan(data);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That video could not be read");
    } finally {
      setBusy(false);
    }
  }, [busy, subject, url]);

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  };

  const shotScript = plan
    ? plan.shots.map((shot, index) => `${index + 1}. [${shot.seconds}s] ${shot.query}${shot.caption ? ` — “${shot.caption}”` : ""}`).join("\n")
    : "";

  return (
    <main className="zr-page">
      <header className="zr-head">
        <p className="zr-kicker">Remix</p>
        <h1>Copy the structure, not the video</h1>
        <p>
          Paste a YouTube link. Its transcript is read for the skeleton — the first three seconds, the order of the beats, the promise, the loop — and
          you get new hooks, titles and a shot list for your own subject. Then the shots open in <Link href="/stock">Footage</Link> and get cut in{" "}
          <Link href="/montage">the montage</Link>. No reupload, no borrowed footage.
        </p>
      </header>

      <form
        className="zr-form"
        onSubmit={(event) => {
          event.preventDefault();
          void run();
        }}
      >
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://www.youtube.com/watch?v=…"
          aria-label="The video to take apart"
          autoComplete="off"
          spellCheck={false}
        />
        <input
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          placeholder="Your subject (optional) — e.g. why small shops close in Casablanca"
          aria-label="Your subject"
        />
        <button type="submit" className="zr-go" disabled={busy}>
          {busy ? "Reading the transcript…" : "Take it apart"}
        </button>
      </form>

      {error ? <p className="zr-error">{error}</p> : null}
      {busy ? <p className="zr-loading">Transcript, then the structure, then the shot list — up to a minute.</p> : null}

      {plan ? (
        <>
          <section className="zr-source">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={plan.video.thumbnail} alt="" />
            <div>
              <b>{plan.video.title}</b>
              <small>
                {plan.video.channel} · {plan.video.views?.toLocaleString("en-US") ?? "?"} views · {plan.video.likes?.toLocaleString("en-US") ?? "?"} likes
                {plan.video.rating ? ` · ${plan.video.rating}/5` : ""} · {plan.video.words.toLocaleString("en-US")} words read
              </small>
              <a href={plan.video.url} target="_blank" rel="noreferrer noopener">
                Open the source video
              </a>
            </div>
          </section>

          {plan.warning ? <p className="zr-warn">{plan.warning}</p> : null}

          <div className="zr-switch" role="group" aria-label="What to show">
            {(["all", "hooks", "shots"] as const).map((mode) => (
              <button key={mode} type="button" aria-pressed={only === mode} onClick={() => setOnly(mode)}>
                {mode === "all" ? "Everything" : mode === "hooks" ? "Hooks & titles" : "Shot list"}
              </button>
            ))}
          </div>

          {plan.read ? (
            <section className="zr-card">
              <h2>Why it works</h2>
              <p className="zr-read">{plan.read}</p>
            </section>
          ) : null}

          {only !== "shots" ? (
            <>
              <section className="zr-card">
                <h2>The skeleton, beat by beat</h2>
                <ol className="zr-beats">
                  {plan.beats.map((beat, index) => (
                    <li key={index}>
                      <span className="zr-at">{clock(beat.at)}</span>
                      <div>
                        <b>{beat.label}</b>
                        <p>{beat.what}</p>
                        {beat.why ? <small>{beat.why}</small> : null}
                      </div>
                    </li>
                  ))}
                  {!plan.beats.length ? <li className="zr-faint">No beats came back — the transcript may be too thin.</li> : null}
                </ol>
              </section>

              <div className="zr-two">
                <section className="zr-card">
                  <h2>Ten first lines for your version</h2>
                  <ol className="zr-hooks">
                    {plan.hooks.map((hook, index) => (
                      <li key={index}>
                        <span>{hook}</span>
                        <button type="button" className="zr-mini" onClick={() => void copy(hook, `hook-${index}`)}>
                          {copied === `hook-${index}` ? "Copied" : "Copy"}
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
                <section className="zr-card">
                  <h2>Titles</h2>
                  <ul className="zr-titles">
                    {plan.titles.map((title, index) => (
                      <li key={index}>
                        <span>{title}</span>
                        <button type="button" className="zr-mini" onClick={() => void copy(title, `title-${index}`)}>
                          {copied === `title-${index}` ? "Copied" : "Copy"}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </>
          ) : null}

          {only !== "hooks" ? (
            <section className="zr-card">
              <div className="zr-card-head">
                <h2>The shot list</h2>
                <div className="zr-card-tools">
                  <button type="button" className="zr-mini" onClick={() => void copy(shotScript, "script")}>
                    {copied === "script" ? "Copied" : "Copy all"}
                  </button>
                  <Link className="zr-mini" href={`/stock?q=${encodeURIComponent(plan.shots[0]?.query ?? "")}`}>
                    Open the first shot in Footage
                  </Link>
                </div>
              </div>
              <ol className="zr-shots">
                {plan.shots.map((shot, index) => (
                  <li key={index}>
                    <span className="zr-sec">{shot.seconds}s</span>
                    <div>
                      <Link href={`/stock?q=${encodeURIComponent(shot.query)}`}>{shot.query}</Link>
                      {shot.caption ? <small>On screen: “{shot.caption}”</small> : null}
                    </div>
                    <Link className="zr-mini" href={`/stock?q=${encodeURIComponent(shot.query)}`}>
                      Find this shot
                    </Link>
                  </li>
                ))}
                {!plan.shots.length ? <li className="zr-faint">No shot list came back — try again.</li> : null}
              </ol>
              <p className="zr-faint">
                Each line opens the free archives with that search already typed: pick a clip, add it to the timeline, and the montage cuts them in
                order.
              </p>
            </section>
          ) : null}

          {plan.caption || plan.hashtags.length ? (
            <section className="zr-card">
              <h2>The post</h2>
              {plan.caption ? <p className="zr-read">{plan.caption}</p> : null}
              {plan.cta ? <p className="zr-cta">Last line: {plan.cta}</p> : null}
              {plan.hashtags.length ? (
                <div className="zr-tags">
                  {plan.hashtags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              ) : null}
              <button type="button" className="zr-mini" onClick={() => void copy(`${plan.caption}\n\n${plan.hashtags.map((tag) => `#${tag}`).join(" ")}`, "post")}>
                {copied === "post" ? "Copied" : "Copy the post"}
              </button>
            </section>
          ) : null}

          {plan.keep.length || plan.drop.length ? (
            <div className="zr-two">
              <section className="zr-card">
                <h2>Worth copying</h2>
                <ul className="zr-list">
                  {plan.keep.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
              </section>
              <section className="zr-card">
                <h2>Do not copy</h2>
                <ul className="zr-list">
                  {plan.drop.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
              </section>
            </div>
          ) : null}
        </>
      ) : null}

      <p className="zr-foot">
        The transcript comes from the key already connected in Admin → Integrations (free tier). The plan is analysis of a public video: the
        footage you end up using is free-archive footage, and the words are yours.
      </p>
    </main>
  );
}
