"use client";

import { useCallback, useState } from "react";

import { AuditHall } from "@/visual/audit-hall";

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

type Snapshot = { at: string; host: string; grade: string; score: number; titles: string[] };

type Brain = {
  host: string;
  ms: number;
  grade: string;
  score: number;
  gradeWhy: string;
  sections: { id: string; title: string; grade: string; headline: string; lines: string[] }[];
  priorities: { rank: number; title: string; severity: string; evidence: string; fix: string; from: string }[];
  counts: { security: number; seo: number; passed: number };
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
  const [brain, setBrain] = useState<Brain | null>(null);
  const [brainBusy, setBrainBusy] = useState(false);
  const [brainError, setBrainError] = useState("");
  /* The loop, not the report: a run is saved in this browser, so the second run can say what
     changed. Nothing leaves the browser and nothing is stored on the server — this is a comparison
     of two reports a person already ran, not a history of their site in our database. */
  const [delta, setDelta] = useState<{ before: Snapshot; fixed: string[]; added: string[] } | null>(null);

  /* The same address, read by three engines at once: security (this page), SEO and the surface pass.
     One grade — the weaker of the two halves — and one ordered list, because the question was never
     "how is the security", it was "what do I fix first". */
  const runBrain = useCallback(async (what: string) => {
    if (!what.trim()) return;
    setBrainBusy(true);
    setBrainError("");
    try {
      const response = await fetch("/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: what }),
      });
      const data = (await response.json()) as Brain & { error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? `The report failed (${response.status})`);
      const titles = (data.priorities ?? []).map((item) => item.title);
      const key = `zin.brain.${data.host}`;
      let before: Snapshot | null = null;
      try {
        before = JSON.parse(window.localStorage.getItem(key) ?? "null") as Snapshot | null;
      } catch {
        before = null;
      }
      setDelta(
        before && Array.isArray(before.titles)
          ? { before, fixed: before.titles.filter((title) => !titles.includes(title)), added: titles.filter((title) => !before.titles.includes(title)) }
          : null,
      );
      try {
        window.localStorage.setItem(key, JSON.stringify({ at: new Date().toISOString(), host: data.host, grade: data.grade, score: data.score, titles } satisfies Snapshot));
      } catch {
        /* a full or blocked storage must not break the report */
      }
      setBrain(data);
    } catch (caught) {
      setBrainError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBrainBusy(false);
    }
  }, []);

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
      <AuditHall
        tag="security · probe"
        kicker="one site · opened now · every finding seen, not guessed"
        title="Security"
        accent="audit"
        blurb={
          <>
            Paste your address. Zin opens the site, reads the headers, checks transport and cookies, CORS and the files that should never be public —
            then re-validates every finding against the response that produced it, and recomputes the score from the severities.
          </>
        }
        plates={[
          { label: "grade", value: audit ? audit.grade : "—", note: audit ? `score ${audit.score}/100` : "not run yet", tone: audit ? "lime" : "plain" },
          { label: "critical", value: audit ? `${audit.counts.critical + audit.counts.high}` : "—", note: "critical + high", tone: audit && audit.counts.critical + audit.counts.high > 0 ? "amber" : "plain" },
          { label: "checks", value: audit ? `${audit.findings.length + audit.passed.length}` : "—", note: audit ? `${audit.passed.length} passed` : "not counted yet", tone: "plain" },
          { label: "tls", value: audit && audit.tls ? `${audit.tls.days}` : "—", note: audit && audit.tls ? "days to expiry" : "not read yet", tone: "plain" },
        ]}
        caps={[
          { id: "security", title: "Transport", what: "HTTPS, HSTS, TLS, certificate age" },
          { id: "tools", title: "Headers", what: "CSP, frame-ancestors, nosniff, referrer" },
          { id: "data", title: "Cookies & CORS", what: "secure, httpOnly, sameSite, wildcards" },
          { id: "site", title: "Exposure probes", what: ".env, .git, backups, admin paths" },
        ]}
      />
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
            <button type="button" onClick={() => void runBrain(url)} disabled={brainBusy}>
              {brainBusy ? "reading SEO and the surface too…" : "Full brain: + SEO + surface"}
            </button>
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

          {brainError ? <p className="zsg-error">{brainError}</p> : null}

          {brain ? (
            <section className="zsg-table" aria-label="The full brain">
              <h2>
                Full brain · grade {brain.grade} ({brain.score}/100)
              </h2>
              <p className="zsg-note">{brain.gradeWhy}</p>
              <table>
                <thead>
                  <tr>
                    <th>part</th>
                    <th>grade</th>
                    <th>what was seen</th>
                  </tr>
                </thead>
                <tbody>
                  {brain.sections.map((section) => (
                    <tr key={section.id}>
                      <td>{section.title}</td>
                      <td>{section.grade}</td>
                      <td>{section.headline}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="zsg-rescan">
                <button type="button" onClick={() => void runBrain(url)} disabled={brainBusy}>
                  {brainBusy ? "re-reading…" : "Re-scan"}
                </button>
                <span>
                  {delta
                    ? `compared with the run in this browser on ${delta.before.at.slice(0, 10)} — grade ${delta.before.grade} (${delta.before.score}) → ${brain.grade} (${brain.score})`
                    : "the first run in this browser: run it again after a fix, and this line will say what changed"}
                </span>
              </div>
              {delta && (delta.fixed.length > 0 || delta.added.length > 0) ? (
                <div className="zsg-delta">
                  {delta.fixed.length ? (
                    <p data-kind="fixed">
                      <strong>{delta.fixed.length} fixed since then:</strong> {delta.fixed.join(" · ")}
                    </p>
                  ) : null}
                  {delta.added.length ? (
                    <p data-kind="added">
                      <strong>{delta.added.length} new since then:</strong> {delta.added.join(" · ")}
                    </p>
                  ) : null}
                  {delta.fixed.length && !delta.added.length ? <p data-kind="clean">Nothing new appeared. That is the loop closing.</p> : null}
                </div>
              ) : null}
              <h2>Fix in this order</h2>
              <ol>
                {brain.priorities.map((item) => (
                  <li key={item.rank} data-severity={item.severity}>
                    <strong>[{item.severity}] {item.title}</strong>
                    <code>{item.evidence}</code>
                    <p className="zsg-fix">→ {item.fix}</p>
                  </li>
                ))}
              </ol>
              <p className="zsg-note">
                {brain.counts.security} security findings · {brain.counts.seo} SEO misses · {brain.counts.passed} security checks clean · {brain.ms} ms — three real
                readers over the same address, nothing generated.
              </p>
            </section>
          ) : null}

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
