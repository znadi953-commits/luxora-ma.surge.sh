/* The two illustrations of the tour, drawn in code and alive.
 *
 * The client sent two pictures of these scenes — the isometric studio and the agent network — and one
 * screenshot of a CSS loader, and asked for the first two to be "working, animated, written in code"
 * instead of being image files. So they are: inline SVG, animated with CSS, no script, no external
 * file. The page still paints them with the network off, because there is nothing to fetch.
 *
 * The geometry is computed here, not traced by hand, so a room can change size and the walls still
 * line up with the floor. `iso()` is the whole camera.
 */

const COS30 = Math.sqrt(3) / 2;

/** the only camera in this file: a point in the room's own coordinates, projected isometrically */
function iso(x: number, y: number, z = 0): [number, number] {
  return [(x - y) * COS30, (x + y) * 0.5 - z];
}

const pt = ([x, y]: [number, number]) => `${x.toFixed(1)},${y.toFixed(1)}`;

type Room = { id: string; x: number; y: number; w: number; d: number; h: number; icon: "chat" | "terminal" | "shield" };

const ROOMS: Room[] = [
  { id: "parler", x: 0, y: 0, w: 118, d: 118, h: 64, icon: "chat" },
  { id: "terminal", x: 132, y: 0, w: 118, d: 118, h: 54, icon: "terminal" },
  { id: "verifier", x: 264, y: 0, w: 118, d: 118, h: 64, icon: "shield" },
];

/* One room: floor, the two walls that face the camera, the near edges in neon, and a doorway notch
 * cut into the right-hand wall so the three rooms read as one building rather than three boxes. */
function room(r: Room) {
  const { x, y, w, d, h } = r;
  const floor = [iso(x, y), iso(x + w, y), iso(x + w, y + d), iso(x, y + d)];
  const leftWall = [iso(x, y), iso(x, y + d), iso(x, y + d, h), iso(x, y, h)];
  const rightWall = [iso(x, y), iso(x + w, y), iso(x + w, y, h), iso(x, y, h)];
  // the neon runs along the two edges nearest the reader
  const edge = [iso(x + w, y), iso(x + w, y + d), iso(x, y + d)];
  // the lit rim under the floor, inset, so the base glows like the reference
  const rim = [iso(x + 6, y + 6), iso(x + w - 6, y + 6), iso(x + w - 6, y + d - 6), iso(x + 6, y + d - 6)];
  const centre = iso(x + w / 2, y + d / 2, 0);
  const doorTop = iso(x + w, y + d * 0.55, h * 0.42);
  const doorBottom = iso(x + w, y + d * 0.55, 0);
  const doorTop2 = iso(x + w, y + d * 0.8, h * 0.42);
  const doorBottom2 = iso(x + w, y + d * 0.8, 0);
  return { r, floor, leftWall, rightWall, edge, rim, centre, door: [doorTop, doorBottom, doorBottom2, doorTop2] };
}

const ROOM_SHAPES = ROOMS.map(room);

/* the three icons, drawn in screen space above each floor — upright, like the reference */
function Icon({ kind, x, y }: { kind: Room["icon"]; x: number; y: number }) {
  if (kind === "chat") {
    return (
      <g transform={`translate(${x} ${y})`}>
        <g className="art-icon" data-icon="chat">
        <path
          d="M-15-12h30a6 6 0 0 1 6 6v15a6 6 0 0 1-6 6h-15l-9 8v-8h-6a6 6 0 0 1-6-6v-15a6 6 0 0 1 6-6z"
          className="art-icon-body"
        />
        <circle cx="-7" cy="1" r="1.8" className="art-icon-dot" />
        <circle cx="0" cy="1" r="1.8" className="art-icon-dot" />
        <circle cx="7" cy="1" r="1.8" className="art-icon-dot" />
        </g>
      </g>
    );
  }
  if (kind === "terminal") {
    return (
      <g transform={`translate(${x} ${y})`}>
        <g className="art-icon" data-icon="terminal">
        <rect x="-17" y="-13" width="34" height="26" rx="4" className="art-icon-body" />
        <path d="M-10-4l5 5-5 5" className="art-icon-line" />
        <path d="M-1 6h11" className="art-icon-line" />
        </g>
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="art-icon" data-icon="shield">
        <path d="M0-17l15 6v11c0 11-8 16-15 19-7-3-15-8-15-19v-11z" className="art-icon-body" />
        <path d="M-7 0l5 6 9-11" className="art-icon-line" />
      </g>
    </g>
  );
}

export function RoomsArt({ label }: { label: string }) {
  // the scene's own bounds, grown by a margin so no glow is clipped
  const all = ROOM_SHAPES.flatMap((s) => [...s.floor, ...s.leftWall, ...s.rightWall]);
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const minX = Math.min(...xs) - 30;
  const minY = Math.min(...ys) - 30;
  const w = Math.max(...xs) - minX + 30;
  const h = Math.max(...ys) - minY + 40;
  /* the light path that runs between the rooms: from the first floor, along the row, into the last */
  const path = [iso(28, 96, 2), iso(160, 96, 2), iso(196, 40, 2), iso(320, 40, 2), iso(372, 88, 2)];

  return (
    <svg
      className="art art-rooms"
      viewBox={`${minX.toFixed(0)} ${minY.toFixed(0)} ${w.toFixed(0)} ${h.toFixed(0)}`}
      role="img"
      aria-label={label}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id="art-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#141a16" />
          <stop offset="100%" stopColor="#0a0d0b" />
        </linearGradient>
        <linearGradient id="art-wall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1c241d" />
          <stop offset="100%" stopColor="#0d110e" />
        </linearGradient>
        <linearGradient id="art-path" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#c8f751" stopOpacity="0.25" />
          <stop offset="50%" stopColor="#c8f751" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#c8f751" stopOpacity="0.25" />
        </linearGradient>
      </defs>

      {/* the grid the rooms stand on: faint, and it moves so the scene is never dead */}
      <g className="art-grid" aria-hidden>
        {Array.from({ length: 9 }, (_, i) => {
          const a = iso(i * 50, -40);
          const b = iso(i * 50, 460);
          const c = iso(-40, i * 50);
          const d = iso(460, i * 50);
          return (
            <g key={i}>
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
              <line x1={c[0]} y1={c[1]} x2={d[0]} y2={d[1]} />
            </g>
          );
        })}
      </g>

      {ROOM_SHAPES.map(({ r, floor, leftWall, rightWall, edge, rim, centre, door }) => (
        <g key={r.id} className="art-room">
          <polygon points={floor.map(pt).join(" ")} fill="url(#art-floor)" />
          <polygon points={leftWall.map(pt).join(" ")} fill="url(#art-wall)" className="art-wall-left" />
          <polygon points={rightWall.map(pt).join(" ")} fill="url(#art-wall)" opacity="0.86" className="art-wall-right" />
          {/* the doorway: a darker notch and a lit threshold */}
          <polygon points={door.map(pt).join(" ")} fill="#07090880" />
          <polygon points={rim.map(pt).join(" ")} className="art-rim" />
          <polyline points={edge.map(pt).join(" ")} className="art-edge" />
          <line x1={edge[0][0]} y1={edge[0][1]} x2={edge[1][0]} y2={edge[1][1]} className="art-pulse" />
          {/* the pedestal under each icon */}
          <polygon
            points={[
              iso(r.x + r.w / 2 - 14, r.y + r.d / 2 - 14),
              iso(r.x + r.w / 2 + 14, r.y + r.d / 2 - 14),
              iso(r.x + r.w / 2 + 14, r.y + r.d / 2 + 14),
              iso(r.x + r.w / 2 - 14, r.y + r.d / 2 + 14),
            ]
              .map(pt)
              .join(" ")}
            className="art-plinth"
          />
          <line
            x1={centre[0] - 12}
            y1={centre[1] - 26}
            x2={centre[0] - 12}
            y2={centre[1]}
            className="art-plinth-side"
          />
          <line
            x1={centre[0] + 12}
            y1={centre[1] - 26}
            x2={centre[0] + 12}
            y2={centre[1]}
            className="art-plinth-side"
          />
        </g>
      ))}

      {/* the icons and their plinths last: nothing in front of them can hide them */}
      {ROOM_SHAPES.map(({ r, centre }) => (
        <g key={`icon-${r.id}`}>
          <Icon kind={r.icon} x={centre[0]} y={centre[1] - 34} />
        </g>
      ))}

      <polyline points={path.map(pt).join(" ")} className="art-path" />
      <polyline points={path.map(pt).join(" ")} className="art-path-flow" />
    </svg>
  );
}

/* ── the agents ──────────────────────────────────────────────────────────
   Five wireframe solids and one lit core, joined by edges that carry a pulse. The solids are real
   wireframe icosahedra: an outer hexagon, an inner hexagon turned thirty degrees, and the twelve
   edges that join them. */

type Node = { id: string; x: number; y: number; r: number; core?: boolean };

const NODES: Node[] = [
  { id: "a", x: 132, y: 250, r: 30 },
  { id: "b", x: 246, y: 118, r: 38 },
  { id: "c", x: 402, y: 62, r: 26 },
  { id: "d", x: 528, y: 132, r: 28 },
  { id: "e", x: 322, y: 272, r: 30 },
  { id: "core", x: 438, y: 206, r: 44, core: true },
];

const EDGES: [string, string][] = [
  ["a", "b"],
  ["b", "c"],
  ["c", "d"],
  ["b", "core"],
  ["d", "core"],
  ["a", "e"],
  ["e", "core"],
  ["b", "e"],
];

function solid(node: Node) {
  const outer = Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    return [node.x + Math.cos(angle) * node.r, node.y + Math.sin(angle) * node.r] as [number, number];
  });
  const inner = Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i - Math.PI / 2 + Math.PI / 6;
    return [node.x + Math.cos(angle) * node.r * 0.58, node.y + Math.sin(angle) * node.r * 0.58] as [number, number];
  });
  const edges: [[number, number], [number, number]][] = [];
  for (let i = 0; i < 6; i += 1) {
    edges.push([outer[i]!, outer[(i + 1) % 6]!]); // the rim
    edges.push([outer[i]!, inner[i]!]); // spoke
    edges.push([inner[i]!, inner[(i + 1) % 6]!]); // the inner ring
    edges.push([outer[i]!, inner[(i + 5) % 6]!]); // the second spoke, which makes the faces read as triangles
  }
  return { node, outer, inner, edges };
}

const SOLIDS = NODES.map(solid);
const byId = new Map(NODES.map((node) => [node.id, node]));

export function AgentsArt({ label }: { label: string }) {
  return (
    <svg className="art art-agents" viewBox="0 0 680 360" role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      <defs>
        <radialGradient id="art-halo">
          <stop offset="0%" stopColor="#c8f751" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#c8f751" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#c8f751" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* the boards behind the network: two panels of drawn circuitry, the way the reference has them */}
      <g className="art-board" aria-hidden>
        <rect x="60" y="70" width="190" height="150" rx="6" />
        <path d="M78 200h40v-44h52v-30h44" />
        <path d="M96 92h58v34h48" />
        <circle cx="226" cy="120" r="3" />
        <rect x="330" y="120" width="210" height="160" rx="6" transform="rotate(-6 435 200)" />
        <path d="M356 246h64v-58h74" />
        <path d="M366 152h92v28" />
      </g>

      {/* the edges, drawn twice: a still line and a bright dash that travels along it */}
      <g className="art-edges">
        {EDGES.map(([from, to]) => {
          const a = byId.get(from)!;
          const b = byId.get(to)!;
          return (
            <g key={`${from}-${to}`}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="art-edge-line" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="art-edge-flow" />
            </g>
          );
        })}
      </g>

      {SOLIDS.map(({ node, inner, edges }, index) => (
        <g key={node.id} className={`art-solid${node.core ? " art-solid-core" : ""}`} style={{ ["--i" as string]: index }}>
          {node.core ? <circle cx={node.x} cy={node.y} r={node.r * 2.1} fill="url(#art-halo)" className="art-halo" /> : null}
          {edges.map(([p, q], line) => (
            <line key={line} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className="art-gem-edge" />
          ))}
          {inner.map(([x, y], dot) => (
            <circle key={dot} cx={x} cy={y} r={node.core ? 2.2 : 1.6} className="art-gem-dot" />
          ))}
        </g>
      ))}
    </svg>
  );
}
