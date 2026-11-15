"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Icons } from "@/app-shell/icons";
import { CRON_NOTES, KIND_LABEL, SETUP_STEPS, cronRecipes, maxChars, type Channel, type ChannelKind, type Post } from "@/publish/schedule";

/* /queue — the posting queue, and the honest answer to "can it post by itself on a free plan?".
 *
 * The page does the only thing a page can do: it writes the queue and shows the two files that wake
 * it up. The sending happens on the server, in /api/publish/due, which is the same code whether a
 * cron calls it or the button here does. */

type View = {
  channels: Channel[];
  posts: Post[];
  token: string;
  deliveries: { status: string; httpStatus: number; error: string; ms: number; at: string; body: string }[];
  origin: string;
};

const KINDS: ChannelKind[] = ["telegram", "discord", "slack", "webhook"];

function when(iso: string): string {
  const date = new Date(iso);
  const now = Date.now();
  const diff = date.getTime() - now;
  const stamp = date.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  if (diff < 0) return `${stamp} · past`;
  const minutes = Math.round(diff / 60000);
  if (minutes < 60) return `${stamp} · in ${minutes} min`;
  if (minutes < 1440) return `${stamp} · in ${Math.round(minutes / 60)} h`;
  return `${stamp} · in ${Math.round(minutes / 1440)} d`;
}

export function QueueClient() {
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [kind, setKind] = useState<ChannelKind>("telegram");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [chatId, setChatId] = useState("");
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [whenText, setWhenText] = useState("now");
  const [channelId, setChannelId] = useState("");
  const [copied, setCopied] = useState("");

  const call = useCallback(async (payload: Record<string, unknown>) => {
    const response = await fetch("/api/publish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json().catch(() => null)) as (View & { error?: string }) | null;
    if (!response.ok || !data) throw new Error(data?.error ?? "That did not work.");
    return data;
  }, []);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/publish", { cache: "no-store" });
      const data = (await response.json()) as View & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "The queue could not be read.");
      setView(data);
      setChannelId((current) => current || (data.channels.find((channel) => channel.kind !== "sink")?.id ?? ""));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (name: string, payload: Record<string, unknown>, done?: string) => {
    setBusy(name);
    setError("");
    setNotice("");
    try {
      const data = await call(payload);
      setView({ channels: data.channels, posts: data.posts, token: data.token, deliveries: data.deliveries, origin: data.origin });
      if (done) setNotice(done);
      return data;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      return null;
    } finally {
      setBusy("");
    }
  };

  const recipes = useMemo(() => (view ? cronRecipes(view.origin, view.token) : null), [view]);
  const copy = async (key: string, text: string) => {
    await navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopied(key);
    window.setTimeout(() => setCopied(""), 1500);
  };

  const real = (view?.channels ?? []).filter((channel) => channel.kind !== "sink");
  const queued = (view?.posts ?? []).filter((post) => post.status === "queued");
  const due = queued.filter((post) => new Date(post.dueAt).getTime() <= Date.now());

  return (
    <main className="pq-page">
      <header className="pq-head">
        <div>
          <h1>Scheduled posts</h1>
          <p>
            A queue with a date on every row, and the free ways to wake it up. The sending is done by this site&apos;s own server, so it works whether a
            cron calls it or you press the button — one code path, no autopilot that is not really there.
          </p>
        </div>
        <div className="pq-counts">
          <div>
            <b>{queued.length}</b>
            <span>waiting</span>
          </div>
          <div data-due={due.length ? "1" : undefined}>
            <b>{due.length}</b>
            <span>due now</span>
          </div>
          <div>
            <b>{real.length}</b>
            <span>channels</span>
          </div>
        </div>
      </header>

      {error ? <p className="pq-error">⚠ {error}</p> : null}
      {notice ? <p className="pq-notice">{notice}</p> : null}

      <div className="pq-grid">
        {/* ── 1. a channel ─────────────────────────────────────────────── */}
        <section className="pq-card">
          <h2>
            <Icons.send /> 1 · Where it goes
          </h2>
          <p className="pq-faint">
            A webhook is a password: anyone who has it can post there. This site seals it in the database and only shows you the host back.
          </p>
          <div className="pq-kinds">
            {KINDS.map((item) => (
              <button key={item} type="button" data-on={kind === item} onClick={() => setKind(item)}>
                {KIND_LABEL[item]}
              </button>
            ))}
          </div>
          <ol className="pq-steps">
            {SETUP_STEPS[kind].map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <label className="pq-field">
            <span>Webhook {kind === "telegram" ? "base (https://api.telegram.org/bot<token>)" : "URL"}</span>
            <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder={kind === "telegram" ? "https://api.telegram.org/bot123456:AA…" : "https://…"} />
          </label>
          {kind === "telegram" ? (
            <label className="pq-field">
              <span>Chat id</span>
              <input value={chatId} onChange={(event) => setChatId(event.target.value)} placeholder="@my_channel or -1001234567890" />
            </label>
          ) : null}
          <label className="pq-field">
            <span>Name it (optional)</span>
            <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="My channel" />
          </label>
          <button
            type="button"
            className="pq-btn"
            disabled={busy === "channel" || url.trim().length < 12}
            onClick={async () => {
              const done = await run("channel", { action: "channel", kind, label, url, chatId }, "Channel saved — sealed, and only its host is shown back.");
              if (done) {
                setUrl("");
                setLabel("");
                setChatId("");
              }
            }}
          >
            {busy === "channel" ? "Saving…" : "Save the channel"}
          </button>

          {real.length ? (
            <ul className="pq-channels">
              {real.map((channel) => (
                <li key={channel.id}>
                  <span className="pq-chip">{KIND_LABEL[channel.kind]}</span>
                  <b>{channel.label}</b>
                  <span className="pq-faint">{channel.host}</span>
                  <button type="button" onClick={() => void run("del", { action: "channel-delete", id: channel.id }, "Channel removed.")} aria-label={`Remove ${channel.label}`}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        {/* ── 2. the post ──────────────────────────────────────────────── */}
        <section className="pq-card">
          <h2>
            <Icons.text /> 2 · What goes out, and when
          </h2>
          <label className="pq-field">
            <span>Channel</span>
            <select value={channelId} onChange={(event) => setChannelId(event.target.value)}>
              <option value="">{real.length ? "Pick one…" : "Save a channel first"}</option>
              {real.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.label} · {KIND_LABEL[channel.kind]}
                </option>
              ))}
            </select>
          </label>
          <label className="pq-field">
            <span>
              The post · {body.length}/{maxChars((real.find((channel) => channel.id === channelId)?.kind ?? "webhook") as ChannelKind)}
            </span>
            <textarea value={body} rows={6} onChange={(event) => setBody(event.target.value)} placeholder="Chaque jour à 9 h : un post sur le nouveau produit…" />
          </label>
          <label className="pq-field">
            <span>Image URL (optional)</span>
            <input value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://…/photo.jpg" />
          </label>
          <div className="pq-when">
            <label className="pq-field">
              <span>When</span>
              <input value={whenText} onChange={(event) => setWhenText(event.target.value)} placeholder="now · +30m · +2h · 2026-11-02 09:30" />
            </label>
            {["now", "+30m", "+2h", "+1d"].map((preset) => (
              <button key={preset} type="button" className="pq-preset" data-on={whenText === preset} onClick={() => setWhenText(preset)}>
                {preset}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="pq-btn"
            disabled={busy === "post" || !channelId || body.trim().length < 2}
            onClick={async () => {
              const done = await run("post", { action: "post", channelId, body, when: whenText, imageUrl }, "Queued. It goes out at the hour you set — or the moment a cron asks.");
              if (done) {
                setBody("");
                setImageUrl("");
                setWhenText("now");
              }
            }}
          >
            {busy === "post" ? "Queuing…" : "Add to the queue"}
          </button>
          <button
            type="button"
            className="pq-btn pq-btn-ghost"
            disabled={busy === "test"}
            onClick={async () => {
              const done = (await run("test", { action: "test" }, "")) as (View & { result?: { status: string; httpStatus: number; ms: number } }) | null;
              if (done?.result) {
                setNotice(
                  done.result.status === "sent"
                    ? `Test pipe: delivered end to end — the sink answered ${done.result.httpStatus} in ${done.result.ms} ms. The same code posts to your channel.`
                    : "Test pipe failed — read the delivery log below; the error is the far end's own words.",
                );
              }
            }}
          >
            {busy === "test" ? "Running the pipe…" : "Test the pipe (sends to Zin's own sink)"}
          </button>
        </section>

        {/* ── 3. the wake-up ───────────────────────────────────────────── */}
        <section className="pq-card pq-wide">
          <h2>
            <Icons.bolt /> 3 · What wakes it up — three ways, all free
          </h2>
          <div className="pq-cron">
            {CRON_NOTES.map((note) => (
              <div key={note.where}>
                <b>{note.where}</b>
                <p>{note.how}</p>
                <span data-tone="ok">{note.cost}</span>
                <span data-tone="warn">{note.catch}</span>
              </div>
            ))}
          </div>

          <div className="pq-file">
            <div>
              <b>GitHub Actions — every 15 minutes</b>
              <p className="pq-faint">Put this file in your repository at .github/workflows/zin-post-queue.yml. It carries your token, so keep the repository private.</p>
            </div>
            <button type="button" className="pq-btn pq-btn-ghost" onClick={() => void copy("actions", recipes?.actions ?? "")}>
              {copied === "actions" ? "Copied ✓" : "Copy the workflow"}
            </button>
            <pre>{recipes?.actions}</pre>
          </div>

          <div className="pq-file">
            <div>
              <b>Vercel cron — three slots a day</b>
              <p className="pq-faint">Add this to vercel.json. The free plan allows a cron only once a day, and may fire it any time inside the hour.</p>
            </div>
            <button type="button" className="pq-btn pq-btn-ghost" onClick={() => void copy("vercel", recipes?.vercel ?? "")}>
              {copied === "vercel" ? "Copied ✓" : "Copy vercel.json"}
            </button>
            <pre>{recipes?.vercel}</pre>
          </div>

          <div className="pq-file">
            <div>
              <b>Your token</b>
              <p className="pq-faint">Anyone with it can send what is in your queue. Rotate it here and the old one stops working immediately.</p>
            </div>
            <div className="pq-token">
              <code>{view?.token ?? "…"}</code>
              <button type="button" className="pq-btn pq-btn-ghost" onClick={() => void copy("token", view?.token ?? "")}>
                {copied === "token" ? "Copied ✓" : "Copy"}
              </button>
              <button type="button" className="pq-btn pq-btn-ghost" onClick={() => void run("rotate", { action: "rotate" }, "New token. Anything using the old one now gets a 401.")}>
                Rotate
              </button>
            </div>
          </div>
        </section>

        {/* ── 4. the queue ─────────────────────────────────────────────── */}
        <section className="pq-card pq-wide">
          <h2>
            <Icons.clock /> The queue
          </h2>
          {queued.length ? (
            <ul className="pq-list">
              {queued.map((post) => (
                <li key={post.id} data-due={new Date(post.dueAt).getTime() <= Date.now() ? "1" : undefined}>
                  <span className="pq-chip">{KIND_LABEL[post.kind]}</span>
                  <b>{post.channelLabel}</b>
                  <span className="pq-body">{post.body.slice(0, 90)}</span>
                  <span className="pq-when-cell">{when(post.dueAt)}</span>
                  <button type="button" onClick={() => void run("cancel", { action: "cancel", id: post.id }, "Removed from the queue.")}>
                    Cancel
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pq-faint">Nothing waiting. Add a post above and it will sit here with its date.</p>
          )}

          {(view?.posts ?? []).some((post) => post.status !== "queued") ? (
            <details className="pq-done">
              <summary>What already happened</summary>
              <ul>
                {(view?.posts ?? [])
                  .filter((post) => post.status !== "queued")
                  .map((post) => (
                    <li key={post.id}>
                      <b data-tone={post.status}>{post.status}</b> {post.channelLabel} · {post.body.slice(0, 70)}
                      {post.lastError ? <span className="pq-err"> — {post.lastError}</span> : null}
                    </li>
                  ))}
              </ul>
            </details>
          ) : null}

          {view?.deliveries.length ? (
            <details className="pq-done">
              <summary>Delivery log — what the far end answered</summary>
              <ul>
                {view.deliveries.map((row, index) => (
                  <li key={`${row.at}-${index}`}>
                    <b data-tone={row.status === "sent" ? "sent" : "failed"}>{row.status}</b> {row.httpStatus || "—"} · {row.ms} ms ·{" "}
                    {new Date(row.at).toLocaleString("en-GB")} {row.error ? <span className="pq-err">— {row.error}</span> : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      </div>
    </main>
  );
}
