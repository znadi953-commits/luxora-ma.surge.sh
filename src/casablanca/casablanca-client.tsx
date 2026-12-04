"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CasaScene } from "./casa-3d";

/* BNI CASA — Bni la ville de Casablanca.
   Un city builder complet dans le navigateur : budget DH, population, الرضا, cycle jour/nuit,
   événements darji, quête du phare d'El Hank, victoire à 50 000 نسمة.
   moteur 3D Three.js intégré (vrai rendu : mer متموجة، شاد ديال الشمس، ظلال حقيقية). */

const GRID_W = 26;
const GRID_H = 18;
const SAVE_KEY = "bni-casa-save-v1";

type TileType = "water" | "sand" | "grass";
type BuildingId = "road" | "house" | "shop" | "cafe" | "park" | "mosque" | "school" | "tower" | "tram" | "hospital"
  | "factory" | "hotel" | "office" | "power_plant" | "wind_turbine" | "water_tower";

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
  { id: "factory", name: "مصنع التوريد", cost: 300_000, color: "#b45309", unlockPop: 8_000, desc: "+8 000 DH/jour, +30 emplois. كياكل كهرباء بزاف — بدون كهرباء ما كيخدم والو." },
  { id: "hotel", name: "فندق الكورنيش", cost: 350_000, color: "#c4b5fd", unlockPop: 15_000, desc: "+7 500 DH/jour, +40 emplois, الرضا ▲." },
  { id: "office", name: "برج المكاتب", cost: 380_000, color: "#7dd3fc", unlockPop: 12_000, desc: "+6 500 DH/jour, +60 emplois." },
  { id: "power_plant", name: "محطة كهربائية", cost: 250_000, color: "#facc15", unlockPop: 3_000, desc: "كتغطي 60 وحدة كهرباء للمدينة." },
  { id: "wind_turbine", name: "توربين ريح", cost: 80_000, color: "#e2e8f0", unlockPop: 3_000, desc: "كتغطي 15 وحدة كهرباء. الرضا +1." },
  { id: "water_tower", name: "خزان الماء", cost: 150_000, color: "#38bdf8", unlockPop: 2_000, desc: "كيغطي 60 وحدة ماء للمدينة." },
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
const MILESTONES = QUARTERS.filter((q) => q.pop > 0 && q.pop < WIN_POP);
const KEY_HINT: Partial<Record<Tool["id"], string>> = {
  road: "1", house: "2", shop: "3", cafe: "4", park: "5",
  mosque: "6", school: "7", tower: "8", tram: "9", hospital: "0",
  factory: "F", hotel: "H", office: "O", power_plant: "P", water_tower: "E", wind_turbine: "W", demolish: "D",
};

type QuestDef = { id: string; label: string; target: number; metric: "roads" | "houses" | "shops" | "cafes" | "mosques" | "schools" | "trams" | "pop" | "factories" | "hotels"; reward: number };
const QUESTS: QuestDef[] = [
  { id: "roads", label: "وسّع الشبكة — 60 طرقات", target: 60, metric: "roads", reward: 60_000 },
  { id: "houses", label: "سْكنْ العمال — 5 دور", target: 5, metric: "houses", reward: 80_000 },
  { id: "shops", label: "الحي التجاري — 4 دكاكين", target: 4, metric: "shops", reward: 100_000 },
  { id: "cafes", label: "يا قهوة — 2 قهاوي", target: 2, metric: "cafes", reward: 60_000 },
  { id: "mosques", label: "جامع الحي — 1 جامع", target: 1, metric: "mosques", reward: 70_000 },
  { id: "pop10k", label: "نسمة 10 000", target: 10_000, metric: "pop", reward: 150_000 },
  { id: "schools", label: "مدرسة الحي — 1 مدرسة", target: 1, metric: "schools", reward: 80_000 },
  { id: "trams", label: "الترامواي — 3 مقاطع", target: 3, metric: "trams", reward: 180_000 },
  { id: "factory", label: "المصنع الصناعي — 1 مصنع", target: 1, metric: "factories", reward: 120_000 },
  { id: "hotel", label: "فندق الكورنيش — 1 فندق", target: 1, metric: "hotels", reward: 150_000 },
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
  seenMilestonePop?: number; // آخر رتبة تم الاحتفال بيها (دروتيس)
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
    seenMilestonePop: 0,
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
      else if (metric === "factories" && cell.b === "factory") n += 1;
      else if (metric === "hotels" && cell.b === "hotel") n += 1;
    }
  return n;
}

const UTIL_DEMAND: Record<BuildingId, [number, number]> = {
  road: [0, 0],
  park: [0, 0],
  house: [1, 1],
  shop: [2, 1],
  cafe: [2, 1],
  mosque: [2, 2],
  school: [3, 2],
  hospital: [5, 5],
  tower: [8, 4],
  tram: [4, 0],
  factory: [10, 4],
  hotel: [6, 4],
  office: [6, 3],
  power_plant: [0, 0],
  wind_turbine: [0, 0],
  water_tower: [0, 0],
};
function utilities(grid: Cell[][]) {
  let powerSupply = 0, powerDemand = 0, waterSupply = 0, waterDemand = 0;
  let plants = 0, turbines = 0, towersWater = 0;
  for (const row of grid)
    for (const cell of row) {
      if (!cell.b) continue;
      const b = cell.b;
      const [p, w] = UTIL_DEMAND[b] ?? [0, 0];
      powerDemand += p;
      waterDemand += w;
      if (b === "power_plant") { powerSupply += 60; plants += 1; }
      else if (b === "wind_turbine") { powerSupply += 15; turbines += 1; }
      else if (b === "water_tower") { waterSupply += 60; towersWater += 1; }
    }
  const powerShort = Math.max(0, powerDemand - powerSupply);
  const waterShort = Math.max(0, waterDemand - waterSupply);
  const powerFactor = powerDemand <= powerSupply ? 1 : Math.max(0.25, powerSupply / Math.max(1, powerDemand));
  const waterFactor = waterDemand <= waterSupply ? 1 : Math.max(0.35, waterSupply / Math.max(1, waterDemand));
  return { powerSupply, powerDemand, waterSupply, waterDemand, powerShort, waterShort, powerFactor, waterFactor, plants, turbines, towersWater };
}

function serviceStats(grid: Cell[][]) {
  let houses = 0, shops = 0, cafes = 0, mosques = 0, schools = 0, hospitals = 0, parks = 0, trams = 0, towers = 0;
  let factories = 0, hotels = 0, offices = 0;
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
      else if (cell.b === "factory") factories += 1;
      else if (cell.b === "hotel") hotels += 1;
      else if (cell.b === "office") offices += 1;
    }
  const capacity = houses * 40;
  const jobs = shops * 18 + cafes * 8 + towers * 150 + factories * 30 + offices * 60 + hotels * 40;
  return { houses, shops, cafes, mosques, schools, hospitals, parks, trams, towers, factories, hotels, offices, capacity, jobs };
}

function dailyEconomy(grid: Cell[][]) {
  const s = serviceStats(grid);
  const util = utilities(grid);
  /* الصناعة والمكاتب غير كإنتاج كامل بلاش كهرباء */
  const income =
    s.shops * 1_600 +
    s.cafes * 2_500 +
    s.towers * 12_000 +
    (s.factories * 8_000 + s.offices * 6_500) * util.powerFactor +
    s.hotels * 7_500 +
    s.capacity * 4; // taxes
  const upkeep =
    s.schools * 1_800 +
    s.hospitals * 2_600 +
    s.mosques * 900 +
    s.parks * 300 +
    s.trams * 1_500 +
    util.plants * 2_500 +
    util.turbines * 150 +
    util.towersWater * 800 +
    s.factories * 1_200 +
    s.hotels * 1_500 +
    s.offices * 900;
  return { income, upkeep, net: income - upkeep, ...s, util };
}

function computeApproval(s: GameState): number {
  const { mosques, schools, hospitals, parks, trams, cafes, capacity, jobs, factories, hotels, util } = dailyEconomy(s.grid);
  let a = 52;
  a += Math.min(12, mosques * 6);
  a += Math.min(12, Math.floor(parks / 3) * 3 + Math.min(3, parks));
  a += s.population >= 10_000 ? (schools > 0 ? 8 : -6) : 0;
  a += s.population >= 35_000 ? (hospitals > 0 ? 8 : -8) : 0;
  a += Math.min(5, trams * 2);
  a += Math.min(5, cafes);
  a += Math.min(6, hotels * 2); // سياحة = رضا
  a += Math.min(3, util.turbines); // هواء نظيف
  a -= Math.min(8, factories * 2); // تلوث
  if (util.powerShort > 0) a -= Math.min(15, Math.ceil(util.powerShort * 0.35));
  if (util.waterShort > 0) a -= Math.min(15, Math.ceil(util.waterShort * 0.35));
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
  const demand = (30 + attract * 70 + s.population * 0.01 + Math.min(jobs * 0.08, 40)) * econ.util.waterFactor;
  return Math.min(room, Math.max(0, Math.round(demand)));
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
    return { ...createInitialState(), ...parsed, speed: 1, seenMilestonePop: typeof parsed.seenMilestonePop === "number" ? parsed.seenMilestonePop : 0 };
  } catch {
    return null;
  }
}


export function CasablancaClient() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CasaScene | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const timeRef = useRef({ last: 0, acc: 0, eventIn: 28 });

  const [state, setState] = useState<GameState | null>(null);
  const [tool, setTool] = useState<Tool["id"]>("road");
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);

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
          /* 🚩 الاحتفال بالرتب (milestone) */
          const seen = s.seenMilestonePop ?? 0;
          for (const q of MILESTONES) {
            if (s.population >= q.pop && q.pop > seen) {
              s.seenMilestonePop = q.pop;
              s.budget += 25_000;
              setToast(`🚩 وصلتي لـ${q.name}! +25 000 DH`);
              beep(880, 0.18, "triangle");
              break;
            }
          }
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

  /* =========== المحرك : Three.js 3D =========== */

  const tryPlaceRef = useRef(tryPlace);
  tryPlaceRef.current = tryPlace;
  const toolRef = useRef(tool);
  toolRef.current = tool;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new CasaScene(mount, {
      onCellPick: (i, j) => tryPlaceRef.current(i, j),
    });
    sceneRef.current = scene;
    scene.syncGrid(stateRef.current?.grid ?? null);
    scene.setTimeOfDay(stateRef.current?.minutes ?? 8 * 60);
    scene.setTool(toolRef.current);
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* امزج grid فالمشهد مع كل تغيير */
  /* sigOf جوا الـمشهد كايقطع اللي ما تبدّل والو — آمن إنه يعاد فكل render */
  useEffect(() => {
    sceneRef.current?.syncGrid(state?.grid ?? null);
  });
  useEffect(() => {
    if (state) sceneRef.current?.setTimeOfDay(state.minutes);
  }, [state?.minutes]);
  useEffect(() => {
    sceneRef.current?.setTool(tool);
  }, [tool]);


  /* =========== اختصارات لوحة المفاتيح =========== */
  const selectTool = useCallback((id: Tool["id"]) => {
    if (id === "demolish") { setTool("demolish"); return; }
    const def = TOOLS.find((t) => t.id === id);
    if (!def) return;
    const pop = stateRef.current?.population ?? 0;
    if (pop < def.unlockPop) {
      setErrorMsg(`🔒 ${def.name} تتفتح عند ${def.unlockPop.toLocaleString("fr-MA")} نسمة`);
      return;
    }
    setTool(def.id);
  }, []);
  const lastSpeedRef = useRef<0 | 1 | 2 | 4>(1);
  const panelRef = useRef(panelOpen);
  panelRef.current = panelOpen;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const key = e.key.toLowerCase();
      const digitTool: Record<string, Tool["id"]> = {
        "1": "road", "2": "house", "3": "shop", "4": "cafe", "5": "park",
        "6": "mosque", "7": "school", "8": "tower", "9": "tram", "0": "hospital",
      };
      const letterTool: Record<string, Tool["id"]> = {
        f: "factory", h: "hotel", o: "office", p: "power_plant", e: "water_tower", w: "wind_turbine", d: "demolish",
      };
      if (digitTool[key]) { e.preventDefault(); selectTool(digitTool[key]); return; }
      if (letterTool[key]) { e.preventDefault(); selectTool(letterTool[key]); return; }
      if (key === " ") {
        e.preventDefault();
        applyState((s2) => {
          if (s2.speed === 0) { s2.speed = lastSpeedRef.current || 1; }
          else { lastSpeedRef.current = s2.speed; s2.speed = 0; }
        });
        return;
      }
      if (key === "escape") {
        setPanelOpen(!panelRef.current);
        setToast(null);
        setErrorMsg(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [applyState, selectTool]);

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
        .casa-canvas { position: absolute; inset: 0; touch-action: none; cursor: grab; }
.casa-canvas:active { cursor: grabbing; }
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

      <div
        ref={mountRef}
        className="casa-canvas"
        role="application"
        aria-label="BNI CASA 3D — خريطة بناء كازا : اسحب للتنقل، عجلة الفأرة للتقريب، الزر الأيمن للدوران، انقر للبناء"
      />

      {/* HUD haut */}
      <div className="casa-hud">
        <span className="casa-pill"><small>الميزانية</small> <strong>{state ? `${Math.round(state.budget).toLocaleString("fr-MA")} DH` : "…"}</strong></span>
        <span className="casa-pill" title={econ ? `الدخل ${econ.income.toLocaleString("fr-MA")} − تكاليف ${econ.upkeep.toLocaleString("fr-MA")} = ${econ.net >= 0 ? "+" : ""}${econ.net.toLocaleString("fr-MA")} DH/يوم` : ""}>
          <small>النسمة</small> <strong>{state ? state.population.toLocaleString("fr-MA") : "…"}</strong>
          {econ ? <small style={{ color: "#34d399" }}>+{growthPerDay(state!).toLocaleString("fr-MA")}/يوم</small> : null}
        </span>
        <span className="casa-pill" title="كلما زادت الخدمات والحدائق وقلّ الازدحام ارتفع الرضا"><small>الرضا</small> <strong style={{ color: (state?.approval ?? 100) < 35 ? "#f87171" : "#fde68a" }}>{state?.approval ?? "…"}٪</strong></span>
        {econ && econ.util.powerShort > 0 ? <span className="casa-pill" role="alert" title="المباني الصناعية والإدارية كتضيع الإنتاج بلاش كهرباء" style={{ borderColor: "rgba(250,204,21,.55)" }}><small>⚡ نقص كهرباء</small> <strong style={{ color: "#fde047" }}>−{Math.min(15, Math.ceil(econ.util.powerShort * 0.35))} رضا</strong></span> : null}
        {econ && econ.util.waterShort > 0 ? <span className="casa-pill" role="alert" title="النمو ديال المدينة غيوقف بلاش ماء كافي" style={{ borderColor: "rgba(56,189,248,.5)" }}><small>💧 نقص ماء</small> <strong style={{ color: "#7dd3fc" }}>نمو ×{econ.util.waterFactor.toFixed(2)}</strong></span> : null}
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
              aria-keyshortcuts={KEY_HINT[t.id as keyof typeof KEY_HINT]}
              title={`${locked ? `تتفتح عند ${t.unlockPop.toLocaleString("fr-MA")} نسمة — ` : ""}${t.desc}${KEY_HINT[t.id as keyof typeof KEY_HINT] ? ` (اختصار: ${KEY_HINT[t.id as keyof typeof KEY_HINT]})` : ""}`}
              className={`casa-tool${tool === t.id ? " active" : ""}${locked ? " locked" : ""}`}
              onClick={() => (locked ? setErrorMsg(`🔒 ${t.name} تتفتح عند ${t.unlockPop.toLocaleString("fr-MA")} نسمة`) : setTool(t.id))}
            >
              <span className="dot" style={{ background: t.color }} aria-hidden />
              <span>{locked ? "🔒 " : ""}{t.name}</span>
              <small>{(t.cost / 1000).toLocaleString("fr-MA")}k DH</small>
            </button>
          );
        })}
        <button type="button" className={`casa-tool demolish${tool === "demolish" ? " active" : ""}`} onClick={() => setTool("demolish")} aria-keyshortcuts="d" title="هدم : −5 000 DH و+30٪ من الكلفة (اختصار: D)">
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
