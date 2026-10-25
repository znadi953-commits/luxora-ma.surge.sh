"use client";

import { useCallback, useState } from "react";

/* /security — one site, opened now, scored on what was actually observed: transport, headers,
   cookies, CORS, the files that should never be served, and the HTML itself. The engine is
   src/security/audit.ts, the report (and its own validation) is src/security/report.ts.

   The rule the page keeps: a finding is a thing that was seen. The model pass at the bottom is
   advice on top of it, labelled as such, and never counted in the score. */

type Severity = "critical" | "high" | "medium" | "low" | "info";

type Finding = { id: string; title: string; severity: Severity; phase: string; evidence: string; fix: string; url?: string };

type Audit = {
  finalUrl: string;
  status: number;
  https: boolean;
  tls: { days: number; protocol: string; issuer: string } | null;
  ms: number;
  score: number;
  grade: string;
  counts: Record<Severity, number>;
  findings: Finding[];
  passed: { id: string; label: string }[];
  probes: { path: string; status: number; verdict: string; detail: string }[];
  cookies: { name: string; secure: boolean; httpOnly: boolean; sameSite: string; domain: string }[];
  thirdParty: { host: string; scripts: number; withoutIntegrity: number }[];
  markdown: string;
  json: unknown;
  problems: string[];
  verified: boolean;
  advice: { text: string; model: string } | null;
};

const EXAMPLES = ["luxora-studio-blush.vercel.app", "github.com", "wikipedia.org"];
const ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

export function SecurityClient() {
  const [url, setUrl] = useState("");
  const [audit, setAudit] = useState<Audit | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [everyCheck, setEveryCheck] = useState(false);
  const [copied, setCopied] = useState("");

  const run = useCallback(async (what: string) => {
    if (!what.trim()) return;
    setBusy(true);
    setError("");
    setAudit(null);
    try {
      const response = await fetch("/api/security", {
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
    } finally {
      setBusy(false);
    }
  }, []);

  const copy = async (text: string) => {
    await navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopied(text);
    setTimeout(() => setCopied(""), 1400);
  };

  const download = () => {
    if (!audit) return;
    const blob = new Blob([audit.markdown], { type: "text/markdown" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `security-${new URL(audit.finalUrl).hostname}.md`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <main className="zs-page">
      <div className="zsg-head">
        <h1>Security audit</h1>
        <p>
          Paste an address you own. Zin opens the site now and reports only what it saw: the TLS it negotiated, the headers that came back, the
          cookies that were set, whether the usual secret files are served, whether CORS trusts any origin, and what the HTML loads. Every
          finding carries the evidence that produced it.
        </p>
      </div>

      <form
        className="zsg-form"
        onSubmit={(event) => {
          event.preventDefault();
          void run(url);
        }}
      >
        <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="your-site.ma" aria-label="address to audit" />
        <button type="submit" disabled={busy}>
          {busy ? "opening…" : "Audit"}
        </button>
      </form>
      <div className="zsg-examples">
        {EXAMPLES.map((example) => (
          <button key={example} type="button" onClick={() => void run(example)} disabled={busy}>
            {example}
          </button>
        ))}
      </div>

      {error ? <p className="zsg-error">{error}</p> : null}
      {busy ? <p className="zsg-busy">Opening the site, reading the headers, trying the files that should never be public…</p> : null}

      {audit ? (
        <>
          <section className="zsg-score" data-grade={audit.grade}>
            <div className="zsg-grade">
              <b>{audit.grade}</b>
              <span>{audit.score}/100</span>
            </div>
            <div className="zsg-facts">
              <div className="zsg-host">{new URL(audit.finalUrl).hostname}</div>
              <div className="zsg-sub">
                HTTP {audit.status} · {audit.ms} ms · {audit.https ? "HTTPS" : "no HTTPS"}
                {audit.tls ? ` · certificate ${audit.tls.days} days left (${audit.tls.issuer})` : ""}
              </div>
              <div className="zsg-counts">
                {ORDER.filter((severity) => audit.counts[severity] > 0).map((severity) => (
                  <span key={severity} data-severity={severity}>
                    {audit.counts[severity]} {severity}
                  </span>
                ))}
                {audit.findings.length === 0 ? <span data-severity="ok">no findings</span> : null}
                <span data-severity="ok">{audit.passed.length} checks passed</span>
              </div>
            </div>
          </section>

          {audit.problems.length ? (
            <p className="zsg-note">
              {audit.problems.length} finding(s) were dropped before printing because they did not survive validation: {audit.problems.slice(0, 3).join("; ")}.
            </p>
          ) : (
            <p className="zsg-note">Every finding was re-validated against the response that produced it, and the score was recomputed from the severities.</p>
          )}

          <div className="zsg-switch">
            <button type="button" data-on={!everyCheck} onClick={() => setEveryCheck(false)}>
              Findings ({audit.findings.length})
            </button>
            <button type="button" data-on={everyCheck} onClick={() => setEveryCheck(true)}>
              Everything ({audit.findings.length + audit.passed.length})
            </button>
            <button type="button" onClick={() => void copy(audit.markdown)}>
              {copied === audit.markdown ? "copied ✓" : "Copy report"}
            </button>
            <button type="button" onClick={download}>
              Download .md
            </button>
            <button type="button" onClick={() => void copy(JSON.stringify(audit.json, null, 2))}>
              Copy JSON
            </button>
          </div>

          <ul className="zsg-findings">
            {audit.findings.map((finding) => (
              <li key={finding.id} data-severity={finding.severity}>
                <div className="zsg-badge">{finding.severity}</div>
                <div className="zsg-body">
                  <strong>{finding.title}</strong>
                  <code>{finding.evidence}</code>
                  <p className="zsg-fix">→ {finding.fix}</p>
                  <p className="zsg-rule">
                    {finding.phase} · <code>{finding.id}</code>
                  </p>
                </div>
              </li>
            ))}
            {audit.findings.length === 0 ? <li data-severity="ok">These checks came back clean. That is not the same as “the site is safe” — it is not a penetration test.</li> : null}
          </ul>

          {everyCheck ? (
            <ul className="zsg-passed">
              {audit.passed.map((item) => (
                <li key={item.id}>
                  <span>✓</span> {item.label} <code>{item.id}</code>
                </li>
              ))}
            </ul>
          ) : null}

          <section className="zsg-table">
            <h2>Probes</h2>
            <p>The files that are never meant to be served, asked for directly.</p>
            <table>
              <thead>
                <tr>
                  <th>path</th>
                  <th>status</th>
                  <th>verdict</th>
                </tr>
              </thead>
              <tbody>
                {audit.probes.map((probe) => (
                  <tr key={probe.path} data-verdict={probe.verdict}>
                    <td>
                      <code>{probe.path}</code>
                    </td>
                    <td>{probe.status || "—"}</td>
                    <td>{probe.verdict}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {audit.cookies.length ? (
            <section className="zsg-table">
              <h2>Cookies</h2>
              <table>
                <thead>
                  <tr>
                    <th>name</th>
                    <th>Secure</th>
                    <th>HttpOnly</th>
                    <th>SameSite</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.cookies.map((cookie) => (
                    <tr key={cookie.name}>
                      <td>
                        <code>{cookie.name}</code>
                      </td>
                      <td data-bad={!cookie.secure}>{cookie.secure ? "yes" : "no"}</td>
                      <td data-bad={!cookie.httpOnly}>{cookie.httpOnly ? "yes" : "no"}</td>
                      <td>{cookie.sameSite}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {audit.thirdParty.length ? (
            <section className="zsg-table">
              <h2>Third-party scripts</h2>
              <p>Who else runs code on the page, and how much of it is pinned with an integrity hash.</p>
              <table>
                <thead>
                  <tr>
                    <th>host</th>
                    <th>scripts</th>
                    <th>without integrity</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.thirdParty.map((host) => (
                    <tr key={host.host}>
                      <td>{host.host}</td>
                      <td>{host.scripts}</td>
                      <td data-bad={host.withoutIntegrity > 0}>{host.withoutIntegrity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          {audit.advice ? (
            <section className="zsg-advice">
              <h2>
                What to do first <small>free model · {audit.advice.model} · advice, not evidence</small>
              </h2>
              <p>{audit.advice.text}</p>
            </section>
          ) : null}

          <p className="zsg-close">
            This audit does not log in, does not test the business rules, does not try injected payloads and does not read your dependencies. It
            checks the outside of the site the way any visitor could.
          </p>
        </>
      ) : null}
    </main>
  );
}
