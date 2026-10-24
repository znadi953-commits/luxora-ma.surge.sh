"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Difficulty, GameHandle, GameResult, HudState, MapInfo } from "@/game/engine";
import { MAPS, type MapDef, type MapId } from "@/game/maps";
import { WEAPONS, type LoadoutId } from "@/game/weapons";

/* Zin Ops — the screens around the engine.
   Menu with live map previews, HUD, scope, pause and the after-action report.
   Everything is styled from the site tokens so the game still looks like Zin. */

type Phase = "menu" | "loading" | "playing" | "paused" | "dead";

type Best = { overall: number; byMap: Partial<Record<MapId, number>> };

const BEST_KEY = "zin.ops.best";
const LOADOUTS: LoadoutId[] = ["rifle", "smg", "shotgun", "sniper"];

const DIFFICULTIES: { id: Difficulty; label: string; note: string }[] = [
  { id: "recruit", label: "Recruit", note: "Softer enemies" },
  { id: "veteran", label: "Veteran", note: "How it is meant to be played" },
  { id: "elite", label: "Elite", note: "They hit hard and never miss twice" },
];

function readBest(): Best {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return { overall: 0, byMap: {} };
    const parsed = JSON.parse(raw) as Best;
    return { overall: Number(parsed.overall) || 0, byMap: parsed.byMap ?? {} };
  } catch {
    return { overall: 0, byMap: {} };
  }
}

function rankFor(score: number) {
  if (score >= 30000) return "Legend";
  if (score >= 18000) return "Commander";
  if (score >= 11000) return "Captain";
  if (score >= 6500) return "Lieutenant";
  if (score >= 3200) return "Sergeant";
  if (score >= 1400) return "Corporal";
  return "Private";
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/* ── top-down map thumbnail, drawn from the same prop data the engine builds ── */
function MapPreview({ map, active }: { map: MapDef; active: boolean }) {
  const size = map.size + 2;
  return (
    <svg className={`ops-map-preview${active ? " is-active" : ""}`} viewBox={`${-size} ${-size} ${size * 2} ${size * 2}`} aria-hidden="true">
      <rect x={-size} y={-size} width={size * 2} height={size * 2} className="ops-map-floor" />
      <rect x={-size} y={-size} width={size * 2} height={size * 2} className="ops-map-frame" />
      {map.props.map((prop, index) => {
        const rotated = (prop.rot ?? 0) % 180 === 90;
        const width = rotated ? prop.d : prop.w;
        const depth = rotated ? prop.w : prop.d;
        const tall = prop.h > 2.4;
        return (
          <rect
            key={index}
            x={prop.x - width / 2}
            y={prop.z - depth / 2}
            width={width}
            height={depth}
            className={tall ? "ops-map-wall" : "ops-map-cover"}
            rx={0.25}
          />
        );
      })}
      <circle cx={0} cy={0} r={2} className="ops-map-centre" />
    </svg>
  );
}

export function GameClient() {
  const [phase, setPhase] = useState<Phase>("menu");
  const [mapId, setMapId] = useState<MapId>("foundry");
  const [loadout, setLoadout] = useState<LoadoutId>("rifle");
  const [difficulty, setDifficulty] = useState<Difficulty>("veteran");
  const [hud, setHud] = useState<HudState | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const [mapInfo, setMapInfo] = useState<MapInfo | null>(null);
  const [best, setBest] = useState<Best>({ overall: 0, byMap: {} });
  const [record, setRecord] = useState(false);
  const [error, setError] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<GameHandle | null>(null);
  const phaseRef = useRef<Phase>("menu");
  const sessionRef = useRef(0);

  const map = useMemo(() => MAPS.find((entry) => entry.id === mapId) ?? MAPS[0], [mapId]);
  const weapon = WEAPONS[loadout];

  useEffect(() => {
    setBest(readBest());
  }, []);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    handleRef.current?.dispose();
    handleRef.current = null;
    setHud(null);
  }, []);

  const deploy = useCallback(async () => {
    const container = containerRef.current;
    if (!container) return;
    stop();
    setResult(null);
    setRecord(false);
    setError("");
    setPhase("loading");
    const session = sessionRef.current;
    try {
      const { startGame } = await import("@/game/engine");
      if (session !== sessionRef.current) return;
      const handle = startGame(container, {
        map: mapId,
        loadout,
        difficulty,
        onHud: (state) => {
          if (session === sessionRef.current) setHud(state);
        },
        onDeath: (outcome) => {
          if (session !== sessionRef.current) return;
          handleRef.current?.pause();
          setResult(outcome);
          setBest((current) => {
            const previous = Math.max(current.byMap[mapId] ?? 0, current.overall);
            const next: Best = {
              overall: Math.max(current.overall, outcome.score),
              byMap: { ...current.byMap, [mapId]: Math.max(current.byMap[mapId] ?? 0, outcome.score) },
            };
            try {
              window.localStorage.setItem(BEST_KEY, JSON.stringify(next));
            } catch {
              /* private mode — the score just will not persist */
            }
            setRecord(outcome.score > previous);
            return next;
          });
          setPhase("dead");
        },
        onPointerLost: () => {
          if (session === sessionRef.current && phaseRef.current === "playing") setPhase("paused");
        },
        onMap: (info) => {
          if (session === sessionRef.current) setMapInfo(info);
        },
      });
      handleRef.current = handle;
      handle.lockPointer();
      setPhase("playing");
    } catch (caught) {
      console.error(caught);
      setError("The engine could not start — this browser needs WebGL.");
      setPhase("menu");
    }
  }, [difficulty, loadout, mapId, stop]);

  /* Esc pauses; the engine also reports a lost pointer lock */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Escape") return;
      if (phaseRef.current === "playing") {
        handleRef.current?.pause();
        setPhase("paused");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const resume = () => {
    handleRef.current?.resume();
    handleRef.current?.lockPointer();
    setPhase("playing");
  };

  const toMenu = () => {
    stop();
    setPhase("menu");
  };

  const firing = (value: boolean) => handleRef.current?.setFiring(value);
  const aiming = (value: boolean) => handleRef.current?.setAds(value);

  const hpLow = (hud?.hp ?? 100) <= 35;

  return (
    <div className="ops-shell">
      <div className="ops-frame">
        <div className="ops-stage" ref={containerRef} aria-label="Zin Ops game viewport" />

      {(phase === "playing" || phase === "paused") && hud ? (
        <>
          <div className={`ops-hud${hud.damage > 0.08 ? " is-hurt" : ""}${hpLow ? " is-critical" : ""}`}>
            <div className="ops-vignette" style={{ opacity: 0.25 + hud.damage * 0.6 }} />
            <div className="ops-scanlines" />

            {/* radar */}
            <div className="ops-radar">
              <svg viewBox={mapInfo ? `${-mapInfo.size - 1} ${-mapInfo.size - 1} ${(mapInfo.size + 1) * 2} ${(mapInfo.size + 1) * 2}` : "-33 -33 66 66"}>
                <defs>
                  <radialGradient id="ops-radar-fade">
                    <stop offset="55%" stopColor="rgba(209,254,23,0.10)" />
                    <stop offset="100%" stopColor="rgba(209,254,23,0)" />
                  </radialGradient>
                </defs>
                <circle cx={0} cy={0} r={mapInfo ? mapInfo.size + 1 : 33} fill="url(#ops-radar-fade)" />
                {mapInfo?.walls.map((wall, index) => (
                  <rect
                    key={index}
                    x={wall.x1}
                    y={wall.z1}
                    width={Math.max(0.5, wall.x2 - wall.x1)}
                    height={Math.max(0.5, wall.z2 - wall.z1)}
                    className="ops-radar-wall"
                  />
                ))}
                <circle cx={0} cy={0} r={1.4} className="ops-radar-mark" />
                {hud.enemies.map((enemy, index) => (
                  <circle key={index} cx={enemy.x} cy={enemy.z} r={0.95} className="ops-radar-enemy" />
                ))}
                <g transform={`translate(${hud.player.x} ${hud.player.z}) rotate(${(hud.player.a * 180) / Math.PI + 180})`}>
                  <path d="M 0 -2.6 L 1.7 2 L 0 0.9 L -1.7 2 Z" className="ops-radar-player" />
                </g>
              </svg>
              <span className="ops-radar-label">{map.name}</span>
            </div>

            {/* vitals */}
            <div className="ops-vitals">
              <div className="ops-health">
                <div className="ops-health-fill" style={{ width: `${Math.max(0, hud.hp)}%` }} />
                <span className="ops-health-num">{hud.hp}</span>
              </div>
              <div className="ops-vitals-sub">
                <span>WAVE {hud.wave}</span>
                <span className="ops-dot">·</span>
                <span>{hud.waveLeft} LEFT</span>
                {hud.streak >= 3 ? <span className="ops-streak">STREAK ×{hud.streak}</span> : null}
              </div>
            </div>

            {/* compass */}
            <div className="ops-compass">
              <div className="ops-compass-track" style={{ transform: `translateX(calc(-50% + ${-hud.compass * 2}px))` }}>
                {Array.from({ length: 25 }, (_, index) => {
                  const angle = index * 15;
                  const label = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(angle / 45) % 8];
                  return (
                    <span key={angle} className={angle % 45 === 0 ? "is-major" : ""}>
                      {angle % 45 === 0 ? label : "|"}
                    </span>
                  );
                })}
              </div>
              <div className="ops-compass-needle" />
            </div>

            {/* score */}
            <div className="ops-score">
              <strong>{hud.score.toLocaleString()}</strong>
              <span>
                {hud.kills} kills · {hud.headshots} headshots
              </span>
            </div>

            {/* kill feed */}
            <div className="ops-feed">
              {hud.feed.map((line) => (
                <div key={line.id} className={`ops-feed-line${line.head ? " is-head" : ""}`}>
                  {line.text}
                </div>
              ))}
            </div>

            {/* banner */}
            {hud.banner ? <div className="ops-banner">{hud.banner}</div> : null}

            {/* crosshair + hitmarker + damage numbers */}
            <div className="ops-centre">
              <div className="ops-crosshair" style={{ ["--gap" as string]: `${6 + hud.spread * 12}px` }}>
                <span className="ops-ch-top" />
                <span className="ops-ch-right" />
                <span className="ops-ch-bottom" />
                <span className="ops-ch-left" />
                <span className="ops-ch-dot" />
              </div>
              {hud.hitmarker > 0.02 ? <div className="ops-hitmarker" style={{ opacity: hud.hitmarker }} /> : null}
              {hud.popups.map((popup) => (
                <span
                  key={popup.id}
                  className={`ops-popup${popup.head ? " is-head" : ""}`}
                  style={{ left: `${popup.x * 100}%`, top: `${popup.y * 100}%` }}
                >
                  {popup.text}
                </span>
              ))}
            </div>

            {/* scope */}
            {hud.scope ? (
              <div className="ops-scope">
                <div className="ops-scope-ring" />
                <div className="ops-scope-line ops-scope-h" />
                <div className="ops-scope-line ops-scope-v" />
                <div className="ops-scope-mildots" />
              </div>
            ) : null}

            {/* ammo */}
            <div className="ops-ammo">
              <div className="ops-ammo-row">
                <strong>{hud.mag}</strong>
                <span>/ {hud.reserve}</span>
              </div>
              <div className="ops-ammo-meta">
                {hud.reloading ? <span className="ops-reloading">RELOADING</span> : <span>{weapon.name}</span>}
                <span>
                  {weapon.ammoLabel} · {weapon.role}
                </span>
              </div>
            </div>

            <div className="ops-perf">{hud.fps} fps · {map.name}</div>

            {/* phone controls */}
            <div className="ops-touch">
              <button type="button" className="ops-touch-btn is-aim" onTouchStart={() => aiming(true)} onTouchEnd={() => aiming(false)}>
                AIM
              </button>
              <button type="button" className="ops-touch-btn is-fire" onTouchStart={() => firing(true)} onTouchEnd={() => firing(false)}>
                FIRE
              </button>
            </div>
          </div>

          {phase === "paused" ? (
            <div className="ops-overlay ops-overlay-pause">
              <div className="ops-panel ops-panel-sm">
                <p className="ops-eyebrow">Paused</p>
                <h2 className="ops-panel-title">Holding position</h2>
                <p className="ops-panel-note">
                  {map.name} · wave {hud.wave} · {hud.score.toLocaleString()} points
                </p>
                <div className="ops-panel-actions">
                  <button type="button" className="ops-btn ops-btn-primary" onClick={resume}>
                    Resume
                  </button>
                  <button type="button" className="ops-btn" onClick={() => void deploy()}>
                    Restart
                  </button>
                  <button type="button" className="ops-btn ops-btn-ghost" onClick={toMenu}>
                    Loadout &amp; maps
                  </button>
                </div>
                <p className="ops-hint">Esc or click Resume to get back in. The pointer locks to the arena.</p>
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {phase === "loading" ? (
        <div className="ops-overlay ops-overlay-loading">
          <div className="ops-loader">
            <div className="ops-loader-title">
              DEPLOYING TO <strong>{map.name.toUpperCase()}</strong>
            </div>
            <div className="ops-loader-bar">
              <span />
            </div>
            <p className="ops-loader-note">{map.brief}</p>
          </div>
        </div>
      ) : null}

      {phase === "menu" ? (
        <div className="ops-overlay ops-overlay-menu">
          <header className="ops-hero">
            <div>
              <p className="ops-eyebrow">Zin Ops · wave survival</p>
              <h1 className="ops-title">
                ZIN<span>OPS</span>
              </h1>
              <p className="ops-sub">
                A first-person wave shooter that runs in this tab. three.js, procedural maps and weapons, no install,
                no assets to download, nothing to pay for.
              </p>
            </div>
            <div className="ops-hero-stats">
              <div>
                <span>Best score</span>
                <strong>{(best.byMap[map?.id ?? "foundry"] ?? 0).toLocaleString()}</strong>
                <em>on {map?.name}</em>
              </div>
              <div>
                <span>All-time</span>
                <strong>{best.overall.toLocaleString()}</strong>
                <em>{rankFor(best.overall)}</em>
              </div>
            </div>
          </header>

          <div className="ops-menu-grid">
            <section className="ops-col">
              <h3 className="ops-col-title">Map</h3>
              <div className="ops-maps">
                {MAPS.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={`ops-map${entry.id === mapId ? " is-active" : ""}`}
                    onClick={() => setMapId(entry.id)}
                  >
                    <MapPreview map={entry} active={entry.id === mapId} />
                    <span className="ops-map-text">
                      <strong>{entry.name}</strong>
                      <em>
                        {entry.tagline} · {entry.time}
                      </em>
                    </span>
                  </button>
                ))}
              </div>
              <p className="ops-map-brief">{map?.brief}</p>
            </section>

            <section className="ops-col">
              <h3 className="ops-col-title">Loadout</h3>
              <div className="ops-loadouts">
                {LOADOUTS.map((id) => {
                  const entry = WEAPONS[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`ops-loadout${id === loadout ? " is-active" : ""}`}
                      onClick={() => setLoadout(id)}
                    >
                      <span className="ops-loadout-head">
                        <strong>{entry.name}</strong>
                        <em>{entry.role}</em>
                      </span>
                      <span className="ops-loadout-body">{entry.blurb}</span>
                      <span className="ops-loadout-stats">
                        <i style={{ width: `${Math.min(100, entry.damage * 2.2)}%` }} data-label="DMG" />
                        <i style={{ width: `${Math.min(100, (1 / entry.interval) * 4)}%` }} data-label="RATE" />
                        <i style={{ width: `${Math.min(100, entry.falloffEnd * 0.7)}%` }} data-label="RANGE" />
                      </span>
                    </button>
                  );
                })}
              </div>

            </section>
          </div>

          <div className="ops-menu-foot">
            <div className="ops-difficulty">
              {DIFFICULTIES.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={`ops-diff${entry.id === difficulty ? " is-active" : ""}`}
                  onClick={() => setDifficulty(entry.id)}
                  title={entry.note}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <button type="button" className="ops-deploy" onClick={() => void deploy()}>
              Deploy
              <span>
                {map?.name} · {weapon.name} · {DIFFICULTIES.find((entry) => entry.id === difficulty)?.label}
              </span>
            </button>
          </div>
          {error ? <p className="ops-error">{error}</p> : null}

          <footer className="ops-controls">
            {[
              ["WASD", "move"],
              ["Shift", "sprint"],
              ["Ctrl / C", "crouch"],
              ["Space", "jump"],
              ["L-click", "fire"],
              ["R-click", "aim"],
              ["R", "reload"],
              ["Esc", "pause"],
            ].map(([key, action]) => (
              <span key={key}>
                <kbd>{key}</kbd> {action}
              </span>
            ))}
            <span className="ops-controls-touch">On a phone: left thumb moves, right thumb looks, FIRE / AIM buttons.</span>
          </footer>
        </div>
      ) : null}

      {phase === "dead" && result ? (
        <div className="ops-overlay ops-overlay-debrief">
          <div className="ops-panel ops-debrief">
            <div className="ops-debrief-head">
              <div>
                <p className="ops-eyebrow">After action report</p>
                <h2 className="ops-panel-title">Killed in action</h2>
                <p className="ops-panel-note">
                  {map?.name} · {weapon.name} · {DIFFICULTIES.find((entry) => entry.id === difficulty)?.label}
                </p>
              </div>
              <div className="ops-rank">
                <span>{rankFor(result.score)}</span>
                <strong>{result.score.toLocaleString()}</strong>
                <em>{record ? "New personal best" : `Best ${(best.overall ?? 0).toLocaleString()}`}</em>
              </div>
            </div>

            <div className="ops-stats">
              {[
                ["Wave", String(result.wave)],
                ["Kills", String(result.kills)],
                ["Headshots", String(result.headshots)],
                ["Accuracy", `${result.accuracy}%`],
                ["Time", clock(result.seconds)],
                ["Score", result.score.toLocaleString()],
              ].map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>

            <div className="ops-panel-actions">
              <button type="button" className="ops-btn ops-btn-primary" onClick={() => void deploy()}>
                Redeploy
              </button>
              <button type="button" className="ops-btn" onClick={toMenu}>
                Change map or loadout
              </button>
            </div>
            <p className="ops-hint">Tip: reload behind cover, not in the open — they push the moment your magazine clicks.</p>
          </div>
        </div>
      ) : null}
      </div>
    </div>
  );
}
