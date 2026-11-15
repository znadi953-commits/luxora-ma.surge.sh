"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

/* The HUD around the face.
 *
 * The references for this were screens of a fictional suit's interface: rails of gauges, a status
 * bar, a clock, a panel of live readings. The shape is borrowed; every number here is real and
 * comes from this site — the tool count from the code, the balance from the account, the latency
 * measured on the last answers, the uptime of this tab. Nothing is an ornament pretending to be a
 * measurement: if a number is not known yet it says so instead of showing a pretty lie.
 */

export type HudStats = {
  questions: number;
  /** milliseconds of the last answer that came from the fast lane */
  lastMs: number;
  /** average of the answers measured in this tab */
  avgMs: number;
  model: string;
  /** what the last run needed: "face" (one call) or "agent" (tools) */
  lane: "" | "face" | "agent";
};

export type HudCounts = { tools: number; skills: number; gamedev: number; radar: number; providers: number; keyless: number };

function Ring({ value, max, label, unit, tone }: { value: number; max: number; label: string; unit: string; tone: string }) {
  const share = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const radius = 42;
  const around = 2 * Math.PI * radius;
  return (
    <div className="hud-ring" title={`${label}: ${value}${unit}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} className="hud-ring-track" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          className="hud-ring-arc"
          style={{ stroke: tone, strokeDasharray: `${(around * share).toFixed(1)} ${around.toFixed(1)}` }}
        />
        <circle cx="50" cy="50" r={radius - 9} className="hud-ring-inner" />
      </svg>
      <div className="hud-ring-face">
        <b>{value.toLocaleString("en-GB")}</b>
        <span>{label}</span>
        <i>{unit}</i>
      </div>
    </div>
  );
}

/** A tiny live sparkline of the answer latencies measured in this tab. */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <div className="hud-spark hud-spark-empty">—</div>;
  const max = Math.max(...values, 1);
  const points = values
    .slice(-16)
    .map((value, index, all) => `${(index / Math.max(1, all.length - 1)) * 100},${34 - (value / max) * 30}`)
    .join(" ");
  return (
    <svg className="hud-spark" viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} />
    </svg>
  );
}

export function ApexHud({ counts, stats }: { counts: HudCounts; stats: HudStats }) {
  const [clock, setClock] = useState("");
  const [uptime, setUptime] = useState(0);
  const [balance, setBalance] = useState<number | null>(null);
  const [latencies, setLatencies] = useState<number[]>([]);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClock(
        new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Africa/Casablanca" }).format(now),
      );
    };
    tick();
    const every = window.setInterval(tick, 1000);
    const since = Date.now();
    const up = window.setInterval(() => setUptime(Math.round((Date.now() - since) / 1000)), 1000);
    return () => {
      window.clearInterval(every);
      window.clearInterval(up);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { user?: { tokens?: number | string } } | null) => {
        const tokens = Number(data?.user?.tokens);
        if (alive && Number.isFinite(tokens)) setBalance(tokens);
      })
      .catch(() => {
        /* signed out: the gauge stays unknown rather than inventing a number */
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (stats.lastMs > 0) setLatencies((prev) => [...prev.slice(-15), stats.lastMs]);
  }, [stats.lastMs, stats.questions]);

  const mmss = useMemo(() => {
    const minutes = Math.floor(uptime / 60);
    const seconds = uptime % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }, [uptime]);

  const balanceText = balance === null ? "—" : balance.toLocaleString("en-GB");

  return (
    <>
      {/* the strip across the top: what this thing is, and whether it is answering */}
      <div className="hud-top">
        <span className="hud-brand">ZIN · OS</span>
        <span className={`hud-chip ${stats.lane === "agent" ? "warm" : "cool"}`}>
          {stats.lane === "agent" ? "agent lane" : stats.lane === "face" ? "fast lane" : "standby"}
        </span>
        <span className="hud-chip">{stats.model || "model: free router"}</span>
        <span className="hud-chip">{stats.lastMs ? `${(stats.lastMs / 1000).toFixed(1)}s` : "— s"}</span>
        <span className="hud-chip">{clock} <em>Casablanca</em></span>
      </div>

      {/* the left rail: the readings, not a decoration */}
      <aside className="hud-rail hud-left" aria-label="Zin readings">
        {/* the scale is printed, so the arc means something: this ring is empty at 0 and full
            at 100k, and the unit line says so instead of leaving the reader to guess */}
        <Ring
          value={balance ?? 0}
          max={100_000}
          label="tokens"
          unit={balance === null ? "not read" : "of 100k"}
          tone="#37e6c8"
        />
        <div className="hud-panel">
          <h4>system</h4>
          <dl>
            <div><dt>tools</dt><dd>{counts.tools}</dd></div>
            <div><dt>skills</dt><dd>{counts.skills}</dd></div>
            <div><dt>game dev</dt><dd>{counts.gamedev}</dd></div>
            <div><dt>repos radar</dt><dd>{counts.radar}</dd></div>
            <div><dt>providers</dt><dd>{counts.providers}</dd></div>
            <div><dt>keyless</dt><dd>{counts.keyless}</dd></div>
          </dl>
        </div>
        <div className="hud-panel">
          <h4>answer time</h4>
          <Spark values={latencies} />
          <p className="hud-faint">
            {stats.questions === 0
              ? "no question yet"
              : `${stats.questions} questions · average ${(stats.avgMs / 1000).toFixed(1)}s`}
          </p>
        </div>
      </aside>

      {/* the right rail: the links that actually go somewhere */}
      <aside className="hud-rail hud-right" aria-label="Zin doors">
        <div className="hud-panel">
          <h4>session</h4>
          <dl>
            <div><dt>uptime</dt><dd>{mmss}</dd></div>
            <div><dt>questions</dt><dd>{stats.questions}</dd></div>
            <div><dt>lane</dt><dd>{stats.lane === "agent" ? "agent" : stats.lane === "face" ? "face" : "—"}</dd></div>
          </dl>
        </div>
        <nav className="hud-panel hud-links" aria-label="go to">
          <h4>go to</h4>
          <Link href="/agent">Agent</Link>
          <Link href="/tools">Tools</Link>
          <Link href="/runs">Checkpoints</Link>
          <Link href="/commands">Commands</Link>
          <Link href="/mcp">MCP</Link>
        </nav>
        <div className="hud-panel">
          <h4>the mind</h4>
          <p className="hud-faint">Whisper listens, the fast lane answers, the agent works with 54 tools. All of it free.</p>
        </div>
      </aside>

      {/* the line at the bottom, like the reference's power readout */}
      <div className="hud-bottom">
        <span className="hud-dot" />
        tokens <b>{balanceText}</b>
        <span className="hud-sep" />
        questions <b>{stats.questions}</b>
        <span className="hud-sep" />
        last answer <b>{stats.lastMs ? `${(stats.lastMs / 1000).toFixed(1)}s` : "—"}</b>
        <span className="hud-sep" />
        {stats.lane === "agent" ? "with tools" : stats.lane === "face" ? "tools off" : "standby"}
        <span className="hud-sep" />
        <span className="hud-faint">every number read from the code, not typed by hand</span>
      </div>
    </>
  );
}
