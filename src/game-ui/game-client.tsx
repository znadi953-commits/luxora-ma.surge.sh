"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { Icons } from "@/app-shell/icons";
import type { GameHandle, GameResult, HudState } from "@/game/engine";

/* Zin Ops — the shell around the three.js engine: menus, HUD, minimap, phone controls.
   The engine is imported lazily so no visitor downloads the 3D code until they press Deploy. */

type Phase = "menu" | "loading" | "playing" | "paused" | "dead";

const EMPTY: HudState = {
  hp: 100,
  mag: 30,
  reserve: 120,
  wave: 0,
  score: 0,
  kills: 0,
  alive: 0,
  reloading: false,
  ads: false,
  spread: 1,
  hitmarker: 0,
  damage: 0,
  banner: "",
  feed: [],
  player: { x: 0, z: 0, a: 0 },
  enemies: [],
  fps: 60,
};

const CONTROLS: { keys: string; what: string }[] = [
  { keys: "W A S D", what: "move" },
  { keys: "Mouse", what: "look and aim" },
  { keys: "Left click", what: "fire (hold for automatic)" },
  { keys: "Right click", what: "aim down sight" },
  { keys: "Shift", what: "sprint" },
  { keys: "Ctrl / C", what: "crouch" },
  { keys: "Space", what: "jump" },
  { keys: "R", what: "reload" },
  { keys: "Esc", what: "pause" },
];

export function GameClient() {
  const [phase, setPhase] = useState<Phase>("menu");
  const [hud, setHud] = useState<HudState>(EMPTY);
  const [result, setResult] = useState<GameResult | null>(null);
  const [touch, setTouch] = useState(false);
  const [best, setBest] = useState<{ score: number; wave: number } | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const handle = useRef<GameHandle | null>(null);
  const phaseRef = useRef<Phase>("menu");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    try {
      const stored = window.localStorage.getItem("zin.ops.best");
      if (stored) setBest(JSON.parse(stored) as { score: number; wave: number });
    } catch {
      /* storage blocked — no best score, no problem */
    }
    return () => {
      handle.current?.dispose();
      handle.current = null;
    };
  }, []);

  const deploy = useCallback(async () => {
    if (!container.current) return;
    handle.current?.dispose();
    handle.current = null;
    setPhase("loading");
    setResult(null);
    setHud(EMPTY);
    try {
      const { startGame } = await import("@/game/engine");
      if (!container.current) return;
      handle.current = startGame(container.current, {
        onHud: setHud,
        onDeath: (outcome) => {
          setResult(outcome);
          setPhase("dead");
          setBest((previous) => {
            const next = !previous || outcome.score > previous.score ? { score: outcome.score, wave: outcome.wave } : previous;
            try {
              window.localStorage.setItem("zin.ops.best", JSON.stringify(next));
            } catch {
              /* ignore */
            }
            return next;
          });
        },
        onPointerLost: () => {
          if (phaseRef.current !== "playing") return;
          handle.current?.pause();
          setPhase("paused");
        },
      });
      handle.current.lockPointer();
      setPhase("playing");
    } catch (error) {
      console.error(error);
      setPhase("menu");
    }
  }, []);

  const resume = useCallback(() => {
    handle.current?.resume();
    handle.current?.lockPointer();
    setPhase("playing");
  }, []);

  const quit = useCallback(() => {
    handle.current?.dispose();
    handle.current = null;
    setPhase("menu");
    setHud(EMPTY);
  }, []);

  const healthColor = hud.hp > 60 ? "#d1fe17" : hud.hp > 30 ? "#febc2e" : "#ff5b5b";

  return (
    <main className="ops-page">
      <header className="ops-head">
        <div>
          <h1 className="zn-h1" style={{ marginBottom: 4 }}>
            Zin Ops
          </h1>
          <p className="zn-sub" style={{ margin: 0 }}>
            A 3D wave shooter that runs in your browser — <strong>three.js</strong>, our arena, our weapon, our AI. Free, no install, nothing to download but the page.
          </p>
        </div>
        <div className="ops-head-side">
          <span className="zn-badge zn-badge-accent">Free</span>
          <span className="zn-badge">{best ? `Best ${best.score.toLocaleString("en-US")}` : "Wave shooter"}</span>
          <Link className="zn-btn zn-btn-ghost zn-btn-sm" href="/rea">
            <Icons.chip /> RE lab
          </Link>
        </div>
      </header>

      <div className="ops-stage" ref={container}>
        {phase === "playing" || phase === "paused" || phase === "dead" ? (
          <>
            <div className="ops-hud">
              <div className="ops-hud-tl">
                <div className="ops-health">
                  <div className="ops-health-bar">
                    <i style={{ width: `${hud.hp}%`, background: healthColor }} />
                  </div>
                  <div className="ops-health-row">
                    <strong>{hud.hp}</strong>
                    <span>HP</span>
                  </div>
                </div>
                <div className="ops-meta">
                  <span>
                    WAVE <b>{hud.wave || 1}</b>
                  </span>
                  <span>
                    HOSTILES <b>{hud.alive}</b>
                  </span>
                </div>
              </div>

              <div className="ops-hud-tr">
                <div className="ops-map" aria-hidden>
                  <svg viewBox="-34 -34 68 68">
                    <rect x="-33" y="-33" width="66" height="66" className="ops-map-floor" />
                    <circle cx="0" cy="0" r="1.6" className="ops-map-beacon" />
                    {hud.enemies.map((enemy, index) => (
                      <circle key={index} cx={enemy.x} cy={enemy.z} r="1.5" className="ops-map-enemy" />
                    ))}
                    <g transform={`translate(${hud.player.x} ${hud.player.z}) rotate(${(-hud.player.a * 180) / Math.PI})`}>
                      <path d="M0 -3.4 L2.2 2.6 L0 1.4 L-2.2 2.6 Z" className="ops-map-player" />
                    </g>
                  </svg>
                </div>
                <div className="ops-score">
                  <strong>{hud.score.toLocaleString("en-US")}</strong>
                  <span>SCORE · {hud.kills} kills</span>
                </div>
              </div>

              <div className="ops-feed">
                {hud.feed.map((item) => (
                  <div key={item.id} className={item.head ? "is-head" : ""}>
                    {item.text}
                  </div>
                ))}
              </div>

              <div className="ops-banner">{hud.banner}</div>

              <div className={`ops-cross ${hud.ads ? "is-ads" : ""}`} data-hit={hud.hitmarker > 0.35 ? "1" : "0"}>
                <i />
                <i />
                <i />
                <i />
              </div>

              <div className="ops-hud-br">
                <div className="ops-ammo">
                  <strong>{hud.mag}</strong>
                  <span>/ {hud.reserve}</span>
                </div>
                <div className="ops-ammo-note">{hud.reloading ? "RELOADING…" : hud.mag <= 5 ? "PRESS R" : "5.56 · AUTO"}</div>
              </div>
            </div>

            <div className="ops-vignette" style={{ opacity: hud.damage * 0.85 }} />

            {touch ? (
              <div className="ops-touch">
                <button
                  type="button"
                  className="ops-touch-btn is-fire"
                  onTouchStart={() => handle.current?.setFiring(true)}
                  onTouchEnd={() => handle.current?.setFiring(false)}
                  onMouseDown={() => handle.current?.setFiring(true)}
                  onMouseUp={() => handle.current?.setFiring(false)}
                >
                  FIRE
                </button>
                <button
                  type="button"
                  className="ops-touch-btn is-ads"
                  onTouchStart={() => handle.current?.setAds(true)}
                  onTouchEnd={() => handle.current?.setAds(false)}
                >
                  AIM
                </button>
              </div>
            ) : null}
          </>
        ) : null}

        {phase === "menu" || phase === "loading" ? (
          <div className="ops-menu">
            <span className="ops-menu-tag">Operation · Zin Arena</span>
            <h2>
              ZIN <em>OPS</em>
            </h2>
            <p>
              Endless waves in a concrete arena. Hold the line, use the crates, aim for the head. Every tenth wave is faster, and every hostile hits harder.
            </p>
            <div className="ops-menu-controls">
              {CONTROLS.map((control) => (
                <div key={control.keys}>
                  <kbd>{control.keys}</kbd>
                  <span>{control.what}</span>
                </div>
              ))}
            </div>
            <div className="ops-menu-actions">
              <button type="button" className="zn-btn zn-btn-primary ops-play" onClick={deploy} disabled={phase === "loading"}>
                {phase === "loading" ? "Loading the arena…" : "Deploy"}
              </button>
              {best ? <span className="ops-best">Best: {best.score.toLocaleString("en-US")} · wave {best.wave}</span> : null}
            </div>
            {touch ? <p className="ops-hint">On a phone: drag the left half to move, the right half to look, FIRE and AIM on the right.</p> : <p className="ops-hint">Click Deploy, then the mouse is captured — press Esc to pause.</p>}
          </div>
        ) : null}

        {phase === "paused" ? (
          <div className="ops-menu is-overlay">
            <span className="ops-menu-tag">Paused</span>
            <h2>HOLD</h2>
            <p>Wave {hud.wave} · score {hud.score.toLocaleString("en-US")} · {hud.kills} kills.</p>
            <div className="ops-menu-actions">
              <button type="button" className="zn-btn zn-btn-primary" onClick={resume}>
                Resume
              </button>
              <button type="button" className="zn-btn zn-btn-ghost" onClick={quit}>
                Leave
              </button>
            </div>
          </div>
        ) : null}

        {phase === "dead" && result ? (
          <div className="ops-menu is-overlay">
            <span className="ops-menu-tag">You are down</span>
            <h2>DEBRIEF</h2>
            <div className="ops-result">
              <div>
                <strong>{result.score.toLocaleString("en-US")}</strong>
                <span>score</span>
              </div>
              <div>
                <strong>{result.wave}</strong>
                <span>wave</span>
              </div>
              <div>
                <strong>{result.kills}</strong>
                <span>kills</span>
              </div>
              <div>
                <strong>{result.accuracy}%</strong>
                <span>accuracy</span>
              </div>
              <div>
                <strong>{Math.floor(result.seconds / 60)}:{String(result.seconds % 60).padStart(2, "0")}</strong>
                <span>time</span>
              </div>
            </div>
            <div className="ops-menu-actions">
              <button type="button" className="zn-btn zn-btn-primary" onClick={deploy}>
                Redeploy
              </button>
              <button type="button" className="zn-btn zn-btn-ghost" onClick={quit}>
                Leave
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="ops-foot">
        <div>
          <strong>How it is built</strong>
          <p>
            three.js in the browser, all geometry generated in code — no asset packs, no textures to download, no server work per shot. Sound is synthesised with the Web Audio API. The whole game
            costs nothing to serve: your machine does the rendering.
          </p>
        </div>
        <div>
          <strong>Want to pull it apart?</strong>
          <p>
            The RE lab next door analyses files — and the same discipline applies here: open DevTools → Sources, the arena, the AI and the weapon are all readable TypeScript.
          </p>
        </div>
      </div>
    </main>
  );
}
