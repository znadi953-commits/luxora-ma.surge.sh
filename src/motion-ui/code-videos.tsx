"use client";

import { useEffect, useMemo, useState } from "react";

import { CATEGORIES, CODE_VIDEO_SOURCE, TECH_TAGS, categoryLabel, hasBlanks, matches, titleOf, videoRequest, type CodeVideo } from "@/motion/code-videos";
import { CHAT_PREFILL_KEY, type ChatPrefill } from "@/router-ui/prefill";

/* The "Code videos" tab of /motion: ~700 prompts that made viral motion graphics,
   explainers, 3D scenes and games written as code (awesome-opus5-5-videos, MIT). Pick one,
   press ✨ Make it: the chat builds it as a video page with the free models, and its
   🎥 Record button saves it as an MP4. */

const PAGE = 36;
let loading: Promise<CodeVideo[]> | null = null;

function loadVideos(): Promise<CodeVideo[]> {
  loading ??= fetch("/code-videos.json")
    .then(async (response) => {
      if (!response.ok) throw new Error(response.status === 401 ? "Sign in again to see the prompts." : `Could not load the prompts (${response.status})`);
      return (await response.json()) as CodeVideo[];
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

/** The prompt without the bare <section> tag lines many are written with, for the short view. */
function preview(prompt: string): string {
  return prompt
    .replace(/^\s*<\/?[a-z_-]+>\s*$/gim, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function Poster({ video }: { video: CodeVideo }) {
  const [broken, setBroken] = useState(!video.i);
  return (
    <a className="cv-poster" href={video.r || video.u} target="_blank" rel="noreferrer noopener" title={video.r ? "Watch it (live remake)" : "Watch the original"}>
      {broken ? (
        <span className="cv-poster-blank" aria-hidden>
          🎞️
        </span>
      ) : (
        <img src={video.i} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      )}
      <span className="cv-cat">{categoryLabel(video.c)}</span>
      <span className="cv-play" aria-hidden>
        ▶
      </span>
    </a>
  );
}

export function CodeVideos() {
  const [videos, setVideos] = useState<CodeVideo[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [tech, setTech] = useState<string | null>(null);
  const [fullOnly, setFullOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [opened, setOpened] = useState<string | null>(null);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    let live = true;
    loadVideos()
      .then((list) => live && setVideos(list))
      .catch((reason: unknown) => live && setError(reason instanceof Error ? reason.message : String(reason)));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => setLimit(PAGE), [query, category, tech, fullOnly]);

  const list = useMemo(() => {
    if (!videos) return [];
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return videos.filter((video) => (category === "all" || video.c === category) && (!tech || video.g.includes(tech)) && (!fullOnly || !video.x) && matches(video, words));
  }, [videos, query, category, tech, fullOnly]);

  const make = (video: CodeVideo) => {
    const blanks = hasBlanks(video.p);
    const prefill: ChatPrefill = { text: videoRequest(video), mode: "site", send: !blanks };
    try {
      sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify(prefill));
    } catch {
      /* private mode: the chat opens empty */
    }
    window.location.href = "/chat";
  };

  const copy = (video: CodeVideo) =>
    void navigator.clipboard?.writeText(video.p).then(() => {
      setCopied(video.s);
      setTimeout(() => setCopied(""), 1400);
    });

  return (
    <div className="rt-page cv-page">
      <div className="rt-hero">
        <div>
          <h1>Code videos</h1>
          <p>
            {videos ? videos.length : "700"} prompts behind viral motion graphics, explainers, 3D scenes and games that an AI wrote as code (canvas, SVG, Three.js) — from{" "}
            <a href={CODE_VIDEO_SOURCE} target="_blank" rel="noreferrer noopener">
              awesome-opus5-5-videos
            </a>
            , each credited to its creator. Press <b>✨ Make it</b>: the chat builds it with the free models, then <b>🎥 Record</b> saves it as an MP4 for Reels.
          </p>
          <a className="cv-films-link" href="/films">
            🎬 New — <b>Film styles</b>: 157 looks (watercolor, anime, woodcut, 3D…) with demo films. Pick one and write your topic →
          </a>
        </div>
      </div>

      <div className="cv-tools">
        <input className="rt-input cv-search" type="search" placeholder="Search: logo, 3D, explainer, product launch, music…" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search the prompts" />
        <div className="mo-chips" role="radiogroup" aria-label="Kind">
          {CATEGORIES.map((entry) => (
            <button key={entry.id} type="button" role="radio" aria-checked={category === entry.id} className="ig-skill" onClick={() => setCategory(entry.id)}>
              {entry.label}
            </button>
          ))}
        </div>
        <div className="mo-chips cv-tech" role="group" aria-label="Made with">
          {TECH_TAGS.map((tag) => (
            <button key={tag} type="button" aria-pressed={tech === tag} className="cv-tag" onClick={() => setTech(tech === tag ? null : tag)}>
              {tag}
            </button>
          ))}
          <label className="cv-full">
            <input type="checkbox" checked={fullOnly} onChange={(event) => setFullOnly(event.target.checked)} /> Full prompts only
          </label>
        </div>
      </div>

      {error ? (
        <p className="rt-error">⚠ {error}</p>
      ) : !videos ? (
        <p className="rt-faint">Loading the prompts…</p>
      ) : (
        <>
          <p className="rt-faint cv-count">
            {list.length} prompt{list.length === 1 ? "" : "s"}
            {list.length > limit ? ` — showing ${limit}` : ""}
          </p>
          <div className="cv-grid">
            {list.slice(0, limit).map((video) => {
              const open = opened === video.s;
              return (
                <article key={video.s} className="cv-card">
                  <Poster video={video} />
                  <div className="cv-body">
                    <h3 className="cv-title" dir="auto">
                      {titleOf(video)}
                    </h3>
                    <div className="cv-meta">
                      {video.a ? (
                        <a href={video.au || video.u} target="_blank" rel="noreferrer noopener">
                          @{video.a}
                        </a>
                      ) : null}
                      {video.g.slice(0, 3).map((tag) => (
                        <span key={tag} className="cv-chip">
                          {tag}
                        </span>
                      ))}
                      {video.x ? (
                        <span className="cv-chip cv-chip--warn" title="The creator shared only part of the prompt">
                          partial
                        </span>
                      ) : null}
                    </div>
                    <p className="cv-prompt" data-open={open} dir="auto">
                      {open ? video.p : preview(video.p)}
                    </p>
                    {video.p.length > 180 ? (
                      <button type="button" className="cv-more" onClick={() => setOpened(open ? null : video.s)}>
                        {open ? "Less" : "Read the prompt"}
                      </button>
                    ) : null}
                    <div className="cv-actions">
                      <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => make(video)} title={hasBlanks(video.p) ? "Opens the chat with the prompt — fill in the [blanks], then send" : "Builds it in the chat"}>
                        ✨ Make it
                      </button>
                      <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => copy(video)}>
                        {copied === video.s ? "Copied" : "Copy prompt"}
                      </button>
                      {video.u ? (
                        <a className="rt-btn rt-btn--ghost rt-btn--sm" href={video.u} target="_blank" rel="noreferrer noopener">
                          Original ↗
                        </a>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {list.length > limit ? (
            <div className="cv-more-row">
              <button type="button" className="rt-btn" onClick={() => setLimit((n) => n + PAGE)}>
                Show more ({list.length - limit} left)
              </button>
            </div>
          ) : null}
          {!list.length ? <p className="rt-faint">Nothing matches — try another word.</p> : null}
          <p className="rt-faint cv-credit">
            Prompts and posters: their creators, collected by yihui-dev in{" "}
            <a href={CODE_VIDEO_SOURCE} target="_blank" rel="noreferrer noopener">
              awesome-opus5-5-videos
            </a>{" "}
            (MIT). The free models here are smaller than Claude Opus 5.5, so expect simpler results — press ✨ Make it again or ask the chat for changes.
          </p>
        </>
      )}
    </div>
  );
}
