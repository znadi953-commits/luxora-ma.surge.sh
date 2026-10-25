"use client";

import { useCallback, useMemo, useState } from "react";

/* /study — a source becomes a vault, and the vault becomes a tutor: four questions a round, the
   right answer never hinted at, and progress kept per concept (not per question) in this browser.
   Ported from the tutor-skills loop (MIT, © 2026 tak) — see src/study/vault.ts. */

type Area = { name: string; gist: string; keyPoints: string[]; detail: string; traps: string[] };
type Question = { concept: string; area: string; difficulty: "easy" | "medium" | "hard"; question: string; options: string[]; answer: number; why: string };
type Vault = {
  id: string;
  title: string;
  summary: string;
  language: string;
  areas: Area[];
  questions: Question[];
  glossary: { term: string; meaning: string }[];
  markdown: string;
  source: { kind: string; label: string; url?: string; chars: number };
  ms: number;
};

type ConceptRow = { attempts: number; right: number; last: string };
type Progress = Record<string, ConceptRow>;

const LANGS = [
  { id: "darija", label: "Darija" },
  { id: "en", label: "English" },
  { id: "fr", label: "Français" },
  { id: "ar", label: "العربية" },
];

const ROUND = 4;
const PERCENT = (row?: ConceptRow) => (row && row.attempts ? Math.round((row.right / row.attempts) * 100) : -1);
const BADGE = (percent: number) => (percent < 0 ? "⬜" : percent < 40 ? "🟥" : percent < 70 ? "🟨" : percent < 90 ? "🟩" : "🟦");

function load(id: string): Progress {
  if (typeof window === "undefined") return {};
  try {
    return (JSON.parse(window.localStorage.getItem(`zin.study.${id}`) ?? "{}") as Progress) ?? {};
  } catch {
    return {};
  }
}

function save(id: string, progress: Progress) {
  try {
    window.localStorage.setItem(`zin.study.${id}`, JSON.stringify(progress));
  } catch {
    /* private mode: progress stays in memory */
  }
}

/** Weakest concepts first, then anything not asked yet, then a review. */
function pickRound(vault: Vault, progress: Progress, asked: string[], round: number): Question[] {
  const pool = vault.questions.filter((question) => !asked.includes(question.question));
  const usable = pool.length >= ROUND ? pool : vault.questions;
  const sorted = [...usable].sort((a, b) => {
    const left = PERCENT(progress[a.concept]);
    const right = PERCENT(progress[b.concept]);
    const score = (value: number) => (value < 0 ? 50 : value);
    return score(left) - score(right);
  });
  const start = round === 0 ? 0 : 0;
  return sorted.slice(start, start + ROUND);
}

export function StudyClient() {
  const [mode, setMode] = useState<"url" | "text">("url");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [language, setLanguage] = useState("darija");
  const [vault, setVault] = useState<Vault | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"map" | "notes" | "quiz" | "progress">("map");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNote, setPdfNote] = useState("");
  const [progress, setProgress] = useState<Progress>({});
  const [round, setRound] = useState<Question[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [asked, setAsked] = useState<string[]>([]);
  const [roundScore, setRoundScore] = useState({ right: 0, total: 0 });

  /* a PDF goes in, its text comes out (src/study/pdf.ts on the server), then the vault is built
     from that text like any other source */
  const takePdf = async (file: File) => {
    setPdfBusy(true);
    setError("");
    setPdfNote("");
    try {
      const buffer = await file.arrayBuffer();
      let binary = "";
      const bytes = new Uint8Array(buffer);
      for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
      const response = await fetch("/api/study/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdf: btoa(binary) }),
      });
      const data = (await response.json()) as { text?: string; pages?: number; chars?: number; note?: string; error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? `The PDF could not be read (${response.status})`);
      setText(data.text ?? "");
      setMode("text");
      setPdfNote(`${file.name} · ${data.pages} page(s) · ${data.chars?.toLocaleString("en-US")} characters read`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setPdfBusy(false);
    }
  };

  const build = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "url" ? { url, language } : { text, language, title: "Pasted text" }),
      });
      const data = (await response.json()) as Vault & { error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? `The vault failed (${response.status})`);
      setVault(data);
      setProgress(load(data.id));
      setRound(pickRound(data, load(data.id), [], 0));
      setRoundIndex(0);
      setPicked(null);
      setAsked([]);
      setRoundScore({ right: 0, total: 0 });
      setTab("map");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setVault(null);
    } finally {
      setBusy(false);
    }
  }, [mode, url, text, language]);

  const answer = (question: Question, optionIndex: number) => {
    if (picked !== null) return;
    setPicked(optionIndex);
    const key = question.concept;
    const current = progress[key] ?? { attempts: 0, right: 0, last: "" };
    const next: Progress = {
      ...progress,
      [key]: {
        attempts: current.attempts + 1,
        right: current.right + (optionIndex === question.answer ? 1 : 0),
        last: new Date().toISOString().slice(0, 10),
      },
    };
    setProgress(next);
    if (vault) save(vault.id, next);
    setRoundScore((score) => ({ right: score.right + (optionIndex === question.answer ? 1 : 0), total: score.total + 1 }));
    setAsked((list) => [...list, question.question]);
  };

  const nextQuestion = () => {
    setPicked(null);
    if (roundIndex + 1 >= round.length) {
      const fresh = pickRound(vault!, progress, asked, roundIndex + 1);
      setRound(fresh);
      setRoundIndex(0);
      setRoundScore({ right: 0, total: 0 });
      return;
    }
    setRoundIndex((index) => index + 1);
  };

  const areas = useMemo(() => {
    if (!vault) return [];
    return vault.areas.map((area) => {
      const rows = Object.entries(progress).filter(([concept]) => vault.questions.some((question) => question.concept === concept && question.area === area.name));
      const attempts = rows.reduce((sum, [, row]) => sum + row.attempts, 0);
      const right = rows.reduce((sum, [, row]) => sum + row.right, 0);
      return { name: area.name, percent: attempts ? Math.round((right / attempts) * 100) : -1, attempts };
    });
  }, [vault, progress]);

  const question = round[roundIndex];
  const download = () => {
    if (!vault) return;
    const blob = new Blob([vault.markdown], { type: "text/markdown;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${vault.id || "study-vault"}.md`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <main className="zt-page">
      <div className="zt-head">
        <div>
          <h1>Study</h1>
          <p>
            Point Zin at a link or paste a document: it builds the vault — a map, one note per area, the traps people fall into — then quizzes
            you four questions at a time, with the right answer never hinted at, and follows what you know per concept.
          </p>
        </div>
      </div>

      <div className="zt-form">
        <div className="zt-switch">
          <button type="button" data-on={mode === "url"} onClick={() => setMode("url")}>
            From a link
          </button>
          <button type="button" data-on={mode === "text"} onClick={() => setMode("text")}>
            Paste the text
          </button>
        </div>
        {mode === "url" ? (
          <input
            type="text"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://en.wikipedia.org/wiki/HTTP_cookie"
            spellCheck={false}
            aria-label="Address of the source"
          />
        ) : (
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={6}
            placeholder="Paste the chapter, the notes, the contract, the article…"
            aria-label="Source text"
          />
        )}
        <label className="zt-file">
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void takePdf(file);
              event.target.value = "";
            }}
          />
          <span>{pdfBusy ? "Reading the PDF…" : "📄 Or upload a PDF"}</span>
        </label>
        {pdfNote && <p className="zt-note">{pdfNote}</p>}
        <div className="zt-row">
          <label>
            Language
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              {LANGS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => void build()} disabled={busy || (mode === "url" ? !url.trim() : text.trim().length < 200)}>
            {busy ? "Building the vault…" : "Build the vault"}
          </button>
        </div>
      </div>

      {error && <div className="zt-error">{error}</div>}

      {vault && (
        <>
          <header className="zt-vault">
            <div>
              <h2>{vault.title}</h2>
              <p>{vault.summary}</p>
              <small>
                {vault.areas.length} areas · {vault.questions.length} questions · {vault.source.label} · {(vault.ms / 1000).toFixed(0)} s
              </small>
            </div>
            <div className="zt-actions">
              <button type="button" onClick={download}>
                Download the vault (.md)
              </button>
            </div>
          </header>

          <div className="zt-tabs">
            <button type="button" data-on={tab === "map"} onClick={() => setTab("map")}>
              Map
            </button>
            <button type="button" data-on={tab === "notes"} onClick={() => setTab("notes")}>
              Notes ({vault.areas.length})
            </button>
            <button type="button" data-on={tab === "quiz"} onClick={() => setTab("quiz")}>
              Quiz
            </button>
            <button type="button" data-on={tab === "progress"} onClick={() => setTab("progress")}>
              Progress
            </button>
          </div>

          {tab === "map" && (
            <section className="zt-map">
              <table>
                <thead>
                  <tr>
                    <th>Area</th>
                    <th>What it is</th>
                    <th>Level</th>
                  </tr>
                </thead>
                <tbody>
                  {areas.map((area) => {
                    const full = vault.areas.find((entry) => entry.name === area.name)!;
                    return (
                      <tr key={area.name}>
                        <td>
                          <button
                            type="button"
                            className="zt-link"
                            onClick={() => {
                              setTab("notes");
                              setTimeout(() => document.getElementById(`area-${area.name.replace(/\s+/g, "-")}`)?.scrollIntoView({ behavior: "smooth" }), 30);
                            }}
                          >
                            {area.name}
                          </button>
                        </td>
                        <td>{full.gist}</td>
                        <td>
                          {BADGE(area.percent)} {area.attempts ? `${area.percent}%` : ""}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {vault.glossary.length > 0 && (
                <div className="zt-glossary">
                  <h3>Words to know</h3>
                  <dl>
                    {vault.glossary.map((entry) => (
                      <div key={entry.term}>
                        <dt>{entry.term}</dt>
                        <dd>{entry.meaning}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </section>
          )}

          {tab === "notes" && (
            <section className="zt-notes">
              {vault.areas.map((area) => (
                <article key={area.name} id={`area-${area.name.replace(/\s+/g, "-")}`}>
                  <h3>{area.name}</h3>
                  <p className="zt-gist">{area.gist}</p>
                  <ul>
                    {area.keyPoints.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                  {area.detail && <p className="zt-detail">{area.detail}</p>}
                  {area.traps.length > 0 && (
                    <div className="zt-traps">
                      <strong>Traps</strong>
                      <ul>
                        {area.traps.map((trap) => (
                          <li key={trap}>{trap}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="zt-related">
                    Related:{" "}
                    {vault.areas
                      .filter((other) => other.name !== area.name)
                      .map((other) => other.name)
                      .join(" · ")}
                  </div>
                </article>
              ))}
            </section>
          )}

          {tab === "quiz" && (
            <section className="zt-quiz">
              {vault.questions.length === 0 && <p className="zt-note">This vault came back without questions. Build it again.</p>}
              {question && (
                <>
                  <div className="zt-round">
                    <span>
                      Question {roundIndex + 1} of {round.length} this round
                    </span>
                    <span>
                      {roundScore.right}/{roundScore.total || 0} right
                    </span>
                  </div>
                  <h3>{question.question}</h3>
                  <div className="zt-options">
                    {question.options.map((option, index) => {
                      const state = picked === null ? "" : index === question.answer ? "right" : index === picked ? "wrong" : "";
                      return (
                        <button key={option} type="button" data-state={state} onClick={() => answer(question, index)}>
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  {picked !== null && (
                    <div className="zt-why">
                      <p>{question.why}</p>
                      <small>
                        {question.area} · {question.concept} · {question.difficulty}
                      </small>
                      <button type="button" onClick={nextQuestion}>
                        {roundIndex + 1 >= round.length ? "Next round →" : "Next question →"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {tab === "progress" && (
            <section className="zt-progress">
              <p className="zt-legend">⬜ never asked · 🟥 under 40% · 🟨 40–69% · 🟩 70–89% · 🟦 90–100%</p>
              <ul>
                {areas.map((area) => (
                  <li key={area.name}>
                    <span>{BADGE(area.percent)}</span>
                    <strong>{area.name}</strong>
                    <span>{area.attempts ? `${area.percent}% of ${area.attempts} answers` : "not asked yet"}</span>
                  </li>
                ))}
              </ul>
              <h3>Concepts</h3>
              <ul className="zt-concepts">
                {Object.entries(progress)
                  .sort((a, b) => (a[1].right / a[1].attempts) - (b[1].right / b[1].attempts))
                  .map(([concept, row]) => (
                    <li key={concept}>
                      <span>{BADGE(PERCENT(row))}</span>
                      <strong>{concept}</strong>
                      <span>
                        {row.right}/{row.attempts} · last {row.last}
                      </span>
                    </li>
                  ))}
                {!Object.keys(progress).length && <li>Answer a few questions and this fills in.</li>}
              </ul>
              <p className="zt-note">Progress stays in this browser (localStorage) — nothing is sent anywhere.</p>
            </section>
          )}
        </>
      )}
    </main>
  );
}
