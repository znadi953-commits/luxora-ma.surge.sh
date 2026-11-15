"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { brokenCopy, buildSuite, probeClip, type Probe, type Project } from "@/montage-check/suite";
import type { Result } from "@/montage-check/runner";
import type { Clip, Cue, Settings, Track } from "@/montage/types";
import { Reveal, motion } from "@/motion-ui/motion-kit";

/* The suite, on the page: mocha's reporter, over the edit that is on screen.
 *
 * Two buttons, on purpose. "Run" checks the edit as it is. "Show me a failure" runs the same suite
 * against a copy with three real mistakes in it — a cut past the end of its file, a subtitle that
 * outlives the picture, two cues on top of each other — because a test panel that has only ever
 * printed green ticks tells you nothing about whether it can fail.
 */

type Run = {
  at: string;
  broken: boolean;
  results: Result[];
  ms: number;
};

const mark = { passed: "✓", failed: "✗", pending: "○" } as const;

function SuiteLine({ result }: { result: Result }) {
  return (
    <li className={`msq-line msq-line--${result.state}`}>
      <span className="msq-mark" aria-hidden="true">
        {mark[result.state]}
      </span>
      <span className="msq-title">{result.title}</span>
      <span className="msq-ms">{result.ms}ms</span>
      {result.message ? <span className="msq-msg">{result.message}</span> : null}
    </li>
  );
}

export function MontageSuite({
  clips,
  track,
  cues,
  settings,
}: {
  clips: Clip[];
  track: Track | null;
  cues: Cue[];
  settings: Settings;
}) {
  const project: Project = useMemo(() => ({ clips, track, cues, settings }), [clips, track, cues, settings]);
  const [run, setRun] = useState<Run | null>(null);
  const [running, setRunning] = useState<"live" | "broken" | null>(null);
  const [copied, setCopied] = useState(false);
  /* the probes are the expensive part (a decode per clip): they are kept until the clips change */
  const cache = useRef(new Map<string, Probe>());
  const cacheKey = useRef("");

  useEffect(() => {
    const key = clips.map((clip) => `${clip.id}:${clip.src}:${clip.start}:${clip.end}`).join("|");
    if (key !== cacheKey.current) {
      cacheKey.current = key;
      cache.current = new Map();
    }
  }, [clips]);

  const openAll = useCallback(async () => {
    const opened = cache.current;
    for (const clip of clips) {
      if (!opened.has(clip.id)) opened.set(clip.id, await probeClip(clip));
    }
    return opened;
  }, [clips]);

  const execute = useCallback(
    async (broken: boolean) => {
      if (running) return;
      const target = broken ? brokenCopy(project) : project;
      setRunning(broken ? "broken" : "live");
      setCopied(false);
      const started = performance.now();
      const collected: Result[] = [];
      const suite = buildSuite(
        target,
        async () => (target === project ? openAll() : new Map(await openAll())),
      );
      setRun({ at: new Date().toLocaleTimeString(), broken, results: [], ms: 0 });
      await suite.run(undefined, (result) => {
        collected.push(result);
        /* every case lands on screen as it finishes, so a slow probe is visible instead of silent */
        setRun({ at: new Date().toLocaleTimeString(), broken, results: [...collected], ms: Math.round(performance.now() - started) });
      });
      setRun({ at: new Date().toLocaleTimeString(), broken, results: collected, ms: Math.round(performance.now() - started) });
      setRunning(null);
    },
    [openAll, project, running],
  );

  /* the suite runs once by itself as soon as there is something to check */
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || running || run || !clips.length) return;
    auto.current = true;
    void execute(false);
  }, [clips.length, execute, run, running]);

  const counts = useMemo(() => {
    const results = run?.results ?? [];
    return {
      passed: results.filter((result) => result.state === "passed").length,
      failed: results.filter((result) => result.state === "failed").length,
      pending: results.filter((result) => result.state === "pending").length,
    };
  }, [run]);

  const copy = async () => {
    if (!run) return;
    const report = {
      when: new Date().toISOString(),
      against: run.broken ? "a broken copy of the edit" : "the edit on screen",
      montage: { clips: clips.length, seconds: Math.round(clips.reduce((sum, clip) => sum + (clip.end - clip.start), 0) * 10) / 10, cues: cues.length, track: track?.name ?? null },
      counts,
      tookMs: run.ms,
      results: run.results.map((result) => ({ full: result.full, state: result.state, ms: result.ms, message: result.message ?? null })),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const groups = useMemo(() => {
    const out: { name: string; results: Result[] }[] = [];
    for (const result of run?.results ?? []) {
      const parts = result.full.split(" › ");
      const name = parts.slice(0, -1).join(" › ");
      const last = out[out.length - 1];
      if (last && last.name === name) last.results.push(result);
      else out.push({ name, results: [result] });
    }
    return out;
  }, [run]);

  return (
    <Reveal as="section" className="rt-section msq">
      <div className="rt-section-head">
        <div>
          <h2>5 · The suite — the edit, tested</h2>
          <p>
            An editor fails in ways the preview cannot show: a cut that asks for seconds the file does not have, a
            subtitle that outlives the picture, two lines on screen at once, music four times longer than the film. None of
            that is visible while scrubbing, and all of it is arithmetic. This panel runs{" "}
            <a href="https://github.com/mochajs/mocha" target="_blank" rel="noreferrer noopener">
              mocha
            </a>
            &apos;s <code>describe</code> / <code>it</code> over the edit on this page — the same vocabulary, a runner of
            our own, running where the clips are.
          </p>
        </div>
      </div>

      <div className="rt-section-body">
        <div className="msq-actions">
          <button type="button" className="rt-btn rt-btn--primary" disabled={Boolean(running) || !clips.length} onClick={() => void execute(false)}>
            {running === "live" ? "Running…" : run && !run.broken ? "Run again" : "Run the suite"}
          </button>
          <button type="button" className="rt-btn rt-btn--ghost msq-danger" disabled={Boolean(running) || !clips.length} onClick={() => void execute(true)}>
            {running === "broken" ? "Running…" : "Show me a failure"}
          </button>
          <button type="button" className="rt-btn rt-btn--ghost" disabled={!run || !run.results.length} onClick={() => void copy()}>
            {copied ? "Copied" : "Copy the report"}
          </button>
        </div>

        {!clips.length ? <p className="msq-empty">Add a clip above and the suite will have something to check.</p> : null}

        {run ? (
          <div className={`msq-console${run.broken ? " msq-console--broken" : ""}`}>
            <div className="msq-console-head">
              <span className="msq-path">
                montage · {run.broken ? "a broken copy (on purpose)" : "the edit on the timeline"} · {run.at}
              </span>
              <span className="msq-took">{run.ms}ms</span>
            </div>
            {groups.map((group) => (
              <div key={group.name + group.results.length} className="msq-group">
                <p className="msq-suite">{group.name}</p>
                <ul className="msq-lines">
                  {group.results.map((result, index) => (
                    <SuiteLine key={`${result.full}-${index}`} result={result} />
                  ))}
                </ul>
              </div>
            ))}
            <motion.p
              className={`msq-sum${counts.failed ? " is-bad" : ""}`}
              initial={{ opacity: 0.4 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
              aria-live="polite"
            >
              <b>{counts.passed} passing</b>
              <span> · </span>
              <b className={counts.failed ? "msq-sum-bad" : ""}>{counts.failed} failing</b>
              <span> · </span>
              <b>{counts.pending} pending</b>
              <span className="msq-sum-ms"> ({run.ms}ms)</span>
            </motion.p>
          </div>
        ) : null}

        <details className="msq-what">
          <summary>What these tests do and do not do</summary>
          <ul>
            <li>
              <b>They read the project, and three of them open the media.</b> The picture block decodes a real frame from the
              first clip (and skips honestly when the frame comes from another origin and cannot be read back), and it
              compares the length written in the timeline with the length the browser reports.
            </li>
            <li>
              <b>They do not check the exported MP4.</b> A test that encodes a film takes a minute and needs the 32 MB
              engine; the export on section 4 is that check, and it is the one that matters.
            </li>
            <li>
              <b>This runner is not the mocha package.</b> It is <code>src/montage-check/runner.ts</code>: describe, it,
              hooks, `this.timeout()`, `this.skip()`, pending cases, a spec reporter. No `only`, no retries, no parallel
              runs, no `--grep` — mocha is a Node program with a file system to walk; a tab has neither.
            </li>
            <li>
              <b>The runner is tested too.</b> The last block of the suite feeds it a case that throws, a case that hangs,
              a case with no body, and a pair of hooks — a reporter that cannot report a failure is a rubber stamp.
            </li>
          </ul>
        </details>
      </div>
    </Reveal>
  );
}
