"use client";

/* /news — Hacker News, read the way a person reads it.
 *
 * Six feeds, a search box over the whole archive, and the comments opening under the story you
 * clicked. Every one of those is one request to this site's own /api/news, which asks HN once and in
 * parallel; the browser never touches firebaseio.com, so a slow feed cannot block the page and HN
 * gets a polite burst instead of thirty-one separate readers.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { Icons } from "@/app-shell/icons";

import type { Comment, Feed, Story } from "@/live/hackernews";

import "./news.css";

const TABS: { id: Feed; label: string; line: string }[] = [
  { id: "top", label: "Top", line: "the front page, as ranked right now" },
  { id: "best", label: "Best", line: "the highest-scoring stories of the last few days" },
  { id: "new", label: "New", line: "everything as it lands" },
  { id: "ask", label: "Ask", line: "questions the community answers" },
  { id: "show", label: "Show", line: "what people built" },
  { id: "job", label: "Jobs", line: "who is hiring" },
];

/** "3h", or a date once it is older than a month: "2005d" is a number nobody can read. */
function ago(seconds: number): string {
  if (!seconds) return "";
  const delta = Math.max(0, Math.floor(Date.now() / 1000 - seconds));
  if (delta < 60) return "now";
  if (delta < 3600) return `${Math.floor(delta / 60)}m`;
  if (delta < 86400) return `${Math.floor(delta / 3600)}h`;
  if (delta < 30 * 86400) return `${Math.floor(delta / 86400)}d`;
  return new Date(seconds * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function NewsClient({ initial, feed: startFeed }: { initial: Story[]; feed: Feed }) {
  const [feed, setFeed] = useState<Feed>(startFeed);
  const [stories, setStories] = useState<Story[]>(initial);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"feed" | "search">("feed");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [thread, setThread] = useState<{ story: Story; comments: Comment[]; text: string } | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const timer = useRef<number | null>(null);

  const load = useCallback(async (nextFeed: Feed) => {
    setBusy(true);
    setNote("");
    setMode("feed");
    setFeed(nextFeed);
    setOpen(null);
    try {
      const response = await fetch(`/api/news?feed=${nextFeed}&limit=30`);
      const body = (await response.json()) as { ok: boolean; stories?: Story[]; error?: string };
      if (body.ok && body.stories) setStories(body.stories);
      else setNote(body.error ?? "Hacker News did not answer.");
    } catch {
      setNote("The site could not reach Hacker News.");
    } finally {
      setBusy(false);
    }
  }, []);

  const searchNow = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      void load(feed);
      return;
    }
    setBusy(true);
    setNote("");
    setMode("search");
    setOpen(null);
    try {
      const response = await fetch(`/api/news?q=${encodeURIComponent(trimmed)}&limit=30`);
      const body = (await response.json()) as { ok: boolean; stories?: Story[]; error?: string };
      if (body.ok && body.stories) setStories(body.stories);
      else setNote(body.error ?? "The search did not answer.");
    } catch {
      setNote("The search did not answer.");
    } finally {
      setBusy(false);
    }
  }, [feed, load]);

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    if (!query.trim()) return;
    timer.current = window.setTimeout(() => void searchNow(query), 420);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [query, searchNow]);

  const openStory = async (story: Story) => {
    if (open === story.id) {
      setOpen(null);
      setThread(null);
      return;
    }
    setOpen(story.id);
    setThread(null);
    setLoadingThread(true);
    try {
      const response = await fetch(`/api/news?id=${story.id}`);
      const body = (await response.json()) as { ok: boolean; story: Story; comments: Comment[]; text: string };
      if (body.ok) setThread({ story: body.story, comments: body.comments ?? [], text: body.text ?? "" });
    } catch {
      setThread(null);
    } finally {
      setLoadingThread(false);
    }
  };

  const activeTab = TABS.find((tab) => tab.id === feed) ?? TABS[0];

  return (
    <div className="nw">
      <header className="nw-head">
        <p className="nw-kicker">Live · Hacker News API</p>
        <h1>Hacker News, readable</h1>
        <p className="nw-lede">
          The front page, six feeds, the whole archive searchable, and the comments opening under the story you click. Read through one
          request from this site — not thirty. No account, no key, nothing stored.
        </p>
        <div className="nw-bar">
          <div className="nw-tabs" role="tablist" aria-label="Feeds">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={mode === "feed" && feed === tab.id}
                data-on={mode === "feed" && feed === tab.id ? "1" : undefined}
                onClick={() => void load(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="nw-search">
            <Icons.search />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void searchNow(query);
              }}
              placeholder="Search the archive — “sqlite”, “darija”, “compiler”…"
              aria-label="Search Hacker News"
              spellCheck={false}
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear"
                onClick={() => {
                  setQuery("");
                  void load(feed);
                }}
              >
                <Icons.close />
              </button>
            ) : null}
          </div>
        </div>
        <p className="nw-line">
          {mode === "search" ? `${stories.length} results for “${query.trim()}”` : activeTab.line}
          {busy ? " · loading…" : ""}
        </p>
      </header>

      {note ? <p className="nw-note">{note}</p> : null}

      <ol className="nw-list" data-busy={busy ? "1" : undefined}>
        {stories.map((story, index) => (
          <li key={story.id} data-open={open === story.id ? "1" : undefined}>
            <div className="nw-row">
              <span className="nw-rank">{index + 1}</span>
              <div className="nw-body">
                <a className="nw-title" href={story.url} target="_blank" rel="noreferrer">
                  {story.title}
                </a>
                <div className="nw-meta">
                  {story.host ? <span className="nw-host">{story.host}</span> : null}
                  <span>▲ {story.score}</span>
                  <button type="button" className="nw-comments" onClick={() => void openStory(story)} aria-expanded={open === story.id}>
                    <Icons.chat /> {story.comments} comment{story.comments === 1 ? "" : "s"}
                  </button>
                  <span>by {story.by}</span>
                  <span>{ago(story.time)}</span>
                  <a href={story.discuss} target="_blank" rel="noreferrer" className="nw-hn">
                    on HN ↗
                  </a>
                </div>
              </div>
            </div>

            {open === story.id ? (
              <div className="nw-thread">
                {loadingThread ? (
                  <p className="nw-faint">Chargement des commentaires…</p>
                ) : thread ? (
                  <>
                    {thread.text ? <p className="nw-storytext">{thread.text}</p> : null}
                    {thread.comments.length ? (
                      thread.comments.map((comment) => <Branch key={comment.id} comment={comment} />)
                    ) : (
                      <p className="nw-faint">No comments yet.</p>
                    )}
                    <a className="nw-all" href={story.discuss} target="_blank" rel="noreferrer">
                      Open the full thread on Hacker News ↗
                    </a>
                  </>
                ) : (
                  <p className="nw-faint">The comments did not load.</p>
                )}
              </div>
            ) : null}
          </li>
        ))}
      </ol>

      {!stories.length && !busy ? <p className="nw-note">Nothing came back — try again in a moment.</p> : null}

      <footer className="nw-foot">
        <span>
          Source: <a href="https://github.com/HackerNews/API">github.com/HackerNews/API</a> — the official Firebase API, plus Algolia&apos;s
          index for search. Both keyless.
        </span>
      </footer>
    </div>
  );
}

function Branch({ comment }: { comment: Comment }) {
  return (
    <div className="nw-comment">
      <div className="nw-comment-head">
        <strong>{comment.by}</strong>
        <span>{ago(comment.time)}</span>
      </div>
      <p>{comment.text}</p>
      {comment.kids.length ? (
        <div className="nw-kids">
          {comment.kids.map((kid) => (
            <div key={kid.id} className="nw-comment nw-comment-child">
              <div className="nw-comment-head">
                <strong>{kid.by}</strong>
                <span>{ago(kid.time)}</span>
              </div>
              <p>{kid.text}</p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
