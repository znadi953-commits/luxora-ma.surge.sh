"use client";

import { useId } from "react";

/* The stage furniture the instrument-panel pages stand on: a dotted terrain with glowing routes, a
 * chrome sphere, and the small pieces of a heads-up display.
 *
 * The map is not a picture of Google Maps and does not pretend to be one. It is a low, wide,
 * slightly-tilted plate with a coarse continent silhouette, a dot matrix over the land, and arcs
 * between a handful of real coordinates — because the pages that use it (live watch, leads) already
 * know real coordinates, and a route drawn between two of them says more in one line than a caption.
 *
 * Everything is deterministic: the dot matrix is generated from a seeded loop, so the server and the
 * browser draw the same plate and there is no hydration difference.
 */

const CONTINENTS: [number, number][][] = [
  /* a deliberately coarse silhouette: enough to recognise the plate, not enough to claim accuracy */
  [[26, 74], [38, 60], [52, 55], [62, 60], [74, 72], [86, 92], [80, 122], [70, 142], [58, 150], [48, 128], [36, 104]],
  [[104, 44], [126, 38], [142, 46], [150, 66], [140, 90], [126, 118], [116, 132], [108, 104], [100, 74]],
  [[152, 34], [186, 26], [224, 30], [258, 42], [286, 56], [300, 76], [286, 96], [252, 106], [214, 100], [182, 88], [160, 62]],
  [[196, 104], [222, 110], [236, 134], [228, 164], [210, 186], [192, 176], [184, 146]],
  [[286, 96], [306, 108], [312, 132], [300, 160], [286, 178], [276, 152], [278, 120]],
  [[150, 20], [176, 16], [184, 34], [160, 40]],
];

function dots(): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let seed = 987654321;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let x = 18; x < 314; x += 6) {
    for (let y = 16; y < 190; y += 6) {
      if (rand() > 0.86) continue;
      const inside = CONTINENTS.some((poly) => pointInPoly(x, y, poly));
      if (inside) out.push({ x, y });
    }
  }
  return out;
}

function pointInPoly(x: number, y: number, poly: [number, number][]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

const PLATE_DOTS = dots();

export type MapPin = { x: number; y: number; label: string; accent?: boolean };
export type MapRoute = { from: [number, number]; to: [number, number]; blue?: boolean };

/** The terrain. Coordinates are on a 332 × 200 plate, so a caller can place a real place honestly. */
export function MapStage({ pins = [], routes = [], className = "" }: { pins?: MapPin[]; routes?: MapRoute[]; className?: string }) {
  const id = useId().replace(/[:]/g, "");
  return (
    <svg className={`vz-map ${className}`} viewBox="0 0 332 200" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id={`fade-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7ce7ff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#7ce7ff" stopOpacity="0.15" />
        </linearGradient>
        <radialGradient id={`haze-${id}`}>
          <stop offset="0%" stopColor="#38b6ff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#38b6ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="166" cy="104" rx="170" ry="104" fill={`url(#haze-${id})`} />
      {CONTINENTS.map((poly, index) => (
        <polygon key={index} className="vz-map-land" points={poly.map(([x, y]) => `${x},${y}`).join(" ")} />
      ))}
      {PLATE_DOTS.map((dot, index) => (
        <circle key={index} className="vz-map-dots" cx={dot.x} cy={dot.y} r={0.62} />
      ))}
      {routes.map((route, index) => {
        const [x1, y1] = route.from;
        const [x2, y2] = route.to;
        const midX = (x1 + x2) / 2;
        const midY = Math.min(y1, y2) - Math.max(14, Math.abs(x2 - x1) * 0.34);
        return (
          <path
            key={index}
            className={`vz-arc${route.blue ? " vz-arc--blue" : ""}`}
            d={`M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`}
            style={{ animationDelay: `${index * -1.4}s` }}
          />
        );
      })}
      {pins.map((pin, index) => (
        <g key={`${pin.label}-${index}`}>
          <circle className="vz-pin-ring" cx={pin.x} cy={pin.y} r={2} style={{ animationDelay: `${index * 0.8}s` }} />
          <circle className="vz-pin" cx={pin.x} cy={pin.y} r={pin.accent ? 2.4 : 1.7} />
          <text className="vz-pin-label" x={pin.x + 5} y={pin.y - 4}>
            {pin.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** The chrome sphere from the audit reference: a mirror ball over a lit grid floor. */
export function ChromeSphere({ size = 220, label }: { size?: number; label?: string }) {
  return (
    <div className="vz-sphere-wrap" style={{ position: "relative", display: "grid", placeItems: "center", padding: "18px 0 26px" }}>
      <div className="vz-sphere" style={{ ["--sphere" as string]: `${size}px` }} role="img" aria-label={label ?? "The instrument"} />
      <div className="vz-sphere-floor" aria-hidden />
    </div>
  );
}

/** A HUD card: the hull, a head with a live dot, and a body. */
export function Hud({
  title,
  right,
  live,
  children,
  className = "",
}: {
  title: string;
  right?: React.ReactNode;
  live?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`vz-hud ${className}`}>
      <div className="vz-hud-head">
        {live ? <i className="vz-dot" aria-hidden /> : null}
        <b>{title}</b>
        {right ? <span className="vz-right">{right}</span> : null}
      </div>
      <div className="vz-hud-body">{children}</div>
    </section>
  );
}

/** One number and its label — the unit the reference screens are built out of. */
export function Stat({ label, value, delta, tone, good }: { label: string; value: React.ReactNode; delta?: string; tone?: "lime" | "amber" | "red"; good?: boolean }) {
  return (
    <div className="vz-stat">
      <span className="vz-stat-label">{label}</span>
      <span className="vz-stat-value" data-tone={tone}>
        {value}
      </span>
      {delta ? (
        <span className="vz-stat-delta" data-good={good === undefined ? undefined : good ? "1" : "0"}>
          {delta}
        </span>
      ) : null}
    </div>
  );
}
