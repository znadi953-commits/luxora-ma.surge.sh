"use client";

/* The territory plate under the leads console.
 *
 * The reference screen (a dark "sales territory map") draws a world plate with a handful of pins,
 * dashed lime arcs and a floating label the size of a fingertip. We cannot use its map, and we do
 * not want a world map anyway: the leads search returns a city, so a world plate would put every
 * pin on one pixel. Instead the plate fits itself to the real coordinates of the results — the
 * grid is real latitude/longitude, the pins are the businesses, and the arcs join the ones closest
 * to each other, which is the same picture the reference draws, one zoom level honest.
 *
 * With no coordinates yet it falls back to a wide plate with the searched city in the middle, so
 * the console never shows an empty hole while it is thinking.
 */

export type LeadPin = {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  category?: string;
  noSite?: boolean;
  rating?: number | null;
};

const W = 660;
const H = 430;

type Box = { minLat: number; maxLat: number; minLng: number; maxLng: number };

function boxOf(points: { lat: number; lng: number }[]): Box {
  if (!points.length) return { minLat: 33.45, maxLat: 33.68, minLng: -7.72, maxLng: -7.5 };
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const point of points) {
    minLat = Math.min(minLat, point.lat);
    maxLat = Math.max(maxLat, point.lat);
    minLng = Math.min(minLng, point.lng);
    maxLng = Math.max(maxLng, point.lng);
  }
  /* a single business has no extent: open a small window around it (~1 km) */
  const span = Math.max(maxLat - minLat, maxLng - minLng);
  const pad = Math.max(span * 0.22, 0.004);
  return { minLat: minLat - pad, maxLat: maxLat + pad, minLng: minLng - pad * 1.6, maxLng: maxLng + pad * 1.6 };
}

function lab(lat: number, lng: number, box: Box) {
  const x = ((lng - box.minLng) / Math.max(1e-9, box.maxLng - box.minLng)) * W;
  /* latitude grows north, the screen grows down */
  const y = H - ((lat - box.minLat) / Math.max(1e-9, box.maxLat - box.minLat)) * H;
  return { x: Math.max(10, Math.min(W - 10, x)), y: Math.max(14, Math.min(H - 14, y)) };
}

function coord(value: number, kind: "lat" | "lng") {
  const hemi = kind === "lat" ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  return `${Math.abs(value).toFixed(3)}° ${hemi}`;
}

export function LeadsMap({
  pins,
  city,
  selected,
  onSelect,
}: {
  pins: LeadPin[];
  city: string;
  selected?: string | null;
  onSelect?: (id: string) => void;
}) {
  const located = pins.filter((pin): pin is LeadPin & { lat: number; lng: number } => pin.lat !== null && pin.lng !== null);
  const box = boxOf(located);
  const placed = located.map((pin) => ({ pin, ...lab(pin.lat, pin.lng, box) }));

  /* the four businesses nearest the first pin get a route: short, honest, and enough to read */
  const routes: { from: { x: number; y: number }; to: { x: number; y: number } }[] = [];
  const hub = placed[0];
  if (hub) {
    const near = placed
      .slice(1)
      .map((point) => ({ point, dist: Math.hypot(point.x - hub.x, point.y - hub.y) }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 4);
    for (const { point } of near) routes.push({ from: hub, to: point });
  }

  const labelEvery = placed.length > 9 ? 3 : 1;

  return (
    <div className="ld-plate">
      <svg className="ld-plate-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={located.length ? `${located.length} businesses plotted around ${city}` : `Map of ${city}`}>
        <defs>
          <radialGradient id="ld-haze" cx="50%" cy="46%" r="62%">
            <stop offset="0%" stopColor="#2b8f68" stopOpacity="0.20" />
            <stop offset="100%" stopColor="#2b8f68" stopOpacity="0" />
          </radialGradient>
          <pattern id="ld-grid" width="66" height="66" patternUnits="userSpaceOnUse">
            <path d="M 66 0 L 0 0 0 66" fill="none" stroke="rgba(255,255,255,0.055)" strokeWidth="1" />
          </pattern>
        </defs>

        <rect width={W} height={H} fill="url(#ld-grid)" />
        <ellipse cx={W / 2} cy={H / 2} rx={W * 0.52} ry={H * 0.56} fill="url(#ld-haze)" />

        {/* the fine graticule: 1/12th steps of the fitted window */}
        {Array.from({ length: 11 }, (_, index) => {
          const x = (W / 12) * (index + 1);
          const y = (H / 12) * (index + 1);
          return (
            <g key={`g${index}`} className="ld-grat">
              <line x1={x} y1={0} x2={x} y2={H} />
              <line x1={0} y1={y} x2={W} y2={y} />
            </g>
          );
        })}

        {/* the corners of the window, written the way a surveyor would */}
        <text className="ld-coord" x={10} y={18}>
          {coord(box.maxLat, "lat")} · {coord(box.minLng, "lng")}
        </text>
        <text className="ld-coord" x={W - 10} y={H - 10} textAnchor="end">
          {coord(box.minLat, "lat")} · {coord(box.maxLng, "lng")}
        </text>
        <text className="ld-coord" x={10} y={H - 10}>
          ≈ {Math.round(Math.hypot((box.maxLat - box.minLat) * 111, (box.maxLng - box.minLng) * 92))} km across
        </text>

        {!located.length ? (
          <g>
            <circle className="ld-ghost-ring" cx={W / 2} cy={H / 2} r={54} />
            <circle className="ld-ghost-ring" cx={W / 2} cy={H / 2} r={110} style={{ animationDelay: "-1.6s" }} />
            <circle className="ld-ghost-dot" cx={W / 2} cy={H / 2} r={4} />
            <text className="ld-ghost-label" x={W / 2} y={H / 2 + 76} textAnchor="middle">
              {city || "a city"}
            </text>
          </g>
        ) : null}

        {routes.map((route, index) => {
          const midX = (route.from.x + route.to.x) / 2;
          const midY = Math.min(route.from.y, route.to.y) - Math.max(26, Math.abs(route.to.x - route.from.x) * 0.42);
          return (
            <path
              key={`r${index}`}
              className="ld-route"
              d={`M ${route.from.x} ${route.from.y} Q ${midX} ${midY} ${route.to.x} ${route.to.y}`}
              style={{ animationDelay: `${index * -1.1}s` }}
            />
          );
        })}

        {placed.map(({ pin, x, y }, index) => {
          const active = selected === pin.id;
          return (
            <g
              key={pin.id}
              className="ld-pin-group"
              data-active={active ? "1" : "0"}
              data-prospect={pin.noSite ? "1" : "0"}
              onClick={() => onSelect?.(pin.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect?.(pin.id);
                }
              }}
            >
              <title>{pin.name}</title>
              <circle className="ld-pin-halo" cx={x} cy={y} r={active ? 16 : 10} />
              <circle className="ld-pin-dot" cx={x} cy={y} r={active ? 5 : 3.6} />
              {(active || index % labelEvery === 0) && (
                <g className="ld-pin-chip" transform={`translate(${x + 11} ${y - 9})`}>
                  <rect width={Math.min(190, 13 + pin.name.length * 6.1)} height={20} rx={10} />
                  <text x={9} y={13.6}>
                    {pin.name.length > 26 ? `${pin.name.slice(0, 25)}…` : pin.name}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      <div className="ld-plate-legend">
        <span className="ld-leg">
          <i className="ld-leg-dot ld-leg-dot--prospect" /> no website
        </span>
        <span className="ld-leg">
          <i className="ld-leg-dot" /> has a website
        </span>
        <span className="ld-leg ld-leg--arc">route = nearest neighbours</span>
      </div>
    </div>
  );
}
