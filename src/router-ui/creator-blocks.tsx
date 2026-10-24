"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { withStorageShim } from "@/router/storage-shim";

/* What the chat makes, rendered in place of the model's fenced blocks:
   ```html   → SiteBlock: live sandboxed preview, code, download, publish
   ```image  → MediaBlock: generated with the studio's free image models
   ```video  → MediaBlock: generated with the free video model
   (the model is told to answer this way in src/router/creator.ts). */

export type MediaKind = "image" | "video";
export type MediaResult = { url?: string; error?: string; model?: string; ms?: number; hd?: boolean };

const RATIOS: Record<MediaKind, string[]> = {
  image: ["1:1", "16:9", "9:16", "4:3", "3:4"],
  video: ["16:9", "9:16", "1:1"],
};

/** Nearest supported aspect ratio for whatever the model wrote ("2:3" → "3:4"). */
function nearestRatio(kind: MediaKind, w: number, h: number): string {
  const options = RATIOS[kind];
  if (!(w > 0 && h > 0)) return options[0];
  const target = Math.log(w / h);
  let best = options[0];
  let distance = Infinity;
  for (const option of options) {
    const [a, b] = option.split(":").map(Number);
    const d = Math.abs(Math.log(a / b) - target);
    if (d < distance) {
      distance = d;
      best = option;
    }
  }
  return best;
}

export function parseMediaBlock(code: string, kind: MediaKind): { ratio: string; prompt: string } {
  let size: [number, number] | null = null;
  const rest: string[] = [];
  for (const line of code.split("\n")) {
    const match = /^\s*(?:ratio|aspect(?:[\s_-]?ratio)?|ar|format)\s*[:=]\s*(\d{1,2})\s*[:x/]\s*(\d{1,2})\b.*$/i.exec(line);
    if (match && !size) {
      size = [Number(match[1]), Number(match[2])];
      continue;
    }
    rest.push(line);
  }
  let prompt = rest
    .join(" ")
    .replace(/^\s*prompt\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const inline = /--ar\s+(\d{1,2}):(\d{1,2})/i.exec(prompt);
  if (inline) {
    size ??= [Number(inline[1]), Number(inline[2])];
    prompt = prompt.replace(inline[0], "").trim();
  }
  return { ratio: size ? nearestRatio(kind, size[0], size[1]) : RATIOS[kind][0], prompt };
}

/* ── generation jobs ──────────────────────────────────────────────────────
   Module-level so a job survives re-renders and switching chats, and runs
   one at a time per backend: the keyless image service allows one picture
   every ~45 s, and the GPU models share one daily quota. */

type Job = { hd: boolean; startedAt: number | null; promise: Promise<MediaResult> };
const jobs = new Map<string, Job>();
const lines: Record<"fast" | "gpu", Promise<unknown>> = { fast: Promise.resolve(), gpu: Promise.resolve() };

async function requestMedia(kind: MediaKind, prompt: string, ratio: string, hd: boolean): Promise<MediaResult> {
  try {
    const response = await fetch("/api/router/media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, prompt, ratio, hd }),
    });
    if (response.status === 401) return { error: "Your session ended — open the studio and sign in again.", hd };
    const data = (await response.json().catch(() => null)) as (MediaResult & { error?: string }) | null;
    if (response.ok && data?.url) return { url: data.url, model: data.model, ms: data.ms, hd };
    if (response.status === 504) return { error: "This took too long — try again.", hd };
    return { error: data?.error ?? `Generation failed (${response.status})`, hd };
  } catch {
    return { error: "Lost the connection — try again.", hd };
  }
}

function startJob(key: string, kind: MediaKind, prompt: string, ratio: string, hd: boolean, onResult: (result: MediaResult) => void) {
  const job: Job = { hd, startedAt: null, promise: Promise.resolve({}) };
  const line = kind === "video" || hd ? "gpu" : "fast";
  const run = () => {
    job.startedAt = Date.now();
    return requestMedia(kind, prompt, ratio, hd);
  };
  job.promise = lines[line].then(run, run);
  lines[line] = job.promise.catch(() => undefined);
  jobs.set(key, job);
  void job.promise.then((result) => {
    jobs.delete(key);
    onResult(result);
  });
}

function download(url: string, name: string) {
  const link = document.createElement("a");
  if (url.startsWith("/")) {
    link.href = url;
    link.download = name;
  } else {
    // Vercel Blob answers ?download=1 as an attachment
    link.href = `${url}${url.includes("?") ? "&" : "?"}download=1`;
    link.rel = "noopener";
  }
  document.body.append(link);
  link.click();
  link.remove();
}

function Spinner() {
  return <span className="rt-spin" aria-hidden />;
}

export function MediaBlock({
  kind,
  code,
  closed,
  jobKey,
  result,
  onResult,
}: {
  kind: MediaKind;
  code: string;
  closed: boolean;
  jobKey: string;
  result?: MediaResult;
  onResult: (result: MediaResult) => void;
}) {
  const { ratio, prompt } = useMemo(() => parseMediaBlock(code, kind), [code, kind]);
  const [, setTick] = useState(0);
  const [copied, setCopied] = useState(false);
  const job = jobs.get(jobKey);

  const start = useCallback(
    (hd: boolean) => {
      if (jobs.has(jobKey) || !prompt) return;
      startJob(jobKey, kind, prompt, ratio, hd, onResult);
      setTick((n) => n + 1);
    },
    [jobKey, kind, prompt, ratio, onResult],
  );

  /* Starts by itself once the block is complete. */
  useEffect(() => {
    if (closed && !result && prompt && !jobs.has(jobKey)) start(false);
  }, [closed, result, prompt, jobKey, start]);

  /* Elapsed-time ticker while a job runs. */
  useEffect(() => {
    if (!job) return;
    let alive = true;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    void job.promise.finally(() => {
      if (alive) setTick((n) => n + 1);
    });
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [job]);

  const label = kind === "video" ? "🎬 Video" : "🖼️ Image";
  const busy = Boolean(job);
  const elapsed = job?.startedAt ? Math.max(0, Math.round((Date.now() - job.startedAt) / 1000)) : 0;
  const hint =
    kind === "video"
      ? job?.hd
        ? "With sound usually takes 1 – 3 min (LTX-2 on the free GPU)."
        : "A short clip usually takes 30 s – 2 min."
      : job?.hd
        ? "HD usually takes 15 – 60 s."
        : "Usually 10 – 50 s (the free service makes one picture at a time).";
  const extension = result?.url?.split("?")[0].split(".").pop() ?? (kind === "video" ? "mp4" : "jpg");

  let stage;
  if (!closed) {
    stage = (
      <div className="rt-media-wait">
        <Spinner /> Writing the prompt…
      </div>
    );
  } else if (busy) {
    stage = (
      <div className="rt-media-wait">
        <Spinner />
        <b>{job?.startedAt ? `Generating${job.hd ? (kind === "video" ? " with sound" : " HD") : ""}… ${elapsed}s` : "Waiting for the previous one…"}</b>
        <small>{hint}</small>
      </div>
    );
  } else if (result?.url) {
    stage =
      kind === "video" ? (
        <video src={result.url} controls autoPlay muted loop playsInline />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={result.url} alt={prompt} loading="lazy" />
      );
  } else if (result?.error) {
    stage = <div className="rt-media-wait rt-media-err">⚠ {result.error}</div>;
  } else {
    stage = (
      <div className="rt-media-wait">
        <Spinner /> Starting…
      </div>
    );
  }

  return (
    <div className="rt-media" data-kind={kind} data-shape={ratio === "1:1" ? "square" : ratio === "9:16" || ratio === "3:4" ? "portrait" : "landscape"}>
      <div className="rt-media-head">
        <span>
          {label} · {ratio}
          {result?.hd && result.url && !busy ? (kind === "video" ? " · 🔊" : " · HD") : ""}
        </span>
        {result?.url && !busy && result.model ? (
          <span className="rt-faint">
            {result.model}
            {result.ms ? ` · ${Math.round(result.ms / 1000)}s` : ""}
          </span>
        ) : null}
      </div>
      <div className="rt-media-stage" style={{ aspectRatio: ratio.replace(":", " / ") }} data-ready={Boolean(result?.url && !busy)}>
        {stage}
      </div>
      {closed ? (
        <div className="rt-media-actions">
          {result?.url && !busy ? (
            <>
              <a className="rt-btn rt-btn--sm" href={result.url} target="_blank" rel="noreferrer noopener">
                Open ↗
              </a>
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => download(result.url!, `${kind}-${Date.now()}.${extension}`)}>
                ⬇ Download
              </button>
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(Boolean(result.hd))}>
                🔁 Again
              </button>
              {kind === "image" && !result.hd ? (
                <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(true)} title="FLUX on Hugging Face — sharper, uses the daily GPU quota">
                  ✨ HD
                </button>
              ) : null}
              {kind === "video" && !result.hd ? (
                <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(true)} title="LTX-2 on Hugging Face — the clip comes with its own sound; uses about 1–2 min of the daily GPU time">
                  🔊 With sound
                </button>
              ) : null}
            </>
          ) : null}
          {result?.error && !busy ? (
            <>
              <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => start(Boolean(result.hd))}>
                Retry
              </button>
              {kind === "image" ? (
                <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(!result.hd)}>
                  {result.hd ? "Try the normal model" : "✨ Try HD instead"}
                </button>
              ) : (
                <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(!result.hd)}>
                  {result.hd ? "Try without sound (Wan)" : "🔊 Try with sound (LTX-2)"}
                </button>
              )}
            </>
          ) : null}
          <button
            type="button"
            className="rt-btn rt-btn--ghost rt-btn--sm"
            onClick={() => {
              void navigator.clipboard?.writeText(prompt).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              });
            }}
          >
            {copied ? "Copied" : "Copy prompt"}
          </button>
        </div>
      ) : null}
      <details className="rt-media-prompt">
        <summary>Prompt</summary>
        <p>{prompt || "…"}</p>
      </details>
    </div>
  );
}

/* ── sites and apps ── */

const SANDBOX = "allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads";

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .slice(0, 40) || "site"
  );
}

function SiteFrame({ doc, title, device }: { doc: string; title: string; device: "desktop" | "phone" }) {
  return (
    <div className="rt-site-stage" data-device={device}>
      <iframe title={title} srcDoc={doc} sandbox={SANDBOX} referrerPolicy="no-referrer" allow="fullscreen; clipboard-write" />
    </div>
  );
}

export function SiteBlock({
  code,
  closed,
  pending,
  published,
  onPublished,
}: {
  code: string;
  closed: boolean;
  pending: boolean;
  published?: string;
  onPublished: (url: string) => void;
}) {
  const [view, setView] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [full, setFull] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [copied, setCopied] = useState("");
  const [reload, setReload] = useState(0);
  const done = closed || !pending;
  const doc = useMemo(() => (done ? withStorageShim(code) : ""), [done, code]);
  const title = useMemo(() => /<title[^>]*>([^<]*)<\/title>/i.exec(code)?.[1]?.trim() || "Site", [code]);
  const lineCount = code.split("\n").length;

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  const flash = (what: string) => {
    setCopied(what);
    setTimeout(() => setCopied(""), 1400);
  };

  const publish = async () => {
    setPublishing(true);
    setPublishError("");
    try {
      const response = await fetch("/api/router/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html: code }),
      });
      const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!response.ok || !data?.url) throw new Error(response.status === 401 ? "Sign in again first." : data?.error ?? `Publishing failed (${response.status})`);
      onPublished(new URL(data.url, window.location.origin).href);
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : String(error));
    } finally {
      setPublishing(false);
    }
  };

  if (!done) {
    return (
      <div className="rt-site rt-site--building">
        <div className="rt-site-bar">
          <Spinner />
          <b>Building the page…</b>
          <span className="rt-faint">{lineCount} lines</span>
        </div>
        <pre className="rt-site-tail">{code.split("\n").slice(-7).join("\n")}</pre>
      </div>
    );
  }

  const deviceToggle = (
    <div className="rt-seg" role="group" aria-label="Screen size">
      <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")} title="Computer">
        🖥️
      </button>
      <button type="button" aria-pressed={device === "phone"} onClick={() => setDevice("phone")} title="Phone">
        📱
      </button>
    </div>
  );

  const publishButton = published ? null : (
    <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => void publish()} disabled={publishing}>
      {publishing ? "Publishing…" : "🔗 Publish"}
    </button>
  );

  const overlay =
    full && typeof document !== "undefined"
      ? createPortal(
          <div className="rt-site-full" role="dialog" aria-label={title}>
            <div className="rt-site-full-bar">
              <b className="rt-site-title">{title}</b>
              {deviceToggle}
              {publishButton}
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => setFull(false)}>
                ✕ Close
              </button>
            </div>
            <SiteFrame doc={doc} title={title} device={device} />
          </div>,
          document.querySelector(".rt") ?? document.body,
        )
      : null;

  return (
    <div className="rt-site">
      <div className="rt-site-bar">
        <b className="rt-site-title">🌐 {title}</b>
        <div className="rt-seg" role="group" aria-label="View">
          <button type="button" aria-pressed={view === "preview"} onClick={() => setView("preview")}>
            Preview
          </button>
          <button type="button" aria-pressed={view === "code"} onClick={() => setView("code")}>
            Code
          </button>
        </div>
        {view === "preview" ? deviceToggle : null}
        <span className="rt-site-spacer" />
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setReload((n) => n + 1)} title="Reload the preview">
          ↻
        </button>
        <button type="button" className="rt-btn rt-btn--sm" onClick={() => setFull(true)}>
          ⤢ Full screen
        </button>
      </div>
      {view === "preview" ? (
        <SiteFrame key={reload} doc={doc} title={title} device={device} />
      ) : (
        <pre className="rt-site-code">
          <code>{code}</code>
        </pre>
      )}
      <div className="rt-site-actions">
        {publishButton}
        <button
          type="button"
          className="rt-btn rt-btn--sm"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([code], { type: "text/html" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = `${slug(title)}.html`;
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
          }}
        >
          ⬇ Download .html
        </button>
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => void navigator.clipboard?.writeText(code).then(() => flash("code"))}>
          {copied === "code" ? "Copied" : "Copy code"}
        </button>
        {!closed ? <span className="rt-site-warn">⚠ The page looks cut off — ask for a shorter version if something is missing.</span> : null}
      </div>
      {published ? (
        <div className="rt-site-link">
          <span>✅ Live:</span>
          <a href={published} target="_blank" rel="noreferrer noopener">
            {published.replace(/^https?:\/\//, "")}
          </a>
          <button type="button" className="rt-btn rt-btn--sm" onClick={() => void navigator.clipboard?.writeText(published).then(() => flash("link"))}>
            {copied === "link" ? "Copied" : "Copy link"}
          </button>
        </div>
      ) : null}
      {publishError ? <p className="rt-error" style={{ margin: "6px 0 0" }}>⚠ {publishError}</p> : null}
      {overlay}
    </div>
  );
}
