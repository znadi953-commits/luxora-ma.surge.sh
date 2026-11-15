"use client";

import { useCallback, useState } from "react";

import { AuditHall } from "@/visual/audit-hall";

/* /seo — one page, crawled now, scored against the checks that decide whether Google can read it,
   plus the phrases people actually search around it (Google's own suggestions + Datamuse, both
   keyless). The engine is src/seo/audit.ts. */

type Check = { id: string; label: string; ok: boolean; weight: number; detail: string; fix?: string };

type Audit = {
  finalUrl: string;
  status: number;
  ttfbMs: number;
  totalMs: number;
  htmlKb: number;
  title: string;
  description: string;
  score: number;
  grade: string;
  checks: Check[];
  headings: { level: number; text: string }[];
  words: number;
  images: { total: number; missingAlt: number };
  links: { internal: number; external: number };
  files: { robots: boolean; sitemap: boolean; favicon: boolean };
  keywords: { phrase: string; source: string }[];
  seed: string;
};

const EXAMPLES = ["luxora-studio-blush.vercel.app", "vercel.com", "wikipedia.org"];

export function SeoClient() {
  const [url, setUrl] = useState("");
  const [audit, setAudit] = useState<Audit | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [onlyFailing, setOnlyFailing] = useState(true);
  const [copied, setCopied] = useState("");

  const run = useCallback(async (what: string) => {
    if (!what.trim()) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: what }),
      });
      const data = (await response.json()) as Audit & { error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? `The audit failed (${response.status})`);
      setAudit(data);
      setUrl(what);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setAudit(null);
    } finally {
      setBusy(false);
    }
  }, []);

  const copy = async (text: string) => {
    await navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopied(text);
    setTimeout(() => setCopied(""), 1400);
  };

  const failing = audit?.checks.filter((check) => !check.ok) ?? [];
  const passing = audit?.checks.filter((check) => check.ok) ?? [];
  const shown = onlyFailing ? failing : audit?.checks ?? [];

  return (
    <main className="zs-page">
      <AuditHall
        tag="SEO · crawler"
        kicker="one page · read now · scored on what Google reads"
        title="SEO"
        accent="audit"
        blurb={
          <>
            Paste your address. Zin crawls the real page now — title, description, headings, images, schema, robots, sitemap, speed — scores it, and
            tells you what to fix first, then the phrases people actually search around it. No key, no subscription.
          </>
        }
        plates={[
          { label: "score", value: audit ? `${audit.score}` : "—", note: audit ? `/100 · ${audit.grade}` : "not run yet", tone: audit ? "lime" : "plain" },
          { label: "checks", value: audit ? `${audit.checks.length}` : "—", note: audit ? `${failing.length} to fix` : "not counted yet" },
          { label: "words", value: audit ? `${audit.words}` : "—", note: audit ? `${audit.htmlKb} KB HTML` : "as served", tone: "plain" },
          { label: "phrases", value: audit ? `${audit.keywords.length}` : "—", note: audit ? `around “${audit.seed}”` : "Google + Datamuse", tone: "plain" },
        ]}
        caps={[
          { id: "search", title: "Crawl", what: "the page as served, redirects followed" },
          { id: "tools", title: "Rules", what: "title, headings, alt, schema, robots" },
          { id: "data", title: "Phrases", what: "Google suggestions + related words" },
          { id: "site", title: "SERP preview", what: "how the result would look" },
        ]}
      />
      <form
        className="zs-form"
        onSubmit={(event) => {
          event.preventDefault();
          void run(url);
        }}
      >
        <input
          type="text"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="mariasnack.ma"
          spellCheck={false}
          aria-label="Address of the page"
        />
        <button type="submit" disabled={busy}>
          {busy ? "Crawling…" : "Audit the page"}
        </button>
      </form>
      <div className="zs-examples">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => {
              setUrl(example);
              void run(example);
            }}
          >
            {example}
          </button>
        ))}
      </div>

      {error && <div className="zs-error">{error}</div>}

      {audit && (
        <>
          <section className="zs-top">
            <div className="zs-score" data-grade={audit.grade}>
              <strong>{audit.score}</strong>
              <span>/100 · {audit.grade}</span>
            </div>
            <div className="zs-summary">
              <a href={audit.finalUrl} target="_blank" rel="noreferrer noopener">
                {audit.finalUrl}
              </a>
              <div className="zs-stats">
                <span>{audit.status} HTTP</span>
                <span>{audit.ttfbMs} ms first byte</span>
                <span>{audit.htmlKb} KB HTML</span>
                <span>{audit.words} words</span>
                <span>{audit.images.total} images</span>
                <span>{audit.links.internal} internal links</span>
                <span>{audit.headings.filter((heading) => heading.level === 1).length} H1</span>
                <span>robots {audit.files.robots ? "✓" : "✗"}</span>
                <span>sitemap {audit.files.sitemap ? "✓" : "✗"}</span>
              </div>
            </div>
            <div className="zs-tally">
              <span data-ok>{passing.length} passing</span>
              <span data-bad>{failing.length} to fix</span>
            </div>
          </section>

          <section className="zs-serp">
            <div className="zs-serp-title">{audit.title || "(no title)"}</div>
            <div className="zs-serp-url">{audit.finalUrl}</div>
            <div className="zs-serp-desc">{audit.description || "(no meta description — Google will invent one)"}</div>
          </section>

          <div className="zs-switch">
            <button type="button" data-on={onlyFailing} onClick={() => setOnlyFailing(true)}>
              To fix ({failing.length})
            </button>
            <button type="button" data-on={!onlyFailing} onClick={() => setOnlyFailing(false)}>
              Every check ({audit.checks.length})
            </button>
          </div>

          <ul className="zs-checks">
            {shown.map((check) => (
              <li key={check.id} data-ok={check.ok}>
                <span className="zs-mark">{check.ok ? "✓" : "✗"}</span>
                <div>
                  <strong>{check.label}</strong>
                  <p>{check.detail}</p>
                  {!check.ok && check.fix && <p className="zs-fix">→ {check.fix}</p>}
                </div>
              </li>
            ))}
            {!shown.length && <li data-ok>Nothing left to fix — every check passes.</li>}
          </ul>

          {audit.keywords.length > 0 && (
            <section className="zs-keywords">
              <h2>
                What people search around “{audit.seed}”
                <small> click a phrase to copy it</small>
              </h2>
              <div className="zs-chips">
                {audit.keywords.map((idea) => (
                  <button key={idea.phrase} type="button" data-kind={idea.source} onClick={() => void copy(idea.phrase)} title={idea.source}>
                    {idea.phrase}
                    {copied === idea.phrase ? " ✓" : ""}
                  </button>
                ))}
              </div>
              <p className="zs-note">
                Google&rsquo;s suggestions say what people type; “related” words come from Datamuse. Volumes are not shown — they need a paid
                data provider, and Zin does not pretend to know them.
              </p>
            </section>
          )}

          {audit.headings.length > 0 && (
            <section className="zs-outline">
              <h2>Outline</h2>
              <ol>
                {audit.headings.slice(0, 18).map((heading, index) => (
                  <li key={`${heading.text}-${index}`} data-level={heading.level}>
                    {heading.text}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </main>
  );
}
