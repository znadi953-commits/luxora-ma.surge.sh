"use client";

import { useMemo, useState } from "react";

import { beatSheet, clock } from "@/insta/tools/beats";
import { lintCaption } from "@/insta/tools/caption";
import { rankHooks, type HookResult } from "@/insta/tools/hookscore";
import { detect, humanize, type DetectReport, type HumanizeReport } from "@/insta/tools/humanize";
import { analyseSwipe } from "@/insta/tools/swipe";
import { MOTION_PREFILL_KEY } from "@/motion-ui/prefill";
import { VOICE_PREFILL_KEY } from "@/voice-ui/prefill";

/* Result cards for the Insta page: each fenced block the model writes (and
   each box of the Check tab) gets the matching offline check from
   instagram-agent-skill, ported to TypeScript — no AI, no network. */

type Tone = "ok" | "warn" | "bad";

const TONES: Record<string, Tone> = {
  STRONG: "ok",
  PASS: "ok",
  READY: "ok",
  OK: "warn",
  REVIEW: "warn",
  WEAK: "bad",
  FLAGGED: "bad",
  FIX: "bad",
  WARN: "warn",
  FAIL: "bad",
};

export function Verdict({ label, score }: { label: string; score?: number }) {
  return (
    <span className="ig-verdict" data-tone={TONES[label] ?? "warn"}>
      {score !== undefined ? <b>{Math.round(score)}</b> : null}
      {label}
    </span>
  );
}

function Bar({ score }: { score: number }) {
  const tone: Tone = score >= 70 ? "ok" : score >= 50 ? "warn" : "bad";
  return (
    <span className="ig-bar" data-tone={tone}>
      <i style={{ width: `${Math.max(3, Math.min(100, score))}%` }} />
    </span>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="rt-btn rt-btn--sm"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        });
      }}
    >
      {copied ? "Copied ✓" : label}
    </button>
  );
}

/* ── hooks ─────────────────────────────────────────────────────────── */

function HookRow({ result, best }: { result: HookResult; best: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="ig-hook" data-best={best || undefined}>
      <button type="button" className="ig-hook-main" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <Verdict label={result.verdict} score={result.score} />
        <span className="ig-hook-text">{result.hook}</span>
      </button>
      <div className="ig-hook-meta">
        {best ? <span className="ig-tag">shoot this one</span> : null}
        <span className="rt-faint">weakest: {result.weakest.toLowerCase()}</span>
        <CopyButton text={result.hook} />
      </div>
      {result.flags.map((flag) => (
        <p key={flag} className="ig-flag">
          ⚠ {flag}
        </p>
      ))}
      {open ? (
        <ul className="ig-checks">
          {Object.entries(result.checks).map(([name, check]) => (
            <li key={name}>
              <span>{name}</span>
              <Bar score={check.score} />
              <b>{Math.round(check.score)}</b>
              <small>{check.detail}</small>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function HooksCard({ code }: { code: string }) {
  const ranked = useMemo(() => rankHooks(code), [code]);
  if (!ranked.length) return null;
  return (
    <section className="ig-card">
      <header>
        <h4>🪝 Hooks · scored</h4>
        <span className="rt-faint">tap a hook for the 5 checks</span>
      </header>
      <ol className="ig-hooks">
        {ranked.map((result, index) => (
          <HookRow key={`${index}-${result.hook}`} result={result} best={index === 0 && result.score >= 50} />
        ))}
      </ol>
      {ranked[0] && ranked[0].score < 50 ? <p className="ig-note">The best one is under 50: none of these is the hook yet. Ask for new ones.</p> : null}
    </section>
  );
}

/* ── humanizer summary, under every block ─────────────────────────── */

function HumanLine({ text }: { text: string }) {
  const report = useMemo(() => humanize(text), [text]);
  const score = useMemo(() => detect(report.text), [report.text]);
  if (!text.trim()) return null;
  return (
    <div className="ig-human-line">
      <span>
        🧽 {report.removed ? `${report.removed} machine artefact${report.removed > 1 ? "s" : ""} found` : "no machine artefacts"}
        {report.structures.length ? ` · ${report.structures.length} AI tell${report.structures.length > 1 ? "s" : ""}` : ""}
      </span>
      <span className="ig-human-score">
        human score <Verdict label={score.verdict} score={score.humanScore} />
      </span>
      {report.removed ? <CopyButton text={report.text} label="Copy clean version" /> : null}
    </div>
  );
}

/* ── script ───────────────────────────────────────────────────────── */

export function readAloud(text: string) {
  try {
    sessionStorage.setItem(VOICE_PREFILL_KEY, text);
  } catch {
    /* storage blocked: the Voice page opens empty */
  }
  window.location.href = "/voice";
}

/** Opens the Motion page with these lines as kinetic text. */
export function animate(text: string) {
  try {
    sessionStorage.setItem(MOTION_PREFILL_KEY, text);
  } catch {
    /* storage blocked */
  }
  window.location.href = "/motion";
}

export function ScriptCard({ code, wpm, target }: { code: string; wpm: number; target: number | null }) {
  const sheet = useMemo(() => beatSheet(code, wpm, target), [code, wpm, target]);
  if (!sheet) return null;
  const spoken = sheet.beats.map((beat) => beat.text).join("\n");
  return (
    <section className="ig-card">
      <header>
        <h4>🎙️ Script · beat sheet</h4>
        <span className="rt-faint">
          {sheet.totalWords} words · ~{sheet.totalSeconds.toFixed(1)} s at {sheet.wpm} wpm{sheet.target ? ` · target ${sheet.target} s` : ""}
        </span>
      </header>
      <table className="ig-beats">
        <tbody>
          {sheet.beats.map((beat) => (
            <tr key={beat.n} data-flag={beat.flags.length ? true : undefined}>
              <td className="ig-tc">{clock(beat.start)}</td>
              <td className="ig-dur">{beat.dur.toFixed(1)}s</td>
              <td className="ig-label">{beat.label}</td>
              <td>
                {beat.text}
                {beat.flags.map((flag) => (
                  <small key={flag} className="ig-flag">
                    ⚠ {flag}
                  </small>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="ig-notes">
        {sheet.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      <HumanLine text={spoken} />
      <div className="ig-actions">
        <CopyButton text={spoken} label="Copy script" />
        <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => readAloud(spoken)}>
          🔊 Read it aloud (Voice)
        </button>
        <button type="button" className="rt-btn rt-btn--sm" onClick={() => animate(spoken)}>
          🎞️ Animate it (Motion)
        </button>
      </div>
    </section>
  );
}

/* ── caption ──────────────────────────────────────────────────────── */

export function CaptionCard({ code, keywords }: { code: string; keywords: string[] }) {
  const report = useMemo(() => lintCaption(code, keywords), [code, keywords]);
  if (!code.trim()) return null;
  return (
    <section className="ig-card">
      <header>
        <h4>✍️ Caption · lint</h4>
        <Verdict label={report.verdict} />
      </header>
      <div className="ig-feed">
        <small>WHAT THE FEED SHOWS</small>
        <p dir="auto">
          {report.visible}
          {report.truncated ? <span className="ig-more">… more</span> : null}
        </p>
      </div>
      <details className="ig-full">
        <summary>Full caption ({report.characters} / 2200)</summary>
        <p dir="auto">{code}</p>
      </details>
      <ul className="ig-lint">
        {report.checks.map((check) => (
          <li key={check.check} data-tone={TONES[check.status]}>
            <b>{check.status}</b>
            <span>{check.check.toLowerCase()}</span>
            <small>{check.detail}</small>
          </li>
        ))}
      </ul>
      <HumanLine text={code} />
      <div className="ig-actions">
        <CopyButton text={code} label="Copy caption" />
      </div>
    </section>
  );
}

/* ── any other copy-ready text ───────────────────────────────────── */

export function TextCard({ code }: { code: string }) {
  if (!code.trim()) return null;
  return (
    <section className="ig-card ig-card--text">
      <p dir="auto" className="ig-text">
        {code}
      </p>
      <HumanLine text={code} />
      <div className="ig-actions">
        <CopyButton text={code} />
        {code.split("\n").filter((line) => line.trim()).length <= 12 ? (
          <button type="button" className="rt-btn rt-btn--sm" onClick={() => animate(code)}>
            🎞️ Animate (Motion)
          </button>
        ) : null}
      </div>
    </section>
  );
}

/* ── humanizer, full (Check tab and the Humanize tool) ────────────── */

function DetectTable({ report }: { report: DetectReport }) {
  return (
    <ul className="ig-checks">
      {Object.entries(report.checks).map(([name, check]) => (
        <li key={name}>
          <span>{name}</span>
          <Bar score={check.score} />
          <b>{Math.round(check.score)}</b>
          <small>{check.detail}</small>
        </li>
      ))}
    </ul>
  );
}

export function HumanizeCard({ code }: { code: string }) {
  const report: HumanizeReport = useMemo(() => humanize(code), [code]);
  const before = useMemo(() => detect(code), [code]);
  const after = useMemo(() => detect(report.text), [report.text]);
  if (!code.trim()) return null;
  const hits = [...report.invisible, ...report.typographic, ...report.lexical];
  return (
    <section className="ig-card">
      <header>
        <h4>🧽 Humanizer</h4>
        <span className="ig-delta">
          <Verdict label={before.verdict} score={before.humanScore} /> → <Verdict label={after.verdict} score={after.humanScore} />
        </span>
      </header>
      <p className="rt-faint">
        {report.removed} machine artefact{report.removed === 1 ? "" : "s"} removed · {report.structures.length} structural tell
        {report.structures.length === 1 ? "" : "s"} to rewrite by hand
      </p>
      <div className="ig-clean">
        <small>CLEAN VERSION</small>
        <p dir="auto">{report.text}</p>
        <CopyButton text={report.text} label="Copy clean version" />
      </div>
      {hits.length ? (
        <details className="ig-full" open={hits.length <= 8}>
          <summary>What changed</summary>
          <ul className="ig-changes">
            {hits.map((hit, index) => (
              <li key={`${hit.name}-${index}`}>
                <b>{hit.count}×</b> {hit.name} <span className="rt-faint">→ {hit.detail}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {report.structures.length ? (
        <ul className="ig-tells">
          {report.structures.map((tell) => (
            <li key={tell.name}>
              <b>{tell.name}</b>
              <small>{tell.fix}</small>
            </li>
          ))}
        </ul>
      ) : null}
      <details className="ig-full">
        <summary>The 5 detector checks (after)</summary>
        <DetectTable report={after} />
      </details>
    </section>
  );
}

/* ── viral finder ─────────────────────────────────────────────────── */

export function swipeSummary(raw: string): string | undefined {
  const report = analyseSwipe(raw);
  if (!report) return undefined;
  const rows = report.reels.map(
    (row) =>
      `${row.outlier ? `${row.outlier.toFixed(1)}x` : "?"} | ${row.formula}${row.formulaId ? ` (#${row.formulaId})` : ""} | hook score ${Math.round(row.hookScore)} | ${row.account} | ${row.views} views | "${row.hook}"`,
  );
  return `The app ranked the pasted reels (multiple over ${report.baseline}):\n${rows.join("\n")}\nTop third formulas: ${
    report.topFormulas.map(([name, n]) => `${name} x${n}`).join(", ") || "none"
  }. Median hook score top ${report.topHookScore ?? "-"} vs bottom ${report.bottomHookScore ?? "-"}. Median hook length top ${report.topWords ?? "-"} vs bottom ${report.bottomWords ?? "-"} words. Unclassified: ${report.unclassified} of ${report.n}.`;
}

export function SwipeCard({ code }: { code: string }) {
  const report = useMemo(() => analyseSwipe(code), [code]);
  if (!report) return code.trim() ? <p className="ig-note">Write one reel per line: account | followers | usual views | views | hook.</p> : null;
  return (
    <section className="ig-card">
      <header>
        <h4>🔥 Swipe file · {report.n} reels</h4>
        <span className="rt-faint">ranked by views ÷ {report.baseline}</span>
      </header>
      <ol className="ig-swipe">
        {report.reels.map((row, index) => (
          <li key={`${index}-${row.hook}`}>
            <span className="ig-mult" data-hot={row.outlier !== null && row.outlier >= 3 ? true : undefined}>
              {row.outlier !== null ? `${row.outlier.toFixed(1)}×` : "?"}
            </span>
            <div>
              <p dir="auto">“{row.hook}”</p>
              <small>
                {row.account || "—"} · {row.views.toLocaleString("en")} views · {row.formula}
                {row.formulaId ? ` #${row.formulaId}` : ""} · hook {Math.round(row.hookScore)}
              </small>
            </div>
          </li>
        ))}
      </ol>
      <ul className="ig-notes">
        {report.topFormulas.length ? <li>Top third by multiple: {report.topFormulas.slice(0, 4).map(([name, n]) => `${name} ×${n}`).join(", ")}</li> : null}
        {report.topHookScore !== null ? (
          <li>
            Median hook score: top {Math.round(report.topHookScore)} vs bottom {Math.round(report.bottomHookScore ?? 0)}
          </li>
        ) : null}
        <li>
          Median hook length: top {report.topWords} words vs bottom {report.bottomWords} words
        </li>
        <li>Unclassified: {report.unclassified} of {report.n} — read those by hand, a new formula hides there.</li>
        <li>Above 3× is a signal; under 1.5× is that account&apos;s normal day. Forty reels across six accounts tell you something, twelve do not.</li>
      </ul>
    </section>
  );
}
