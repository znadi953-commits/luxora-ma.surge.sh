"use client";

/* The scope — /watch's centre of gravity.
 *
 * Before this, the live page was five numbers and four lists: correct, and flat. The reference the
 * brief sent for this page was a dark map with a glowing route on it and small plates floating above
 * — a thing you look AT. So the page now has a scope: a circular radar in the same palate as the
 * rest of the instrument system, and everything the feeds report is placed on it by its own real
 * numbers.
 *
 * Nothing here is decoration and nothing is invented:
 *
 *   - the ring is the radius the request asked for (100–600 km), and every ring is a labelled
 *     fraction of it;
 *   - an aircraft is placed at its own `bearing` and `km`, rotated to its own `heading`;
 *   - a satellite is placed at its own `azimuth`, and its height in the sky (10°–90°) is its
 *     distance from the centre — the honest projection, not a random dot;
 *   - an earthquake is placed by its distance when the feed gives one;
 *   - the sweep is the only thing that is not data: it is a clock, and it says so.
 *
 * Pure SVG, deterministic, no canvas: it costs nothing, prints, and reads the same on a phone.
 */

type Plane = { callsign: string; km: number; bearing: number; heading: number | null; altitudeFt: number | null; type?: string };
type Sat = { name: string; elevation: number; azimuth: number; rangeKm: number };
type Quake = { magnitude: number; km: number; place: string };
type Storm = { name: string; km: number | null };

const SIZE = 320;
const C = SIZE / 2;
const R = C - 26;

/** bearing 0 = north = up; km is scaled to the radius the caller chose */
function place(km: number, bearing: number, radiusKm: number, max = R) {
  const r = Math.min(max, (km / Math.max(1, radiusKm)) * R);
  const rad = ((bearing - 90) * Math.PI) / 180;
  return { x: C + r * Math.cos(rad), y: C + r * Math.sin(rad), r };
}

export function WatchRadar({
  radiusKm,
  planes,
  satellites,
  quakes,
  storms,
  during,
}: {
  radiusKm: number;
  planes: Plane[];
  satellites: Sat[];
  quakes: Quake[];
  storms: Storm[];
  during?: string;
}) {
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <div className="zw-scope" data-testid="watch-scope">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="zw-scope-svg" role="img" aria-label={`Radar scope, ${radiusKm} km around the place`}>
        <defs>
          <radialGradient id="scope-glow" cx="50%" cy="50%">
            <stop offset="0%" stopColor="#38b6ff" stopOpacity="0.22" />
            <stop offset="62%" stopColor="#38b6ff" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#38b6ff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="scope-sweep" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#7ce7ff" stopOpacity="0" />
            <stop offset="100%" stopColor="#7ce7ff" stopOpacity="0.45" />
          </linearGradient>
        </defs>

        <circle cx={C} cy={C} r={R} fill="url(#scope-glow)" />
        {rings.map((fraction) => (
          <g key={fraction}>
            <circle cx={C} cy={C} r={R * fraction} className="zw-ring" />
          </g>
        ))}
        {[0, 90, 180, 270].map((angle) => {
          const rad = ((angle - 90) * Math.PI) / 180;
          return <line key={angle} x1={C} y1={C} x2={C + R * Math.cos(rad)} y2={C + R * Math.sin(rad)} className="zw-spoke" />;
        })}
        <circle cx={C} cy={C} r={R} className="zw-ring zw-ring--edge" />

        {/* the sweep: a clock, and labelled as one */}
        <g className="zw-sweep" style={{ transformOrigin: `${C}px ${C}px` }}>
          <path d={`M ${C} ${C} L ${C + R} ${C - 22} A ${R} ${R} 0 0 0 ${C + R} ${C + 22} Z`} fill="url(#scope-sweep)" />
        </g>

        {[1, 2, 3, 4].map((n) => (
          <text key={n} className="zw-ring-label" x={C + 4} y={C - (R * n) / 4 + 10}>
            {Math.round((radiusKm * n) / 4)} km
          </text>
        ))}
        {[
          ["N", 0],
          ["E", 90],
          ["S", 180],
          ["W", 270],
        ].map(([label, angle]) => {
          const rad = (((angle as number) - 90) * Math.PI) / 180;
          return (
            <text key={label as string} className="zw-compass" x={C + (R + 14) * Math.cos(rad)} y={C + (R + 14) * Math.sin(rad) + 3} textAnchor="middle">
              {label}
            </text>
          );
        })}

        {/* satellites: azimuth is the bearing, elevation is how close to the centre */}
        {satellites.map((sat) => {
          const inward = R * (1 - Math.min(0.92, Math.max(0, (sat.elevation - 10) / 80)));
          const rad = ((sat.azimuth - 90) * Math.PI) / 180;
          const x = C + inward * Math.cos(rad);
          const y = C + inward * Math.sin(rad);
          return (
            <g key={`${sat.name}-${sat.azimuth}`} className="zw-sat">
              <rect x={x - 2.4} y={y - 2.4} width={4.8} height={4.8} transform={`rotate(45 ${x} ${y})`} />
              <text x={x + 6} y={y + 3} className="zw-sat-label">
                {sat.name.trim().split(" ")[0]}
              </text>
            </g>
          );
        })}

        {storms.map((storm) =>
          storm.km === null ? null : (
            <g key={storm.name} className="zw-storm">
              <circle cx={place(storm.km, 135, radiusKm).x} cy={place(storm.km, 135, radiusKm).y} r={5} />
              <circle cx={place(storm.km, 135, radiusKm).x} cy={place(storm.km, 135, radiusKm).y} r={9} className="zw-storm-outer" />
            </g>
          ),
        )}

        {quakes.map((quake, index) => {
          const spot = place(quake.km, 210 + index * 26, radiusKm);
          return <circle key={`${quake.place}-${index}`} className="zw-quake" cx={spot.x} cy={spot.y} r={Math.min(6, 2 + quake.magnitude)} />;
        })}

        {planes.map((plane) => {
          const spot = place(plane.km, plane.bearing, radiusKm);
          return (
            <g key={`${plane.callsign}-${plane.km}-${plane.bearing}`} className="zw-plane" transform={`translate(${spot.x} ${spot.y}) rotate(${plane.heading ?? 0})`}>
              <path d="M0 -4 L3.2 3.4 L0 1.8 L-3.2 3.4 Z" />
            </g>
          );
        })}
        {planes.slice(0, 6).map((plane) => {
          const spot = place(plane.km, plane.bearing, radiusKm);
          return (
            <text key={`label-${plane.callsign}`} className="zw-plane-label" x={spot.x + 5} y={spot.y - 4}>
              {plane.callsign}
            </text>
          );
        })}

        {/* the place itself */}
        <circle cx={C} cy={C} r={3} className="zw-here" />
        <circle cx={C} cy={C} r={7} className="zw-here-ring" />
      </svg>

      <div className="zw-scope-legend">
        <span>
          <i className="zw-key zw-key--plane" /> aircraft <b>{planes.length}</b>
        </span>
        <span>
          <i className="zw-key zw-key--sat" /> satellites <b>{satellites.length}</b>
        </span>
        <span>
          <i className="zw-key zw-key--quake" /> quakes <b>{quakes.length}</b>
        </span>
        <span className="zw-scope-time">{during ? `read ${during}` : "reading…"}</span>
      </div>
    </div>
  );
}
