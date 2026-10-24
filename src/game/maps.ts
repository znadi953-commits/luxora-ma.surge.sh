/* Zin Ops — the maps.
   Three hand-laid arenas. Every prop is a box in code: no scenes to load, nothing to buy.
   Layouts are deterministic (fixed seeds) so you can learn the angles, exactly like a real
   shooter — the cover never moves between matches. */

export type MapId = "foundry" | "dunes" | "depot";

export type PropKind = "crate" | "container" | "wall" | "lowwall" | "barrier" | "sandbag" | "barrel" | "rack" | "tower" | "pillar" | "pallet";

export type Prop = {
  kind: PropKind;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot?: number; // degrees, multiples of 90
};

export type LampSpec = { x: number; z: number; y: number; color: string; intensity: number; range: number };

export type MapDef = {
  id: MapId;
  name: string;
  tagline: string;
  brief: string;
  time: string;
  size: number;
  accent: string;
  sky: { top: string; bottom: string; glow: string; stars: boolean };
  fog: { color: string; near: number; far: number };
  hemi: { sky: string; ground: string; intensity: number };
  sun: { color: string; intensity: number; position: [number, number, number] };
  exposure: number;
  ground: { base: string; dark: string };
  palette: {
    wall: string;
    wallAlt: string;
    crate: string;
    steel: string;
    steelAlt: string;
    barrier: string;
    lamp: string;
  };
  lamps: LampSpec[];
  props: Prop[];
  spawns: [number, number][];
};

function rng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const margin = (size: number) => size - 4;

/* ── FOUNDRY · night shift in a steel works ─────────────────────────────── */
function foundry(): Omit<MapDef, "id" | "name" | "tagline" | "brief" | "time"> {
  const size = 32;
  const random = rng(0xf0d3a1);
  const props: Prop[] = [];
  const edge = margin(size);

  /* inner walls make four lanes around the furnace, each with one wide breach */
  props.push({ kind: "wall", x: 0, z: -12, w: 14, d: 1.2, h: 4.4 });
  props.push({ kind: "wall", x: -13, z: -12, w: 1.2, d: 6, h: 4.4 });
  props.push({ kind: "wall", x: 13, z: -12, w: 1.2, d: 6, h: 4.4 });
  props.push({ kind: "wall", x: 0, z: 12, w: 14, d: 1.2, h: 4.4 });
  props.push({ kind: "wall", x: -13, z: 12, w: 1.2, d: 6, h: 4.4 });
  props.push({ kind: "wall", x: 13, z: 12, w: 1.2, d: 6, h: 4.4 });
  props.push({ kind: "wall", x: -12, z: 0, w: 1.2, d: 12, h: 4.4 });
  props.push({ kind: "wall", x: 12, z: 0, w: 1.2, d: 12, h: 4.4 });

  /* the furnace block in the middle: four pillars and a hot core */
  props.push({ kind: "pillar", x: 0, z: 0, w: 3.4, d: 3.4, h: 6.2 });
  for (const [px, pz] of [[-4.4, -4.4], [4.4, -4.4], [-4.4, 4.4], [4.4, 4.4]] as [number, number][]) {
    props.push({ kind: "pillar", x: px, z: pz, w: 1.1, d: 1.1, h: 4.2 });
  }
  /* hot hearth: low, glowing, deadly cover */
  props.push({ kind: "barrier", x: 0, z: -5.6, w: 5, d: 0.8, h: 1.15 });
  props.push({ kind: "barrier", x: 0, z: 5.6, w: 5, d: 0.8, h: 1.15 });

  /* corner sheds */
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
    props.push({ kind: "container", x: cx * (size - 9), z: cz * (size - 7), w: 7.4, d: 3, h: 3.1, rot: cx * cz > 0 ? 0 : 90 });
    props.push({ kind: "crate", x: cx * (size - 13), z: cz * (size - 4.5), w: 2, d: 2, h: 2 });
  }

  /* scattered cover, kept out of the spawn ring */
  for (let index = 0; index < 22; index++) {
    const angle = random() * Math.PI * 2;
    const radius = 8 + random() * (edge - 9);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (Math.hypot(x, z) < 7) continue;
    if (Math.hypot(x, z - 8) < 6) continue;
    const kind = random();
    if (kind < 0.45) props.push({ kind: "crate", x, z, w: 1.6 + random(), d: 1.6 + random(), h: 1.4 + random() * 1.2 });
    else if (kind < 0.72) props.push({ kind: "barrel", x, z, w: 1.1, d: 1.1, h: 1.35 });
    else props.push({ kind: "sandbag", x, z, w: 3.2, d: 0.9, h: 1.05, rot: Math.round(random()) * 90 });
  }

  return {
    size,
    accent: "#d1fe17",
    sky: { top: "#080b12", bottom: "#1b2634", glow: "#3a2a20", stars: true },
    fog: { color: "#141c26", near: 46, far: 118 },
    hemi: { sky: "#9fb6d6", ground: "#232932", intensity: 1.55 },
    sun: { color: "#cfe0ff", intensity: 1.5, position: [-16, 30, 12] },
    exposure: 1.1,
    ground: { base: "#4c545e", dark: "rgba(0,0,0,0.28)" },
    palette: {
      wall: "#5b636e",
      wallAlt: "#454d58",
      crate: "#96743f",
      steel: "#2f4a63",
      steelAlt: "#8a4a2c",
      barrier: "#6a717b",
      lamp: "#ffb066",
    },
    lamps: [
      { x: -18, z: -18, y: 7.4, color: "#ffb066", intensity: 110, range: 40 },
      { x: 18, z: 18, y: 7.4, color: "#ffb066", intensity: 110, range: 40 },
      { x: 0, z: 0, y: 6.4, color: "#ff7a2b", intensity: 70, range: 26 },
    ],
    spawns: [
      [0, -edge], [0, edge], [-edge, 0], [edge, 0],
      [-edge * 0.7, -edge * 0.7], [edge * 0.7, -edge * 0.7], [-edge * 0.7, edge * 0.7], [edge * 0.7, edge * 0.7],
    ],
    props,
  };
}

/* ── DUNE OUTPOST · noon in the sand ────────────────────────────────────── */
function dunes(): Omit<MapDef, "id" | "name" | "tagline" | "brief" | "time"> {
  const size = 34;
  const random = rng(0xd0e5);
  const props: Prop[] = [];
  const edge = margin(size);

  /* a walled compound with two gates — the middle of the map is a fort */
  props.push({ kind: "wall", x: -11, z: 0, w: 1.4, d: 16, h: 3.4 });
  props.push({ kind: "wall", x: 11, z: 0, w: 1.4, d: 16, h: 3.4 });
  props.push({ kind: "wall", x: 0, z: -8, w: 9, d: 1.4, h: 3.4 });
  props.push({ kind: "wall", x: 0, z: 8, w: 9, d: 1.4, h: 3.4 });
  props.push({ kind: "lowwall", x: -6.5, z: -8, w: 3.4, d: 1.2, h: 1.5 });
  props.push({ kind: "lowwall", x: 6.5, z: -8, w: 3.4, d: 1.2, h: 1.5 });
  props.push({ kind: "lowwall", x: -6.5, z: 8, w: 3.4, d: 1.2, h: 1.5 });
  props.push({ kind: "lowwall", x: 6.5, z: 8, w: 3.4, d: 1.2, h: 1.5 });

  /* watchtower inside the compound */
  props.push({ kind: "tower", x: 6.4, z: 4.6, w: 3.2, d: 3.2, h: 6.4 });
  props.push({ kind: "crate", x: -5, z: 3.2, w: 2, d: 2, h: 1.8 });
  props.push({ kind: "crate", x: -5, z: 5.2, w: 1.6, d: 1.6, h: 1.2 });
  props.push({ kind: "barrel", x: 2.6, z: -3.4, w: 1.1, d: 1.1, h: 1.35 });
  props.push({ kind: "barrel", x: 3.6, z: -4.2, w: 1.1, d: 1.1, h: 1.35 });

  /* outside: freight containers as long sight-line breakers */
  props.push({ kind: "container", x: -21, z: -19, w: 9, d: 3, h: 3, rot: 0 });
  props.push({ kind: "container", x: 21, z: 19, w: 9, d: 3, h: 3, rot: 0 });
  props.push({ kind: "container", x: 22, z: -16, w: 3, d: 8, h: 3, rot: 0 });
  props.push({ kind: "container", x: -22, z: 16, w: 3, d: 8, h: 3, rot: 0 });
  props.push({ kind: "tower", x: -19, z: 2, w: 3.4, d: 3.4, h: 5.6 });

  /* sandbag nests facing the gates */
  for (const [sx, sz, rot] of [[-8, -13, 0], [8, 13, 0], [-15, 9, 90], [15, -9, 90]] as [number, number, number][]) {
    props.push({ kind: "sandbag", x: sx, z: sz, w: 3.6, d: 1, h: 1.15, rot });
    props.push({ kind: "sandbag", x: sx + 2.4, z: sz + 0.8, w: 3, d: 1, h: 1.15, rot });
  }

  for (let index = 0; index < 18; index++) {
    const angle = random() * Math.PI * 2;
    const radius = 15 + random() * (edge - 16);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (Math.hypot(x, z - 8) < 7) continue;
    const roll = random();
    if (roll < 0.5) props.push({ kind: "crate", x, z, w: 1.7 + random(), d: 1.7 + random(), h: 1.3 + random() * 1.1 });
    else if (roll < 0.75) props.push({ kind: "sandbag", x, z, w: 3 + random() * 1.6, d: 0.9, h: 1.1, rot: Math.round(random()) * 90 });
    else props.push({ kind: "barrier", x, z, w: 2.8, d: 0.8, h: 1.1, rot: Math.round(random()) * 90 });
  }

  return {
    size,
    accent: "#ffc247",
    sky: { top: "#2f6ea8", bottom: "#c9dced", glow: "#f0d6a8", stars: false },
    fog: { color: "#d6c39a", near: 60, far: 160 },
    hemi: { sky: "#cfe4ff", ground: "#a3874f", intensity: 1.5 },
    sun: { color: "#fff2d2", intensity: 3.1, position: [22, 34, -14] },
    exposure: 1.02,
    ground: { base: "#b89b68", dark: "rgba(96,70,32,0.35)" },
    palette: {
      wall: "#c2a878",
      wallAlt: "#9c8354",
      crate: "#a9854d",
      steel: "#5a6b4e",
      steelAlt: "#8c5a3a",
      barrier: "#b3ab97",
      lamp: "#ffe6b0",
    },
    lamps: [
      { x: 0, z: 0, y: 5, color: "#ffe0a8", intensity: 30, range: 22 },
      { x: -19, z: 2, y: 6.2, color: "#ffd39a", intensity: 24, range: 18 },
      { x: 21, z: 19, y: 5, color: "#ffd39a", intensity: 18, range: 16 },
    ],
    spawns: [
      [0, edge], [0, -edge], [-edge, 0], [edge, 0],
      [-edge * 0.72, -edge * 0.72], [edge * 0.72, -edge * 0.72], [-edge * 0.72, edge * 0.72], [edge * 0.72, edge * 0.72],
    ],
    props,
  };
}

/* ── DEPOT 7 · a warehouse at 2 a.m. ────────────────────────────────────── */
function depot(): Omit<MapDef, "id" | "name" | "tagline" | "brief" | "time"> {
  const size = 26;
  const random = rng(0xde907);
  const props: Prop[] = [];
  const edge = margin(size);

  /* racking aisles: long rows with two cross gaps so nothing is a dead end */
  for (const z of [-13, -6.5, 6.5, 13]) {
    props.push({ kind: "rack", x: -10, z, w: 9, d: 1.4, h: 4.6, rot: 0 });
    props.push({ kind: "rack", x: 10, z, w: 9, d: 1.4, h: 4.6, rot: 0 });
  }
  props.push({ kind: "rack", x: 0, z: -19, w: 1.4, d: 8, h: 4.6, rot: 0 });
  props.push({ kind: "rack", x: 0, z: 19, w: 1.4, d: 8, h: 4.6, rot: 0 });

  /* loading dock: raised platform with steps on both sides */
  props.push({ kind: "lowwall", x: 0, z: 0, w: 7, d: 5, h: 0.9 });
  props.push({ kind: "crate", x: -2.2, z: -1.4, w: 1.5, d: 1.5, h: 1.5 });
  props.push({ kind: "crate", x: 2.2, z: 1.4, w: 1.5, d: 1.5, h: 1.5 });

  /* forklift-ish block and pallets */
  props.push({ kind: "container", x: -18, z: 0, w: 3, d: 9, h: 3.2, rot: 0 });
  props.push({ kind: "container", x: 18, z: 0, w: 3, d: 9, h: 3.2, rot: 0 });

  for (let index = 0; index < 16; index++) {
    const x = (random() - 0.5) * (edge * 1.7);
    const z = (random() - 0.5) * (edge * 1.7);
    if (Math.abs(x) < 6 && Math.abs(z) < 6) continue;
    if (Math.hypot(x, z - 7) < 6) continue;
    const roll = random();
    if (roll < 0.45) props.push({ kind: "crate", x, z, w: 1.5 + random(), d: 1.5 + random(), h: 1.2 + random() });
    else if (roll < 0.7) props.push({ kind: "barrel", x, z, w: 1.1, d: 1.1, h: 1.3 });
    else props.push({ kind: "pallet", x, z, w: 1.8, d: 1.4, h: 0.3 });
  }

  return {
    size,
    accent: "#7bf1c1",
    sky: { top: "#05070a", bottom: "#0d1418", glow: "#123026", stars: false },
    fog: { color: "#0a1416", near: 30, far: 88 },
    hemi: { sky: "#a8c2b6", ground: "#1c2426", intensity: 1.35 },
    sun: { color: "#bfe8dc", intensity: 0.85, position: [-10, 26, 8] },
    exposure: 1.34,
    ground: { base: "#3f4b4a", dark: "rgba(0,0,0,0.35)" },
    palette: {
      wall: "#525d5c",
      wallAlt: "#3d4747",
      crate: "#8a7745",
      steel: "#2c3d3c",
      steelAlt: "#6c7a3c",
      barrier: "#5b6764",
      lamp: "#d6fff0",
    },
    lamps: [
      { x: -12, z: -12, y: 7, color: "#e2fff6", intensity: 100, range: 30 },
      { x: 12, z: 12, y: 7, color: "#e2fff6", intensity: 100, range: 30 },
      { x: 0, z: 0, y: 6, color: "#f2fffb", intensity: 75, range: 24 },
    ],
    spawns: [
      [0, edge], [0, -edge], [-edge, 0], [edge, 0], [-edge, -edge], [edge, edge], [-edge, edge], [edge, -edge],
    ],
    props: props as Prop[],
  };
}

const foundryMap = foundry();
const dunesMap = dunes();
const depotMap = depot();

export const MAPS: MapDef[] = [
  {
    id: "foundry",
    name: "Foundry",
    tagline: "Night shift",
    brief: "Steel works on the graveyard shift. Four lanes around a glowing furnace, long sight lines on the perimeter.",
    time: "02:40 · clear",
    ...foundryMap,
  },
  {
    id: "dunes",
    name: "Dune Outpost",
    tagline: "High noon",
    brief: "A walled compound in open sand. Two gates, a watchtower, and nowhere to hide in the open ground.",
    time: "12:15 · heat haze",
    ...dunesMap,
  },
  {
    id: "depot",
    name: "Depot 7",
    tagline: "Locked in",
    brief: "Tight warehouse of racking aisles and a central loading dock. Close quarters — the shotgun's home.",
    time: "02:05 · fluorescent",
    ...depotMap,
  },
];

export function getMap(id: MapId): MapDef {
  return MAPS.find((entry) => entry.id === id) ?? MAPS[0];
}
