"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/* BNI CASA — Bni la ville de Casablanca.
   Un city builder complet dans le navigateur : budget DH, population, الرضا, cycle jour/nuit,
   événements darji, quête du phare d'El Hank, victoire à 50 000 نسمة.
   Zéro asset externe : tout est dessiné en vecteurs sur canvas (style low-poly plat). */

const GRID_W = 26;
const GRID_H = 18;
const TILE_W = 74;
const TILE_H = 37;
const SAVE_KEY = "bni-casa-save-v1";

type TileType = "water" | "sand" | "grass";
type BuildingId = "road" | "house" | "shop" | "cafe" | "park" | "mosque" | "school" | "tower" | "tram" | "hospital";

type Cell = {
  t: TileType;
  b: BuildingId | null;
  v: number; // variante visuelle déterministe
};

type Tool = {
  id: BuildingId | "demolish";
  name: string;
  darija?: string;
  cost: number;
  color: string;
  unlockPop: number;
  desc: string;
};

const TOOLS: Tool[] = [
  { id: "road", name: "طريق", cost: 15_000, color: "#475569", unlockPop: 0, desc: "+1 section de voie. Nécessaire pour adosser les bâtiments." },
  { id: "house", name: "دار سكنية", cost: 35_000, color: "#c4574a", unlockPop: 0, desc: "+40 habitants de capacité. Toitures terracotta." },
  { id: "shop", name: "دكّان", cost: 60_000, color: "#e11d48", unlockPop: 0, desc: "+18 emplois, +1 600 DH/jour d'impôts." },
  { id: "cafe", name: "قهوة", cost: 90_000, color: "#a16207", unlockPop: 0, desc: "+8 emplois, +2 500 DH/j, الرضا ▲." },
  { id: "park", name: "حديقة نخيل", cost: 25_000, color: "#15803d", unlockPop: 0, desc: "+الرضا, réduit l'étouffement. Max utile : 1 pour 3 000 hab." },
  { id: "mosque", name: "جامع", cost: 130_000, color: "#0f766e", unlockPop: 5_000, desc: "+الرضا fort (max 2 جامعين)." },
  { id: "school", name: "مدرسة", cost: 160_000, color: "#1d4ed8", unlockPop: 10_000, desc: "+الرضا, nécessaire au-delà de 10 000 habitants." },
  { id: "tower", name: "بُرْج أبراج", cost: 420_000, color: "#0369a1", unlockPop: 10_000, desc: "+150 emplois, +12 000 DH/jour." },
  { id: "tram", name: "ترامواي", cost: 110_000, color: "#7c3aed", unlockPop: 20_000, desc: "+الرضا, réduit la pression routière." },
  { id: "hospital", name: "سبيطار", cost: 240_000, color: "#be123d", unlockPop: 35_000, desc: "+الرضا fort. Nécessaire au-delà de 35 000 habitants." },
];

const QUARTERS = [
  { pop: 0, name: "درب السلطان" },
  { pop: 5_000, name: "المعارف" },
  { pop: 10_000, name: "عين دياب" },
  { pop: 20_000, name: "كازا فويياجور" },
  { pop: 35_000, name: "سيدي معروف" },
  { pop: 50_000, name: "العاصمة الاقتصادية" },
];

const WIN_POP = 50_000;

type QuestDef = { id: string; label: string; target: number; metric: "roads" | "houses" | "shops" | "cafes" | "mosques" | "schools" | "trams" | "pop"; reward: number };
const QUESTS: QuestDef[] = [
  { id: "roads", label: "وسّع الشبكة — 60 طرقات", target: 60, metric: "roads", reward: 60_000 },
  { id: "houses", label: "سْكنْ العمال — 5 دور", target: 5, metric: "houses", reward: 80_000 },
  { id: "shops", label: "الحي التجاري — 4 دكاكين", target: 4, metric: "shops", reward: 100_000 },
  { id: "cafes", label: "يا قهوة — 2 قهاوي", target: 2, metric: "cafes", reward: 60_000 },
  { id: "mosques", label: "جامع الحي — 1 جامع", target: 1, metric: "mosques", reward: 70_000 },
  { id: "pop10k", label: "نسمة 10 000", target: 10_000, metric: "pop", reward: 150_000 },
  { id: "schools", label: "مدرسة الحي — 1 مدرسة", target: 1, metric: "schools", reward: 80_000 },
  { id: "trams", label: "الترامواي — 3 مقاطع", target: 3, metric: "trams", reward: 180_000 },
  { id: "win", label: "العاصمة الاقتصادية — 50 000 نسمة", target: WIN_POP, metric: "pop", reward: 500_000 },
];

const EVENTS: { text: string; apply: (s: GameState) => Partial<Pick<GameState, "budget" | "approval">> }[] = [
  { text: "⚽ ديربي الوداد–الرجاء : الإقبال كاين، الرضا ▲", apply: () => ({ approval: 3 }) },
  { text: "🌧️ زخات مطر على كازا : réparation الطريق ▲ −8 000 DH", apply: () => ({ budget: -8_000, approval: -1 }) },
  { text: "🐏 موسم العيد : الطلب على المحلية ▲ +9 000 DH", apply: () => ({ budget: 9_000 }) },
  { text: "🌊 موسم سياحي فالفيلا بلانكا : +14 000 DH", apply: () => ({ budget: 14_000, approval: 1 }) },
  { text: "🚧 أشغال الحفر فالويفي : الرضا ▼ −2", apply: () => ({ approval: -2 }) },
  { text: "🍵 دهرة قهوة جديدة دازت : الرضا ▲ +2", apply: () => ({ approval: 2 }) },
  { text: "📦 شحنة ميناء المسافرين : +11 000 DH", apply: () => ({ budget: 11_000 }) },
  { text: "🚦 ازدحام الحسن الثاني : الرضا ▼ −1 (أضف طرقات)", apply: () => ({ approval: -1 }) },
];

type GameState = {
  grid: Cell[][];
  budget: number;
  population: number;
  approval: number;
  day: number;
  minutes: number; // minutes since 00:00
  speed: 0 | 1 | 2 | 4;
  questsDone: string[];
  muted: boolean;
  finished: boolean;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function coastAt(x: number, y: number): "water" | "sand" | "grass" {
  /* Côte Atlantique en bas à gauche (sud-ouest), diagonale comme la corniche réelle */
  const d = x * 0.66 + y * 1.0;
  if (d < 11.2) return "water";
  if (d < 13.1) return "sand";
  return "grass";
}

function createInitialGrid(): Cell[][] {
  const rand = mulberry32(20261204);
  const grid: Cell[][] = [];
  for (let y = 0; y < GRID_H; y += 1) {
    const row: Cell[] = [];
    for (let x = 0; x < GRID_W; x += 1) {
      row.push({ t: coastAt(x, y), b: null, v: Math.floor(rand() * 4) });
    }
    grid.push(row);
  }
  const set = (x: number, y: number, b: BuildingId) => {
    if (grid[y]?.[x] && grid[y][x].t === "grass") grid[y][x].b = b;
  };
  /* Avenue الرئيسية horizontale + verticale qui se croisent (comme الحسن الثاني × أنفا) */
  for (let x = 2; x < GRID_W - 1; x += 1) set(x, 9, "road");
  for (let y = 2; y < GRID_H - 3; y += 1) set(13, y, "road");
  /* Corniche沿海 le long de la plage */
  for (let x = 0; x < GRID_W; x += 1) {
    for (let y = 0; y < GRID_H; y += 1) {
      if (coastAt(x, y) === "sand") continue;
    }
  }
  for (let x = 3; x < 18; x += 1) set(x, 12, "road");
  /* Semis initial : 3 دور + دكان + قهوة autour du centre */
  set(12, 8, "house");
  set(14, 8, "house");
  set(12, 10, "house");
  set(11, 9, "shop");
  set(15, 10, "cafe");
  return grid;
}

function createInitialState(): GameState {
  return {
    grid: createInitialGrid(),
    budget: 620_000,
    population: 2_400,
    approval: 59,
    day: 1,
    minutes: 8 * 60,
    speed: 1,
    questsDone: [],
    muted: false,
    finished: false,
  };
}

function countMetric(grid: Cell[][], metric: QuestDef["metric"], pop: number): number {
  if (metric === "pop") return pop;
  let n = 0;
  for (const row of grid)
    for (const cell of row) {
      if (metric === "roads" && cell.b === "road") n += 1;
      else if (metric === "houses" && cell.b === "house") n += 1;
      else if (metric === "shops" && cell.b === "shop") n += 1;
      else if (metric === "cafes" && cell.b === "cafe") n += 1;
      else if (metric === "mosques" && cell.b === "mosque") n += 1;
      else if (metric === "schools" && cell.b === "school") n += 1;
      else if (metric === "trams" && cell.b === "tram") n += 1;
    }
  return n;
}

function serviceStats(grid: Cell[][]) {
  let houses = 0, shops = 0, cafes = 0, mosques = 0, schools = 0, hospitals = 0, parks = 0, trams = 0, towers = 0;
  for (const row of grid)
    for (const cell of row) {
      if (cell.b === "house") houses += 1;
      else if (cell.b === "shop") shops += 1;
      else if (cell.b === "cafe") cafes += 1;
      else if (cell.b === "mosque") mosques += 1;
      else if (cell.b === "school") schools += 1;
      else if (cell.b === "hospital") hospitals += 1;
      else if (cell.b === "park") parks += 1;
      else if (cell.b === "tram") trams += 1;
      else if (cell.b === "tower") towers += 1;
    }
  const capacity = houses * 40;
  const jobs = shops * 18 + cafes * 8 + towers * 150;
  return { houses, shops, cafes, mosques, schools, hospitals, parks, trams, towers, capacity, jobs };
}

function dailyEconomy(grid: Cell[][]) {
  const s = serviceStats(grid);
  const income = s.shops * 1_600 + s.cafes * 2_500 + s.towers * 12_000 + s.capacity * 4; // taxes
  const upkeep = s.schools * 1_800 + s.hospitals * 2_600 + s.mosques * 900 + s.parks * 300 + s.trams * 1_500;
  return { income, upkeep, net: income - upkeep, ...s };
}

function computeApproval(s: GameState): number {
  const { mosques, schools, hospitals, parks, trams, cafes, capacity, jobs } = dailyEconomy(s.grid);
  let a = 52;
  a += Math.min(12, mosques * 6);
  a += Math.min(12, Math.floor(parks / 3) * 3 + Math.min(3, parks));
  a += s.population >= 10_000 ? (schools > 0 ? 8 : -6) : 0;
  a += s.population >= 35_000 ? (hospitals > 0 ? 8 : -8) : 0;
  a += Math.min(5, trams * 2);
  a += Math.min(5, cafes);
  if (capacity > 0 && s.population > capacity * 0.92) a -= 12;
  if (jobs < s.population * 0.35) a -= 6;
  return Math.max(5, Math.min(100, Math.round(a)));
}

function growthPerDay(s: GameState): number {
  const econ = dailyEconomy(s.grid);
  const room = Math.max(0, econ.capacity - s.population);
  if (room <= 0) return 0;
  const attract = Math.max(0.05, s.approval / 100);
  const jobs = econ.jobs;
  const demand = 30 + attract * 70 + s.population * 0.01 + Math.min(jobs * 0.08, 40);
  return Math.min(room, Math.max(2, Math.round(demand)));
}

function saveGame(state: GameState) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch { /* stockage plein : pas grave */ }
}

function loadGame(): GameState | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!Array.isArray(parsed.grid) || parsed.grid.length !== GRID_H) return null;
    return { ...createInitialState(), ...parsed, speed: 1 };
  } catch {
    return null;
  }
}

/* ============ ارسم كلشي — كل الرسوم تتصرف كترميز متجهي ============ */

function drawWater(ctx: CanvasRenderingContext2D, t: number, zoom: number, w: number, h: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#1d4e6b");
  g.addColorStop(0.45, "#2563eb");
  g.addColorStop(1, "#0ea5e9");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = 0.35 + Math.sin(t / 700) * 0.1;
  ctx.strokeStyle = "#bae6fd";
  ctx.lineWidth = Math.max(1, 1.4 * zoom);
  const rand = mulberry32(99);
  for (let i = 0; i < 46; i += 1) {
    const bx = rand() * (w + 300) - 150;
    const by = rand() * h;
    const len = (14 + rand() * 42) * zoom;
    const drift = Math.sin(t / 900 + i * 1.7) * 10 * zoom;
    ctx.beginPath();
    ctx.moveTo(bx + drift, by);
    ctx.lineTo(bx + drift + len, by);
    ctx.stroke();
  }
  ctx.restore();
}

function tilePoly(ctx: CanvasRenderingContext2D, cx: number, cy: number, zoom: number, camX: number, camY: number) {
  const project = (i: number, j: number) => ({
    x: (i - j) * (TILE_W / 2) * zoom + camX,
    y: (i + j) * (TILE_H / 2) * zoom + camY,
  });
  const p0 = project(cx, cy);
  const p1 = project(cx + 1, cy);
  const p2 = project(cx + 1, cy + 1);
  const p3 = project(cx, cy + 1);
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
  return { p0, p1, p2, p3 };
}

function shade(hex: string, amt: number): string {
  const n = hex.replace("#", "");
  const num = parseInt(n.length === 3 ? n.split("").map((c) => c + c).join("") : n, 16);
  let r = (num >> 16) + amt;
  let g = ((num >> 8) & 0xff) + amt;
  let b = (num & 0xff) + amt;
  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

export function CasablancaClient() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const cameraRef = useRef({ camX: 0, camY: 0, zoom: 0.85 });
  const dragRef = useRef<{ x: number; y: number; camX: number; camY: number; moved: boolean } | null>(null);
  const hoverRef = useRef<{ i: number; j: number } | null>(null);
  const timeRef = useRef({ last: 0, acc: 0, eventIn: 28 });
  const toolRef = useRef<Tool["id"]>("road");

  const [state, setState] = useState<GameState | null>(null);
  const [tool, setTool] = useState<Tool["id"]>("road");
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);

  useEffect(() => {
    stateRef.current = loadGame() ?? createInitialState();
    setState({ ...stateRef.current });
  }, []);

  const applyState = useCallback((updater: (s: GameState) => void) => {
    const s = stateRef.current;
    if (!s) return;
    updater(s);
    stateRef.current = s;
    setState({ ...s });
  }, []);

  /* =========== الحساب — الدخل والتكاليف =========== */

  const derived = useMemo(() => (state ? dailyEconomy(state.grid) : null), [state]);

  const quarter = useMemo(() => {
    if (!state) return QUARTERS[0];
    let current = QUARTERS[0];
    for (const q of QUARTERS) if (state.population >= q.pop) current = q;
    return current;
  }, [state]);

  const nextQuarter = useMemo(() => {
    if (!state) return QUARTERS[1];
    return QUARTERS.find((q) => q.pop > state!.population) ?? null;
  }, [state]);

  /* =========== placement / démolition =========== */

  const tryPlace = useCallback(
    (i: number, j: number) => {
      applyState((s) => {
        const cell = s.grid[j]?.[i];
        if (!cell) return;

        if (tool === "demolish") {
          if (!cell.b) {
            setErrorMsg("ماكاش ما يتهدم هنا.");
            return;
          }
          const removed = cell.b;
          const refund = Math.round((TOOLS.find((t) => t.id === removed)?.cost ?? 0) * 0.3);
          if (s.budget < 5_000) {
            setErrorMsg("الميزانية ما كافياش للهدم (5 000 DH).");
            return;
          }
          cell.b = null;
          s.budget += refund - 5_000;
          setToast(`تهدّمات ${removed === "road" ? "طريق" : removed} (+${refund.toLocaleString("fr-MA")} DH restitutions)`);
          return;
        }

        const def = TOOLS.find((t) => t.id === tool);
        if (!def) return;
        if (s.population < def.unlockPop) {
          setErrorMsg(`تحتاج ${def.unlockPop.toLocaleString("fr-MA")} نسمة للبناء هادي (${def.name}).`);
          return;
        }
        if (cell.t !== "grass") {
          setErrorMsg("مايمكنش تبني فوق الماء ولا الرمل — غير فوق الأرض.");
          return;
        }
        if (cell.b) {
          setErrorMsg("البلاصة معمورة — اختار خانة خاوية.");
          return;
        }
        if (def.id !== "road" && def.id !== "park") {
          const nearRoad =
            s.grid[j - 1]?.[i]?.b === "road" || s.grid[j + 1]?.[i]?.b === "road" || s.grid[j]?.[i - 1]?.b === "road" || s.grid[j]?.[i + 1]?.b === "road" || s.grid[j - 1]?.[i]?.b === "tram" || s.grid[j + 1]?.[i]?.b === "tram" || s.grid[j]?.[i - 1]?.b === "tram" || s.grid[j]?.[i + 1]?.b === "tram";
          if (!nearRoad) {
            setErrorMsg("خاص البناية تكون حدا طريق ولا ترامواي.");
            return;
          }
        }
        if (s.budget < def.cost) {
          setErrorMsg(`الميزانية ما كافياش (${def.cost.toLocaleString("fr-MA")} DH مطلوبة).`);
          return;
        }
        cell.b = tool as BuildingId;
        cell.v = Math.floor(Math.random() * 4);
        s.budget -= def.cost;
        setToast(`✓ ${def.name} : -${def.cost.toLocaleString("fr-MA")} DH`);
      });
      setErrorMsg(null);
      if (stateRef.current) saveGame(stateRef.current);
    },
    [applyState, tool],
  );

  /* =========== Sauvegarde / reset =========== */

  const newGame = useCallback(() => {
    stateRef.current = createInitialState();
    setState({ ...stateRef.current });
    try { window.localStorage.removeItem(SAVE_KEY); } catch { /* noop */ }
    setToast("مدينة جديدة — درب السلطان من جديد 🏗️");
  }, []);

  /* =========== Boucle de jeu =========== */

  useEffect(() => {
    if (!state) return;
    const id = window.setInterval(() => {
      applyState((s) => {
        if (s.speed === 0 || s.finished) return;
        s.minutes += s.speed; // 1 jeu-minute par tick
        if (s.minutes >= 24 * 60) {
          s.minutes = 0;
          s.day += 1;
          const econ = dailyEconomy(s.grid);
          s.budget += econ.net;
          s.population = Math.min(econ.capacity > 0 ? econ.capacity + 200 : 50_000, s.population + growthPerDay(s));
          s.approval = computeApproval(s);
        }
        timeRef.current.eventIn -= s.speed;
        if (timeRef.current.eventIn <= 0) {
          timeRef.current.eventIn = 45 + Math.random() * 40;
          const ev = EVENTS[Math.floor(Math.random() * EVENTS.length)];
          const patch = ev.apply(s);
          s.budget += patch.budget ?? 0;
          s.approval = Math.max(5, Math.min(100, s.approval + (patch.approval ?? 0)));
          setToast(ev.text + ((patch.budget ?? 0) !== 0 ? ` (${(patch.budget ?? 0) > 0 ? "+" : ""}${(patch.budget ?? 0).toLocaleString("fr-MA")} DH)` : ""));
        }
        if (!s.finished && s.population >= WIN_POP) {
          s.finished = true;
          s.speed = 0;
          s.budget += 500_000;
        }
      });
    }, 150);
    return () => window.clearInterval(id);
  }, [state, applyState]);

  /* Autosave toutes les 5 s */
  useEffect(() => {
    const id = window.setInterval(() => {
      if (stateRef.current) saveGame(stateRef.current);
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  /* =========== Récompenses de quêtes =========== */

  useEffect(() => {
    if (!state) return;
    for (const quest of QUESTS) {
      if (state.questsDone.includes(quest.id)) continue;
      const value = countMetric(state.grid, quest.metric, state.population);
      if (value >= quest.target) {
        applyState((s) => {
          if (s.questsDone.includes(quest.id)) return;
          s.questsDone = [...s.questsDone, quest.id];
          s.budget += quest.reward;
          if (quest.id === "win") {
            s.finished = true;
            s.speed = 0;
          }
        });
        setToast(`✅ المهمة أُنجزت : ${quest.label} → +${quest.reward.toLocaleString("fr-MA")} DH`);
      }
    }
  }, [state, applyState]);

  /* =========== Audio (WebAudio, zéro asset) =========== */

  const audioRef = useRef<AudioContext | null>(null);
  const beep = useCallback((freq: number, dur = 0.12, type: OscillatorType = "triangle") => {
    if (stateRef.current?.muted) return;
    try {
      audioRef.current ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const ctx = audioRef.current;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + dur);
    } catch { /* audio indisponible */ }
  }, []);

  const lastToolRef = useRef("");
  useEffect(() => {
    if (lastToolRef.current !== tool) {
      lastToolRef.current = tool;
      beep(660, 0.06, "sine");
    }
  }, [tool, beep]);

  /* =========== Rendu canvas =========== */

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const s = stateRef.current;
      if (!s) return;
      const t = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth;
      const chh = canvas.clientHeight;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(chh * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(chh * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const { camX, camY, zoom } = cameraRef.current;
      const night = s.minutes < 5.5 * 60 || s.minutes >= 20.5 * 60 ? 0.52 : s.minutes < 7 * 60 || s.minutes >= 19 * 60 ? 0.24 : 0;

      drawWater(ctx, t, zoom, cw, chh);

      /* terrain */
      const cells: { i: number; j: number; cell: Cell }[] = [];
      for (let j = 0; j < GRID_H; j += 1) for (let i = 0; i < GRID_W; i += 1) cells.push({ i, j, cell: s.grid[j][i] });
      const project = (i: number, j: number, z = 0) => ({
        x: (i - j) * (TILE_W / 2) * zoom + camX,
        y: (i + j) * (TILE_H / 2) * zoom + camY - z * zoom,
      });

      for (const { i, j, cell } of cells) {
        const rand = mulberry32(i * 733 + j * 389 + 7);
        const poly = tilePoly(ctx, i, j, zoom, camX, camY);
        if (cell.t === "sand") ctx.fillStyle = "#e7d3a5";
        else if (cell.t === "water") continue;
        else ctx.fillStyle = ["#3f7d4f", "#447f52", "#3a7749", "#4a8453"][Math.floor(rand() * 4)];
        ctx.fill();
        if (cell.t === "grass") {
          ctx.fillStyle = "rgba(0,0,0,0.08)";
          for (let d = 0; d < 5; d += 1) {
            const px = poly.p0.x + rand() * (poly.p2.x - poly.p0.x);
            const py = poly.p0.y + rand() * (poly.p2.y - poly.p0.y);
            ctx.fillRect(px, py, 1.6, 1.6);
          }
        }
        ctx.strokeStyle = "rgba(0,0,0,0.09)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      /* surbrillance de la case survolée */
      const hover = hoverRef.current;
      if (hover && hover.i >= 0 && hover.j >= 0 && hover.i < GRID_W && hover.j < GRID_H) {
        tilePoly(ctx, hover.i, hover.j, zoom, camX, camY);
        ctx.fillStyle = toolRef.current === "demolish" ? "rgba(239,68,68,0.35)" : "rgba(255,209,102,0.3)";
        ctx.fill();
      }

      /* objets, triés par profondeur */
      const sorted = cells.filter(({ cell }) => cell.b).sort((a, b) => a.i + a.j - (b.i + b.j) || a.i - b.i);

      const prism = (i: number, j: number, hpx: number, top: string, left: string, right: string) => {
        const cMid = project(i + 0.5, j + 0.5, 0);
        const hw = (TILE_W / 2) * 0.62 * zoom;
        const hh = (TILE_H / 2) * 0.62 * zoom;
        const H = hpx * zoom;
        const N = { x: cMid.x, y: cMid.y - hh };
        const E = { x: cMid.x + hw, y: cMid.y - hh / 2 };
        const S = { x: cMid.x, y: cMid.y };
        const W = { x: cMid.x - hw, y: cMid.y - hh / 2 };
        const NT = { ...N, y: N.y - H };
        const ET = { ...E, y: E.y - H };
        const ST = { ...S, y: S.y - H };
        const WT = { ...W, y: W.y - H };
        /* الوجه الأيسر */
        ctx.beginPath();
        ctx.moveTo(W.x, W.y);
        ctx.lineTo(S.x, S.y);
        ctx.lineTo(ST.x, ST.y);
        ctx.lineTo(WT.x, WT.y);
        ctx.closePath();
        ctx.fillStyle = left;
        ctx.fill();
        /* الوجه الأيمن */
        ctx.beginPath();
        ctx.moveTo(E.x, E.y);
        ctx.lineTo(S.x, S.y);
        ctx.lineTo(ST.x, ST.y);
        ctx.lineTo(ET.x, ET.y);
        ctx.closePath();
        ctx.fillStyle = right;
        ctx.fill();
        /* السطح */
        ctx.beginPath();
        ctx.moveTo(NT.x, NT.y);
        ctx.lineTo(ET.x, ET.y);
        ctx.lineTo(ST.x, ST.y);
        ctx.lineTo(WT.x, WT.y);
        ctx.closePath();
        ctx.fillStyle = top;
        ctx.fill();
        return { cx: cMid.x, baseY: cMid.y, topY: ST.y };
      };

      for (const { i, j, cell } of sorted) {
        const v = cell.v;
        const cMid = project(i + 0.5, j + 0.5, 0);

        if (cell.b === "road") {
          tilePoly(ctx, i, j, zoom, camX, camY);
          ctx.fillStyle = "#3f4756";
          ctx.fill();
          /* ligne discontinue centrale — selon l'axe de la voie */
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = Math.max(1.2, 2 * zoom);
          ctx.setLineDash([6 * zoom, 5 * zoom]);
          const along = (s.grid[j]?.[i - 1]?.b === "road" || s.grid[j]?.[i - 1]?.b === "tram" || s.grid[j]?.[i + 1]?.b === "road" || s.grid[j]?.[i + 1]?.b === "tram") ? "x" : "y";
          ctx.beginPath();
          if (along === "x") {
            const a = project(i, j + 0.5);
            const b = project(i + 1, j + 0.5);
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          } else {
            const a = project(i + 0.5, j);
            const b = project(i + 0.5, j + 1);
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          continue;
        }
        if (cell.b === "tram") {
          tilePoly(ctx, i, j, zoom, camX, camY);
          ctx.fillStyle = "#4c1d95";
          ctx.fill();
          ctx.strokeStyle = "#f5d0fe";
          ctx.lineWidth = Math.max(1.4, 2.4 * zoom);
          const a = project(i, j + 0.5);
          const b = project(i + 1, j + 0.5);
          const c = project(i + 0.5, j);
          const d = project(i + 0.5, j + 1);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(d.x, d.y);
          ctx.stroke();
          continue;
        }
        if (cell.b === "park") {
          tilePoly(ctx, i, j, zoom, camX, camY);
          ctx.fillStyle = "#166534";
          ctx.fill();
          /* palmiers */
          for (let p = 0; p < 3; p += 1) {
            const off = [[-0.22, -0.12], [0.18, -0.05], [-0.02, 0.18]][p];
            const base = project(i + 0.5 + off[0], j + 0.5 + off[1], 0);
            ctx.strokeStyle = "#7c2d12";
            ctx.lineWidth = Math.max(1.6, 2.2 * zoom);
            ctx.beginPath();
            ctx.moveTo(base.x, base.y);
            ctx.lineTo(base.x, base.y - 10 * zoom);
            ctx.stroke();
            ctx.fillStyle = "#15803d";
            for (let f = 0; f < 5; f += 1) {
              const ang = (f / 5) * Math.PI * 2 + p;
              ctx.beginPath();
              ctx.ellipse(base.x + Math.cos(ang) * 5 * zoom, base.y - 11 * zoom + Math.sin(ang) * 2.4 * zoom, 5.2 * zoom, 2.6 * zoom, ang, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          continue;
        }
        if (cell.b === "house") {
          const h = 16 + v * 4;
          prism(i, j, h, shade("#c4574a", 26), "#a3443a", "#8f3c33");
          /* نوافذ مضيئة فالليل */
          if (night > 0.2) {
            ctx.fillStyle = "#fde68a";
            const wm = [[-0.28, 0.18], [0.05, 0.34], [0.3, 0.16]];
            for (const [ox, oy] of wm) {
              const p = project(i + 0.5 + ox, j + 0.5 + oy * 0.4, h * 0.45);
              ctx.fillRect(p.x - 1.4 * zoom, p.y - 1.4 * zoom, 2.8 * zoom, 2.8 * zoom);
            }
          }
          continue;
        }
        if (cell.b === "shop") {
          prism(i, j, 13, "#fb7185", "#e11d48", "#be123d");
          /* المظلة المخططة */
          const awn = project(i + 0.5, j + 0.5, 13);
          for (let sIx = -2; sIx <= 2; sIx += 1) {
            ctx.fillStyle = sIx % 2 === 0 ? "#fff1f2" : "#e11d48";
            ctx.fillRect(awn.x + sIx * 5 * zoom - 2.2 * zoom, awn.y - 2 * zoom, 4.4 * zoom, 4 * zoom);
          }
          continue;
        }
        if (cell.b === "cafe") {
          prism(i, j, 11, "#facc15", "#a16207", "#854d0e");
          /* طاولات + مظلات */
          const spots = [[-0.24, 0.26], [0.26, 0.3]];
          for (const [ox, oy] of spots) {
            const p = project(i + 0.5 + ox, j + 0.5 + oy, 0);
            ctx.fillStyle = "#fef08a";
            ctx.beginPath();
            ctx.arc(p.x, p.y - 4 * zoom, 3.4 * zoom, Math.PI, 0);
            ctx.fill();
            ctx.strokeStyle = "#422006";
            ctx.lineWidth = 1 * zoom;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - 4 * zoom);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
          }
          continue;
        }
        if (cell.b === "mosque") {
          prism(i, j, 15, "#2dd4bf", "#0f766e", "#115e59");
          /* القبة الخضراء */
          const dome = project(i + 0.5, j + 0.5, 15);
          ctx.fillStyle = "#10b981";
          ctx.beginPath();
          ctx.arc(dome.x, dome.y - 2 * zoom, 6.4 * zoom, Math.PI, 0);
          ctx.fill();
          /* المنارة */
          ctx.fillStyle = "#99f6e4";
          ctx.fillRect(dome.x + 8 * zoom, dome.y - 22 * zoom, 3.6 * zoom, 22 * zoom);
          ctx.beginPath();
          ctx.arc(dome.x + 9.8 * zoom, dome.y - 22 * zoom, 3 * zoom, Math.PI, 0);
          ctx.fill();
          continue;
        }
        if (cell.b === "school") {
          prism(i, j, 12, "#93c5fd", "#1d4ed8", "#1e40af");
          const flag = project(i + 0.5, j + 0.5, 12);
          ctx.strokeStyle = "#f8fafc";
          ctx.lineWidth = 1.1 * zoom;
          ctx.beginPath();
          ctx.moveTo(flag.x, flag.y - 2 * zoom);
          ctx.lineTo(flag.x, flag.y - 12 * zoom);
          ctx.stroke();
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(flag.x, flag.y - 12 * zoom, 6 * zoom, 4 * zoom);
          continue;
        }
        if (cell.b === "hospital") {
          prism(i, j, 17, "#fecdd3", "#be123d", "#9f1239");
          const cross = project(i + 0.5, j + 0.5, 17);
          ctx.fillStyle = "#fff1f2";
          ctx.fillRect(cross.x - 5 * zoom, cross.y - 4 * zoom, 10 * zoom, 3 * zoom);
          ctx.fillRect(cross.x - 1.5 * zoom, cross.y - 7.5 * zoom, 3 * zoom, 10 * zoom);
          continue;
        }
        if (cell.b === "tower") {
          const h = 42 + v * 9;
          prism(i, j, h, "#7dd3fc", "#0369a1", "#075985");
          /* إضاءة النوافذ */
          for (let floor = 1; floor < 7; floor += 1) {
            const fy = cMid.y - (h * floor) / 8 * zoom;
            ctx.fillStyle = night > 0.15 ? "#e0f2fe" : "rgba(255,255,255,0.35)";
            ctx.fillRect(cMid.x - 6 * zoom, fy, 12 * zoom, 1.6 * zoom);
          }
          continue;
        }
      }

      /* جامع الحسن التاني — landmark ثابت على الكورنيش */
      const h2 = project(4.6, 14.6, 0);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(h2.x - 16 * zoom, h2.y - 10 * zoom, 32 * zoom, 10 * zoom);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(h2.x - 7 * zoom, h2.y - 30 * zoom, 6 * zoom, 22 * zoom);
      ctx.beginPath();
      ctx.arc(h2.x - 4 * zoom, h2.y - 8 * zoom, 4.6 * zoom, Math.PI, 0);
      ctx.fillStyle = "#10b981";
      ctx.fill();
      if (night > 0.2) {
        ctx.fillStyle = "#fde68a";
        ctx.fillRect(h2.x - 5.5 * zoom, h2.y - 14 * zoom, 1.6 * zoom, 1.6 * zoom);
      }

      /* كخليت فالبحر : phare d'El Hank */
      const ph = project(2.2, 16.4, 0);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(ph.x - 2.4 * zoom, ph.y - 26 * zoom, 4.8 * zoom, 26 * zoom);
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(ph.x - 2.4 * zoom, ph.y - 20 * zoom, 4.8 * zoom, 3.4 * zoom);
      ctx.fillRect(ph.x - 2.4 * zoom, ph.y - 12 * zoom, 4.8 * zoom, 3.4 * zoom);
      ctx.beginPath();
      ctx.arc(ph.x, ph.y - 26 * zoom, 3.4 * zoom, Math.PI, 0);
      ctx.fillStyle = "#fbbf24";
      ctx.fill();

      /* كراين الميناء */
      const crane = project(1.4, 12.2, 0);
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 2 * zoom;
      ctx.beginPath();
      ctx.moveTo(crane.x, crane.y);
      ctx.lineTo(crane.x, crane.y - 20 * zoom);
      ctx.lineTo(crane.x + 10 * zoom, crane.y - 16 * zoom);
      ctx.moveTo(crane.x, crane.y - 20 * zoom);
      ctx.lineTo(crane.x - 6 * zoom, crane.y - 16 * zoom);
      ctx.stroke();

      /* طائر فالجو */
      const bx = ((t / 40) % (GRID_W * 40 + 200)) - 100;
      const by = 30 + Math.sin(t / 1300) * 14;
      ctx.strokeStyle = "rgba(15,23,42,0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx - 5, by);
      ctx.quadraticCurveTo(bx, by - 4 - Math.sin(t / 120) * 1.6, bx + 5, by);
      ctx.stroke();

      /* overlay الليل */
      if (night > 0) {
        ctx.fillStyle = `rgba(7, 10, 30, ${night})`;
        ctx.fillRect(0, 0, cw, chh);
      }

      /* win vignette */
      if (s.finished) {
        ctx.fillStyle = "rgba(255,209,102,0.08)";
        ctx.fillRect(0, 0, cw, chh);
      }
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* =========== تفاعل الماوس / اللمس =========== */

  const pickCell = useCallback((mx: number, my: number) => {
    const { camX, camY, zoom } = cameraRef.current;
    const px = (mx - camX) / zoom;
    const py = (my - camY) / zoom;
    const a = px / (TILE_W / 2);
    const b = py / (TILE_H / 2);
    const i = Math.floor((a + b) / 2);
    const j = Math.floor((b - a) / 2);
    return { i, j };
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, camX: cameraRef.current.camX, camY: cameraRef.current.camY, moved: false };
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cell = pickCell(e.clientX - rect.left, e.clientY - rect.top);
    hoverRef.current = cell;

    const drag = dragRef.current;
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
      cameraRef.current.camX = drag.camX + dx;
      cameraRef.current.camY = drag.camY + dy;
    }
  }, [pickCell]);

  const onPointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (drag && !drag.moved) {
      const cell = pickCell(e.clientX - rect.left, e.clientY - rect.top);
      if (cell.i >= 0 && cell.j >= 0 && cell.i < GRID_W && cell.j < GRID_H) {
        beep(520, 0.08, "square");
        tryPlace(cell.i, cell.j);
      }
    }
  }, [beep, pickCell, tryPlace]);

  const onWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const before = cameraRef.current.zoom;
    const next = Math.max(0.5, Math.min(1.7, before * (e.deltaY > 0 ? 0.92 : 1.087)));
    const { camX, camY } = cameraRef.current;
    cameraRef.current.camX = cx - ((cx - camX) * next) / before;
    cameraRef.current.camY = cy - ((cy - camY) * next) / before;
    cameraRef.current.zoom = next;
  }, []);

  const centerCamera = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cw = canvas.clientWidth;
    const chh = canvas.clientHeight;
    const zoom = cameraRef.current.zoom;
    cameraRef.current.camX = cw / 2;
    cameraRef.current.camY = chh * 0.18;
    void zoom;
  }, []);

  /* تمركز الكاميرا مرة واحدة عند الإطلاق */
  useEffect(() => {
    centerCamera();
    const id = window.setTimeout(centerCamera, 60);
    return () => window.clearTimeout(id);
  }, [centerCamera]);

  const questProgress = useMemo(() => {
    if (!state) return { done: 0, total: QUESTS.length };
    return { done: state.questsDone.length, total: QUESTS.length };
  }, [state]);

  const econ = derived;
  const clock = state ? `${String(Math.floor(state.minutes / 60)).padStart(2, "0")}:${String(state.minutes % 60).padStart(2, "0")}` : "--:--";

  return (
    <main className="casa-root">
      <style>{`
        .casa-root { position: fixed; inset: 0; overflow: hidden; background: #0b1220; font-family: "Trebuchet MS", "Segoe UI", system-ui, sans-serif; color: #f8fafc; user-select: none; }
        .casa-canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: crosshair; }
        .casa-hud { position: absolute; top: 10px; inset-inline: 10px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; pointer-events: none; }
        .casa-pill { pointer-events: auto; display: flex; align-items: center; gap: 7px; background: rgba(7,12,26,.82); backdrop-filter: blur(6px); border: 1px solid rgba(255,255,255,.12); border-radius: 12px; padding: 7px 11px; font-size: 13px; font-weight: 700; white-space: nowrap; }
        .casa-pill small { color: #94a3b8; font-weight: 600; font-size: 10.5px; letter-spacing: .04em; }
        .casa-pill strong { color: #fde68a; font-variant-numeric: tabular-nums; }
        .casa-back { position: absolute; bottom: 12px; inset-inline-start: 12px; z-index: 5; opacity: .75; font-size: 12px; color: #cbd5e1; text-decoration: none; background: rgba(7,12,26,.7); padding: 6px 10px; border-radius: 10px; }
        .casa-speed { pointer-events: auto; display: flex; gap: 4px; }
        .casa-speed button { background: rgba(7,12,26,.82); color: #e2e8f0; border: 1px solid rgba(255,255,255,.15); border-radius: 8px; width: 34px; height: 32px; font-weight: 800; cursor: pointer; }
        .casa-speed button.active { background: #ffd166; color: #111827; border-color: #ffd166; }
        .casa-buildbar { position: absolute; bottom: 0; inset-inline: 0; background: linear-gradient(180deg, transparent 0%, rgba(4,8,20,.92) 28%); padding: 26px 12px 12px; display: flex; gap: 8px; overflow-x: auto; }
        .casa-tool { min-width: 86px; max-width: 96px; border: 1px solid rgba(255,255,255,.14); background: rgba(15,23,42,.92); color: #e2e8f0; border-radius: 14px; padding: 8px 6px 7px; display: grid; gap: 4px; justify-items: center; cursor: pointer; font-size: 11px; font-weight: 700; }
        .casa-tool .dot { width: 26px; height: 18px; border-radius: 5px; box-shadow: inset -3px -3px 0 rgba(0,0,0,.35), inset 2px 2px 0 rgba(255,255,255,.25); }
        .casa-tool small { color: #fbbf24; font-weight: 800; font-size: 10.5px; }
        .casa-tool.active { border-color: #ffd166; background: rgba(255,209,102,.14); box-shadow: 0 0 0 2px rgba(255,209,102,.35); }
        .casa-tool.locked { opacity: .45; filter: grayscale(1); }
        .casa-tool.demolish { border-color: rgba(248,113,113,.5); }
        .casa-tool.demolish.active { background: rgba(248,113,113,.16); box-shadow: 0 0 0 2px rgba(248,113,113,.4); border-color: #f87171; }
        .casa-quests { position: absolute; top: 64px; inset-inline-end: 10px; width: 265px; background: rgba(7,12,26,.85); backdrop-filter: blur(7px); border: 1px solid rgba(255,255,255,.12); border-radius: 16px; padding: 12px 12px 10px; font-size: 12px; }
        .casa-quests h3 { margin: 0 0 8px; font-size: 12.5px; letter-spacing: .08em; color: #ffd166; display: flex; justify-content: space-between; }
        .casa-quest { display: flex; gap: 7px; padding: 5px 4px; border-radius: 8px; line-height: 1.45; color: #cbd5e1; }
        .casa-quest.done { color: #34d399; text-decoration: line-through; opacity: .75; }
        .casa-toast { position: absolute; top: 64px; inset-inline-start: 50%; transform: translateX(-50%); background: rgba(15,23,42,.95); border: 1px solid rgba(255,209,102,.45); color: #fde68a; border-radius: 12px; padding: 10px 16px; font-size: 13px; font-weight: 700; max-width: 92vw; z-index: 40; box-shadow: 0 10px 40px rgba(0,0,0,.4); }
        .casa-error { position: absolute; bottom: 108px; inset-inline-start: 50%; transform: translateX(-50%); background: rgba(127,29,29,.95); border: 1px solid #ef4444; color: #fecaca; border-radius: 10px; padding: 8px 14px; font-size: 12px; font-weight: 700; z-index: 40; }
        .casa-win { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(7,10,30,.6); z-index: 50; }
        .casa-win-card { background: linear-gradient(160deg, #1e293b, #0f172a); border: 1px solid #ffd166; border-radius: 24px; padding: 34px 40px; text-align: center; box-shadow: 0 30px 80px rgba(0,0,0,.5); max-width: 440px; }
        .casa-win-card h2 { margin: 0 0 6px; font-size: 30px; color: #ffd166; }
        .casa-qbar { height: 6px; border-radius: 999px; background: rgba(255,255,255,.12); overflow: hidden; margin-top: 6px; }
        .casa-qbar > div { height: 100%; background: linear-gradient(90deg, #ffd166, #f59e0b); transition: width .4s; }
        @media (max-width: 760px) {
          .casa-quests { display: ${"none"}; }
          .casa-pill { font-size: 11px; padding: 5px 8px; }
        }
      `}</style>

      <canvas
        ref={canvasRef}
        className="casa-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => (hoverRef.current = null)}
        onWheel={onWheel}
        aria-label="BNI CASA — خريطة بناء كازا : اسحب للتنقل، عجلة الفأرة للتقريب، انقر للبناء"
      />

      {/* HUD haut */}
      <div className="casa-hud">
        <span className="casa-pill"><small>الميزانية</small> <strong>{state ? `${Math.round(state.budget).toLocaleString("fr-MA")} DH` : "…"}</strong></span>
        <span className="casa-pill" title={econ ? `الدخل ${econ.income.toLocaleString("fr-MA")} − تكاليف ${econ.upkeep.toLocaleString("fr-MA")} = ${econ.net >= 0 ? "+" : ""}${econ.net.toLocaleString("fr-MA")} DH/يوم` : ""}>
          <small>النسمة</small> <strong>{state ? state.population.toLocaleString("fr-MA") : "…"}</strong>
          {econ ? <small style={{ color: "#34d399" }}>+{growthPerDay(state!).toLocaleString("fr-MA")}/يوم</small> : null}
        </span>
        <span className="casa-pill" title="كلما زادت الخدمات والحدائق وقلّ الازدحام ارتفع الرضا"><small>الرضا</small> <strong style={{ color: (state?.approval ?? 100) < 35 ? "#f87171" : "#fde68a" }}>{state?.approval ?? "…"}٪</strong></span>
        <span className="casa-pill"><small>اليوم {state?.day ?? 1}</small> <strong>{clock}</strong></span>
        <span className="casa-pill"><small>الحي</small> <strong>{quarter.name}</strong></span>
        <span className="casa-speed" role="group" aria-label="سرعة الزمن">
          <button type="button" className={state?.speed === 0 ? "active" : ""} onClick={() => applyState((s) => void (s.speed = 0))} aria-label="إيقاف">⏸</button>
          <button type="button" className={state?.speed === 1 ? "active" : ""} onClick={() => applyState((s) => void (s.speed = 1))}>1×</button>
          <button type="button" className={state?.speed === 2 ? "active" : ""} onClick={() => applyState((s) => void (s.speed = 2))}>2×</button>
          <button type="button" className={state?.speed === 4 ? "active" : ""} onClick={() => applyState((s) => void (s.speed = 4))}>4×</button>
        </span>
        <button type="button" className="casa-pill" style={{ cursor: "pointer" }} onClick={() => applyState((s) => void (s.muted = !s.muted))} aria-label="صوت">{state?.muted ? "🔇" : "🔊"}</button>
        <button type="button" className="casa-pill" style={{ cursor: "pointer" }} onClick={newGame}>🔄 مدينة جديدة</button>
      </div>

      {/* Quêtes */}
      <aside className="casa-quests" aria-label="المهام">
        <h3>
          <span>🎯 المهام — {questProgress.done}/{questProgress.total}</span>
          <button type="button" onClick={() => setPanelOpen((v) => !v)} style={{ background: "none", border: "none", color: "#ffd166", cursor: "pointer", fontSize: 14 }} aria-label="طي/فتح">{panelOpen ? "–" : "+"}</button>
        </h3>
        {panelOpen ? (
          <>
            {QUESTS.map((quest) => {
              const done = state?.questsDone.includes(quest.id) ?? false;
              const value = state ? countMetric(state.grid, quest.metric, state.population) : 0;
              const pct = Math.min(100, Math.round((value / quest.target) * 100));
              return (
                <div key={quest.id} className={`casa-quest${done ? " done" : ""}`}>
                  <span>{done ? "✔" : "○"}</span>
                  <span>
                    {quest.label}
                    {!done && quest.metric !== "pop" ? <span style={{ color: "#64748b" }}> · {Math.min(value, quest.target)}/{quest.target}</span> : null}
                    {!done ? <div className="casa-qbar" aria-hidden><div style={{ width: `${pct}%` }} /></div> : null}
                  </span>
                </div>
              );
            })}
            {nextQuarter ? (
              <div style={{ marginTop: 8, fontSize: 11, color: "#94a3b8", borderTop: "1px solid rgba(255,255,255,.1)", paddingTop: 8 }}>
                الحي القادم : <strong style={{ color: "#e2e8f0" }}>{nextQuarter.name}</strong> عند {nextQuarter.pop.toLocaleString("fr-MA")} نسمة
              </div>
            ) : null}
          </>
        ) : null}
      </aside>

      {toast ? <div className="casa-toast" role="status">{toast}</div> : null}
      {errorMsg ? <div className="casa-error" role="alert">{errorMsg}</div> : null}

      {/* شريط البناء */}
      <div className="casa-buildbar" role="toolbar" aria-label="أدوات البناء">
        {TOOLS.map((t) => {
          const locked = (state?.population ?? 0) < t.unlockPop;
          return (
            <button
              key={t.id}
              type="button"
              title={locked ? `تتفتح عند ${t.unlockPop.toLocaleString("fr-MA")} نسمة — ${t.desc}` : t.desc}
              className={`casa-tool${tool === t.id ? " active" : ""}${locked ? " locked" : ""}`}
              onClick={() => (locked ? setErrorMsg(`🔒 ${t.name} تتفتح عند ${t.unlockPop.toLocaleString("fr-MA")} نسمة`) : setTool(t.id))}
            >
              <span className="dot" style={{ background: t.color }} aria-hidden />
              <span>{locked ? "🔒 " : ""}{t.name}</span>
              <small>{(t.cost / 1000).toLocaleString("fr-MA")}k DH</small>
            </button>
          );
        })}
        <button type="button" className={`casa-tool demolish${tool === "demolish" ? " active" : ""}`} onClick={() => setTool("demolish")} title="هدم : −5 000 DH و+30٪ من الكلفة">
          <span className="dot" style={{ background: "#f87171" }} aria-hidden />
          <span>هدم</span>
          <small>5k DH</small>
        </button>
      </div>

      <Link href="/" className="casa-back">← Zin — العودة للستوديو</Link>

      {/* شاشة الفوز */}
      {state?.finished ? (
        <div className="casa-win" role="dialog" aria-modal="true" aria-label="النصر">
          <div className="casa-win-card">
            <div style={{ fontSize: 64 }}>🏆</div>
            <h2>العاصمة الاقتصادية!</h2>
            <p style={{ color: "#cbd5e1", lineHeight: 1.7 }}>
              {WIN_POP.toLocaleString("fr-MA")} نسمة، {state.day} يوم، من درب السلطان حتى سيدي معروف — كازا بنت المدينة 🏙️
            </p>
            <p style={{ color: "#ffd166", fontWeight: 800 }}>+500 000 DH مكافأة النصر</p>
            <button type="button" onClick={newGame} style={{ marginTop: 12, padding: "12px 22px", borderRadius: 12, border: "none", background: "#ffd166", color: "#111827", fontWeight: 900, fontSize: 15, cursor: "pointer" }}>
              🔄 مدينة جديدة
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
