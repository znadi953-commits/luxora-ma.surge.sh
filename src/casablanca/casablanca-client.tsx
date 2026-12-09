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
const ACCOUNT_KEY = "bni-casa-account-v1";
const SESSION_KEY = "bni-casa-session-v1";

/* حساب محلي 100٪ على هاد الجهاز — كلمة السر كتنمسح بـ SHA-256 فالمتصفح، ما كيمشيوش السيرفر */
async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("bni-casa-local::" + text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
type LocalAccount = { email: string; hash: string; createdAt: number };
function loadAccount(): LocalAccount | null {
  try {
    const raw = window.localStorage.getItem(ACCOUNT_KEY);
    return raw ? (JSON.parse(raw) as LocalAccount) : null;
  } catch { return null; }
}
function loadSession(): string | null {
  try { return window.localStorage.getItem(SESSION_KEY); } catch { return null; }
}

/* فئات أدوات البناء (filter tabs) */
type ToolCat = "all" | "roads" | "housing" | "shops" | "services" | "industry" | "utilities" | "parks";
const TOOL_CATEGORY: Record<string, ToolCat> = {
  road: "roads", tram: "roads",
  house: "housing", tower: "housing",
  shop: "shops", cafe: "shops", hotel: "services",
  mosque: "services", school: "services", hospital: "services",
  factory: "industry", office: "industry",
  power_plant: "utilities", wind_turbine: "utilities", water_tower: "utilities",
  park: "parks",
};
const CATEGORY_TABS: { id: ToolCat; label: string }[] = [
  { id: "all", label: "الكل" },
  { id: "roads", label: "طرقات 🚆" },
  { id: "housing", label: "إسكان 🏘️" },
  { id: "shops", label: "دكاكين وقهاوي ☕" },
  { id: "services", label: "خدمات 🕌" },
  { id: "industry", label: "صناعة 🏭" },
  { id: "utilities", label: "المرافق ⚡" },
  { id: "parks", label: "حدائق 🌴" },
];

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

const TOOL_THUMB: Record<string, string> = {
  road: "/casa-catalog/road.jpg",
  house: "/casa-catalog/house.jpg",
  shop: "/casa-catalog/shop.jpg",
  cafe: "/casa-catalog/cafe.jpg",
  park: "/casa-catalog/park.jpg",
  mosque: "/casa-catalog/mosque.jpg",
  school: "/casa-catalog/school.jpg",
  tower: "/casa-catalog/tower.jpg",
  tram: "/casa-catalog/tram.jpg",
  hospital: "/casa-catalog/hospital.jpg",
  factory: "/casa-catalog/factory.jpg",
  hotel: "/casa-catalog/hotel.jpg",
  office: "/casa-catalog/office.jpg",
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
  const [screen, setScreen] = useState<"menu" | "game">("menu");
  const [modal, setModal] = useState<"howto" | "account" | "maps" | null>(null);
  const [cat, setCat] = useState<ToolCat>("all");
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [acctMode, setAcctMode] = useState<"in" | "up">("in");
  const [acctEmail, setAcctEmail] = useState("");
  const [acctPass, setAcctPass] = useState("");
  const [acctMsg, setAcctMsg] = useState<string | null>(null);

  useEffect(() => {
    stateRef.current = loadGame() ?? createInitialState();
    setState({ ...stateRef.current });
    try { setAccountEmail(loadSession()); } catch { /* noop */ }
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
  const modalRef = useRef(modal);
  modalRef.current = modal;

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
        if (modalRef.current) { setModal(null); setToast(null); setErrorMsg(null); return; }
        setPanelOpen(!panelRef.current);
        setToast(null);
        setErrorMsg(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [applyState, selectTool]);

  const signOut = useCallback(() => {
    try { window.localStorage.removeItem(SESSION_KEY); } catch { /* noop */ }
    setAccountEmail(null);
    setToast("تشافينا! 👋");
  }, []);

  const submitAccount = useCallback(async () => {
    setAcctMsg(null);
    const email = acctEmail.trim().toLowerCase();
    const pass = acctPass;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setAcctMsg("الإيميل ما صالحش."); return; }
    if (pass.length < 6) { setAcctMsg("كلمة السر خاصها 6 حروف على الأقل."); return; }
    try {
      const existing = loadAccount();
      const hash = await sha256Hex(pass);
      if (acctMode === "up") {
        if (existing && existing.email === email) { setAcctMsg("هاد الإيميل عندو حساب — دخل من «تسجيل الدخول»."); return; }
        window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ email, hash, createdAt: Date.now() }));
        window.localStorage.setItem(SESSION_KEY, email);
        setAccountEmail(email);
        setModal(null);
        setAcctPass("");
        setToast(`أهلاً بيك ${email.split("@")[0]}! 🎉`);
      } else {
        if (!existing || existing.email !== email || existing.hash !== hash) { setAcctMsg("الإيميل أو كلمة السر مغلوطين."); return; }
        window.localStorage.setItem(SESSION_KEY, email);
        setAccountEmail(email);
        setModal(null);
        setAcctPass("");
        setToast(`مرحبا من جديد ${email.split("@")[0]}!`);
      }
    } catch { setAcctMsg("وقع شي غلط — حاول مرة أخرى."); }
  }, [acctEmail, acctPass, acctMode]);

  const startNewGame = useCallback(() => {
    newGame();
    setModal(null);
    setScreen("game");
    beep(523, 0.15, "triangle");
  }, [newGame, beep]);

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
        .casa-toast { position: absolute; top: 64px; inset-inline-start: 50%; transform: translateX(-50%); background: #f6ead2; border: 1px solid #d9c48f; border-bottom: 3px solid #d9a44a; color: #3a2a12; border-radius: 4px; padding: 10px 16px; font-size: 13px; font-weight: 800; max-width: 92vw; z-index: 85; box-shadow: 0 12px 40px rgba(0,0,0,.45); }
        .casa-error { position: absolute; bottom: 108px; inset-inline-start: 50%; transform: translateX(-50%); background: rgba(127,29,29,.95); border: 1px solid #ef4444; color: #fecaca; border-radius: 10px; padding: 8px 14px; font-size: 12px; font-weight: 700; z-index: 40; }
        .casa-win { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(7,10,30,.6); z-index: 50; }
        .casa-win-card { background: linear-gradient(160deg, #1e293b, #0f172a); border: 1px solid #ffd166; border-radius: 24px; padding: 34px 40px; text-align: center; box-shadow: 0 30px 80px rgba(0,0,0,.5); max-width: 440px; }
        .casa-win-card h2 { margin: 0 0 6px; font-size: 30px; color: #ffd166; }
        .casa-qbar { height: 6px; border-radius: 999px; background: rgba(255,255,255,.12); overflow: hidden; margin-top: 6px; }
        .casa-qbar > div { height: 100%; background: linear-gradient(90deg, #ffd166, #f59e0b); transition: width .4s; }
        /* ============ قائمة BNI CASA (paper/CityRT-menu) ============ */
        .casa-menu { position: absolute; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: flex-start; padding: 26px; background: radial-gradient(120% 90% at 12% 20%, rgba(24,14,6,.42) 0%, rgba(24,14,6,.08) 55%, rgba(24,14,6,0) 78%); }
        .casa-menu-card { width: min(400px, 92vw); background: linear-gradient(175deg, #f7eeda 0%, #efe0c3 100%); border: 1px solid #cbb582; border-radius: 14px; box-shadow: 0 34px 90px rgba(0,0,0,.5), inset 0 0 70px rgba(126,92,36,.22); padding: 20px 18px 14px; position: relative; color: #3a2a12; }
        .casa-menu-card::before, .casa-menu-card::after { content: ""; position: absolute; width: 92px; height: 26px; background: rgba(216,178,110,.82); top: -13px; border-radius: 3px; box-shadow: 0 2px 6px rgba(0,0,0,.25); }
        .casa-menu-card::before { left: 34px; transform: rotate(-6deg); }
        .casa-menu-card::after { right: 34px; transform: rotate(5deg); }

        .casa-logo { display: flex; align-items: center; gap: 13px; margin: 2px 0 14px; }
        .casa-logo-tiles { display: grid; grid-template-columns: repeat(3, 21px); grid-auto-rows: 21px; gap: 3px; transform: rotate(-3deg); }
        .casa-logo-tiles span { border-radius: 6px; box-shadow: inset -3px -4px 0 rgba(0,0,0,.28), inset 2px 3px 0 rgba(255,255,255,.35); }
        .casa-logo-txt h1 { margin: 0; font-size: 33px; letter-spacing: .02em; color: #3a2a12; font-family: Georgia, "Times New Roman", serif; font-weight: 900; }
        .casa-logo-txt p { margin: 2px 0 0; font-size: 11px; color: #6b5432; font-weight: 700; }

        .casa-menu-continue { width: 100%; display: grid; gap: 3px; text-align: start; background: linear-gradient(180deg, #ef8a5a, #e06f42); border: none; border-radius: 10px; padding: 11px 14px; cursor: pointer; color: #fff; box-shadow: 0 6px 0 #b8552c, 0 12px 24px rgba(0,0,0,.18); margin-bottom: 12px; transition: transform .12s ease; }
        .casa-menu-continue:hover { transform: translateY(-2px); }
        .casa-menu-continue small { font-size: 11px; opacity: .95; font-weight: 700; }
        .casa-menu-continue span { font-size: 19px; font-weight: 900; letter-spacing: .01em; }

        .casa-menu-list { display: grid; gap: 6px; }
        .casa-menu-list button { display: flex; align-items: center; gap: 10px; width: 100%; text-align: start; background: #f9f2e2; border: 1px solid #dccb9e; border-radius: 10px; padding: 10px 12px; font-size: 14.5px; font-weight: 800; color: #3a2a12; cursor: pointer; transition: transform .1s ease, box-shadow .1s ease; }
        .casa-menu-list button:hover { transform: translateX(4px); box-shadow: 0 6px 14px rgba(58,42,18,.22); }
        .casa-menu-list .casa-mi { width: 26px; text-align: center; font-size: 16px; }
        .casa-menu-list .casa-soon { margin-inline-start: auto; font-style: normal; font-size: 10.5px; color: #8a6d3b; background: #e9dcbb; border-radius: 99px; padding: 2px 8px; border: 1px dashed #c8b478; }
        .casa-menu-list .casa-soon-star { color: #6b4a00; background: #f5d878; border-color: #c8a038; }
        .casa-menu-list .casa-menu-disabled { opacity: .62; }

        .casa-menu-foot { margin-top: 14px; padding-top: 12px; border-top: 1px dashed #c8b478; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
        .casa-signin { background: #3a2a12; color: #f6ead2; border: none; border-radius: 8px; padding: 9px 13px; font-size: 12.5px; font-weight: 800; cursor: pointer; }
        .casa-signin:hover { background: #55401d; }
        .casa-acct { display: flex; align-items: center; gap: 8px; min-width: 0; }
        .casa-avatar { width: 30px; height: 30px; border-radius: 50%; background: #e07856; color: #fff; font-weight: 900; display: grid; place-items: center; flex: 0 0 auto; }
        .casa-acct-email { font-size: 11px; color: #55401d; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; }
        .casa-acct-out { background: none; border: 1px solid #c8b478; color: #6b5432; border-radius: 8px; padding: 5px 9px; font-size: 11px; font-weight: 800; cursor: pointer; }
        .casa-ver { font-size: 10px; color: #8a6d3b; font-weight: 700; }

        /* ============ مودالز الورق ============ */
        .casa-modal { position: absolute; inset: 0; z-index: 70; display: grid; place-items: center; background: rgba(12,9,4,.55); backdrop-filter: blur(3px); padding: 18px; }
        .casa-paper { position: relative; width: min(560px, 94vw); max-height: 88vh; overflow: auto; background: linear-gradient(175deg, #f8efdc, #eee0c4); color: #3a2a12; border: 1px solid #cbb582; border-radius: 14px; box-shadow: 0 40px 110px rgba(0,0,0,.55), inset 0 0 70px rgba(126,92,36,.2); padding: 20px 22px 16px; }
        .casa-paper::before { content: ""; position: absolute; width: 110px; height: 26px; background: rgba(216,178,110,.82); top: -13px; left: 50%; transform: translateX(-50%) rotate(-2deg); border-radius: 3px; box-shadow: 0 2px 6px rgba(0,0,0,.25); }
        .casa-paper-narrow { width: min(440px, 94vw); }
        .casa-paper-wide { width: min(880px, 96vw); }
        .casa-paper-title { margin: 4px 0 14px; font-size: 20px; font-family: Georgia, serif; color: #3a2a12; }
        .casa-modal-x { position: absolute; top: 10px; inset-inline-end: 12px; background: none; border: none; font-size: 18px; color: #6b5432; cursor: pointer; }
        .casa-paper-cta { display: block; width: 100%; margin-top: 14px; background: linear-gradient(180deg, #ef8a5a, #e06f42); color: #fff; border: none; border-radius: 10px; padding: 13px; font-size: 16px; font-weight: 900; cursor: pointer; box-shadow: 0 5px 0 #b8552c; }
        .casa-paper-cta:hover { transform: translateY(-1px); }

        .casa-howto { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
        .casa-howto li { display: flex; gap: 12px; align-items: flex-start; }
        .casa-step-n { flex: 0 0 30px; height: 30px; border-radius: 50%; background: #3a2a12; color: #f6ead2; display: grid; place-items: center; font-weight: 900; font-size: 14px; margin-top: 2px; }
        .casa-howto strong { font-size: 14.5px; }
        .casa-howto p { margin: 3px 0 0; font-size: 12.5px; color: #55401d; line-height: 1.6; }
        .casa-howto kbd { background: #e9dcbb; border: 1px solid #c8b478; border-bottom-width: 2px; border-radius: 5px; padding: 0 6px; font-size: 11px; }

        .casa-acct-tabs { display: flex; gap: 6px; margin-bottom: 12px; background: #e6d8b4; border-radius: 9px; padding: 4px; }
        .casa-acct-tabs button { flex: 1; background: transparent; border: none; border-radius: 7px; padding: 8px; font-weight: 800; font-size: 13px; color: #55401d; cursor: pointer; }
        .casa-acct-tabs button.on { background: #f9f2e2; box-shadow: 0 2px 5px rgba(0,0,0,.15); color: #3a2a12; }
        .casa-field { display: grid; gap: 4px; margin-bottom: 10px; font-size: 12px; font-weight: 800; color: #55401d; }
        .casa-field input { background: #fffdf4; border: 1px solid #cbb582; border-radius: 8px; padding: 11px 12px; font-size: 14px; color: #3a2a12; outline: none; }
        .casa-field input:focus { border-color: #e07856; box-shadow: 0 0 0 2px rgba(224,120,86,.3); }
        .casa-acct-msg { background: #f6d9c9; border: 1px solid #d99e7a; color: #7c2d12; border-radius: 8px; padding: 8px 10px; font-size: 12px; margin: 0 0 8px; }
        .casa-acct-note { font-size: 10.5px; color: #8a6d3b; line-height: 1.55; margin: 10px 2px 0; }

        .casa-maps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
        @media (max-width: 720px) { .casa-maps { grid-template-columns: 1fr; } }
        .casa-map { text-align: start; background: #f9f2e2; border: 1px solid #dccb9e; border-radius: 12px; overflow: hidden; padding: 0; cursor: pointer; display: grid; transition: transform .12s ease, box-shadow .12s ease; }
        .casa-map-live:hover { transform: translateY(-4px); box-shadow: 0 16px 34px rgba(58,42,18,.35); border-color: #e07856; }
        .casa-map img { width: 100%; height: 132px; object-fit: cover; object-position: 50% 42%; display: block; border-bottom: 1px solid #dccb9e; }
        .casa-map-locked { cursor: default; }
        .casa-map-dim { filter: grayscale(1) brightness(.55); }
        .casa-map-meta { display: grid; gap: 4px; padding: 10px 11px; }
        .casa-map-meta strong { font-size: 15px; color: #3a2a12; }
        .casa-map-meta small { font-size: 11px; color: #55401d; line-height: 1.55; }
        .casa-map-tags { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 2px; }
        .casa-map-tags i { font-style: normal; font-size: 9.5px; background: #e9dcbb; color: #6b5432; border-radius: 99px; padding: 2px 8px; font-weight: 800; }

        .casa-cats { position: absolute; bottom: 118px; inset-inline-start: 0; inset-inline-end: 0; z-index: 6; display: flex; gap: 6px; padding: 0 12px; overflow-x: auto; pointer-events: auto; scrollbar-width: none; }
        .casa-cats::-webkit-scrollbar { display: none; }
        .casa-cat { flex: 0 0 auto; background: rgba(7,12,26,.78); border: 1px solid rgba(255,255,255,.14); color: #cbd5e1; border-radius: 99px; padding: 6px 13px; font-size: 11.5px; font-weight: 800; cursor: pointer; backdrop-filter: blur(6px); }
        .casa-cat.on { background: #ffd166; color: #111827; border-color: #ffd166; }
        .casa-thumb { width: 56px; height: 42px; object-fit: cover; object-position: 50% 42%; border-radius: 7px; pointer-events: none; box-shadow: 0 2px 6px rgba(0,0,0,.45), inset 0 0 0 1px rgba(255,255,255,.18); }
        .casa-tool.locked .casa-thumb { filter: grayscale(1) brightness(.6); }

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

      {screen === "game" ? (<>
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
        {econ && econ.jobs > 0 ? <span className="casa-pill" title="فرص الشغل فالمدينة (دكاكين/قهاوي/أبراج/صناعة/مكاتب/فنادق)"><small>👷 الشغل</small> <strong>{econ.jobs.toLocaleString("fr-MA")}</strong></span> : null}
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
        <Link href="/casablanca/3d" className="casa-pill" style={{ cursor: "pointer", textDecoration: "none", borderColor: "rgba(52,211,153,.55)" }} title="كازا كما هي دابا ببيانات open data — OpenGeoWorld (MIT) من Luxora/Zin"><small>🌆 كازا الحقيقية</small> <strong style={{ color: "#34d399" }}>3D مفتوح المصدر ↗</strong></Link>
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

      {screen === "game" ? (
        <div className="casa-cats" role="tablist" aria-label="فئات البناء">
          {CATEGORY_TABS.map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={`casa-cat${cat === c.id ? " on" : ""}`} onClick={() => setCat(c.id)}>{c.label}</button>
          ))}
        </div>
      ) : null}

      {/* شريط البناء */}
      <div className="casa-buildbar" role="toolbar" aria-label="أدوات البناء">
        {TOOLS.filter((t) => cat === "all" || TOOL_CATEGORY[t.id as string] === cat).map((t) => {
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
              {TOOL_THUMB[t.id as string] ? (
                <img className="casa-thumb" src={TOOL_THUMB[t.id as string]} alt="" aria-hidden loading="lazy" />
              ) : (
                <span className="dot" style={{ background: t.color }} aria-hidden />
              )}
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
      </>) : null}

      {/* ============ قائمة BNI CASA (style CityRT-menu) ============ */}
      {screen === "menu" ? (
        <div className="casa-menu" role="dialog" aria-modal="true" aria-label="قائمة BNI CASA">
          <div className="casa-menu-card">
            <div className="casa-logo">
              <div className="casa-logo-tiles" aria-hidden>
                {["#c4574a", "#e11d48", "#a16207", "#15803d", "#0f766e", "#1d4ed8", "#0369a1", "#7c3aed", "#be123d"].map((c, i) => (
                  <span key={i} style={{ background: c }} />
                ))}
              </div>
              <div className="casa-logo-txt">
                <h1>BNI CASA</h1>
                <p>Bni la ville de Casablanca — مدينة كازا فالمتصفح</p>
              </div>
            </div>

            {state ? (
              <button type="button" className="casa-menu-continue" onClick={() => setScreen("game")}>
                <small>واصل لعبتك — اليوم {state.day} · {state.population.toLocaleString("fr-MA")} نسمة</small>
                <span>▶ مواصلة اللعب</span>
              </button>
            ) : null}

            <nav className="casa-menu-list" aria-label="القائمة">
              <button type="button" onClick={() => setModal("maps")}><span className="casa-mi">＋</span> لعبة جديدة</button>
              <button type="button" onClick={() => setModal("howto")}><span className="casa-mi">📖</span> كيفاش كتلعب</button>
              <button type="button" onClick={() => setToast("قريباً ⏳ — التحديات مع جوائز DH")}><span className="casa-mi">🏆</span> التحديات <em className="casa-soon">قريباً</em></button>
              <button type="button" onClick={() => setToast("قريباً ⏳ — المسار المهني وBNI Pass")}><span className="casa-mi">💼</span> المسار المهني <em className="casa-soon casa-soon-star">⭐ قريباً</em></button>
              <button type="button" onClick={() => setToast("قريباً ⏳ — إلعب مع الأصحاب (multiplayer)")}><span className="casa-mi">👥</span> أونلاين <em className="casa-soon">قريباً</em></button>
              <button type="button" className="casa-menu-disabled" onClick={() => setToast("هاد النسخة بدون حفظ سيرفر — الحفظ تلقائي فهاد الجهاز")}><span className="casa-mi">💾</span> حمّل لعبة</button>
            </nav>

            <div className="casa-menu-foot">
              {accountEmail ? (
                <span className="casa-acct">
                  <span className="casa-avatar" aria-hidden>{accountEmail[0].toUpperCase()}</span>
                  <span className="casa-acct-email">{accountEmail}</span>
                  <button type="button" className="casa-acct-out" onClick={signOut}>خروج</button>
                </span>
              ) : (
                <button type="button" className="casa-signin" onClick={() => { setAcctMode("in"); setAcctMsg(null); setModal("account"); }}>
                  👤 تسجيل الدخول / حساب محلي
                </button>
              )}
              <span className="casa-ver">BNI CASA v0.2 · الدارجة ✓</span>
            </div>
          </div>
        </div>
      ) : null}

      {/* ============ مودال: كيفاش كتلعب ============ */}
      {modal === "howto" ? (
        <div className="casa-modal" role="dialog" aria-modal="true" aria-label="كيفاش كتلعب">
          <div className="casa-paper">
            <button type="button" className="casa-modal-x" onClick={() => setModal(null)} aria-label="سدّ">✕</button>
            <h2 className="casa-paper-title">📖 كيفاش كتلعب — أول 5 دقايق ديالك</h2>
            <ol className="casa-howto">
              <li><span className="casa-step-n">1</span><div><strong>مدّ طريق 🛣️</strong><p>زر «طريق» هو الافتراضي (15 000 DH) — انقر فالطرقات. كل بناية خاصها تكون حدا طريق ولا ترامواي.</p></div></li>
              <li><span className="casa-step-n">2</span><div><strong>عمّر الحي 🏘️</strong><p>ديور سكنية (2 · 35 000 DH) كل وحدة +40 نسمة. الدكاكين والقهاوي كيجلبوا مداخيل، والجامع والمدرسة والسبيطار كيرفعو الرضا.</p></div></li>
              <li><span className="casa-step-n">3</span><div><strong>خلي الزمن يمشي ⏩</strong><p><kbd>1×</kbd> <kbd>2×</kbd> <kbd>4×</kbd> فالطالع، و<kbd>Space</kbd> توقف/تشغل. فالليل النوافذ كتضوّي والأعواد كيطفيو.</p></div></li>
              <li><span className="casa-step-n">4</span><div><strong>وفّر الكهرباء والماء ⚡💧</strong><p>إلا فات الطلب العرض، غادي تشوف تحذير ⚡/💧 فالـHUD: الصناعة والمكاتب غادي تضعف و النمو ديال النسمة غادي يبطأ — ابنِ محطة، توربينات، وخزان ماء.</p></div></li>
              <li><span className="casa-step-n">5</span><div><strong>وصل لـ 50 000 نسمة 🏆</strong><p>الحي كيترقى: درب السلطان → المعارف → عين دياب → كازا فويياجور → سيدي معروف → <strong>العاصمة الاقتصادية</strong> (+500 000 DH).</p></div></li>
            </ol>
            <button type="button" className="casa-paper-cta" onClick={() => setModal(null)}>فهمت، خليني نبني →</button>
          </div>
        </div>
      ) : null}

      {/* ============ مودال: حساب محلي ============ */}
      {modal === "account" ? (
        <div className="casa-modal" role="dialog" aria-modal="true" aria-label="الحساب">
          <div className="casa-paper casa-paper-narrow">
            <button type="button" className="casa-modal-x" onClick={() => setModal(null)} aria-label="سدّ">✕</button>
            <h2 className="casa-paper-title">👤 حسابك فـ BNI CASA</h2>
            <div className="casa-acct-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={acctMode === "in"} className={acctMode === "in" ? "on" : ""} onClick={() => { setAcctMode("in"); setAcctMsg(null); }}>تسجيل الدخول</button>
              <button type="button" role="tab" aria-selected={acctMode === "up"} className={acctMode === "up" ? "on" : ""} onClick={() => { setAcctMode("up"); setAcctMsg(null); }}>حساب جديد</button>
            </div>
            <label className="casa-field"><span>الإيميل</span>
              <input type="email" value={acctEmail} onChange={(e) => setAcctEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
            </label>
            <label className="casa-field"><span>كلمة السر</span>
              <input type="password" value={acctPass} onChange={(e) => setAcctPass(e.target.value)} placeholder="6 حروف على الأقل" autoComplete={acctMode === "up" ? "new-password" : "current-password"} onKeyDown={(e) => { if (e.key === "Enter") void submitAccount(); }} />
            </label>
            {acctMsg ? <p className="casa-acct-msg" role="alert">{acctMsg}</p> : null}
            <button type="button" className="casa-paper-cta" onClick={() => void submitAccount()}>{acctMode === "in" ? "دخل" : "سجّل حساب"}</button>
            <p className="casa-acct-note">⚠️ الحساب محلي 100٪ على هاد الجهاز — كلمة السر محفوظة مشفرة SHA-256 فالمتصفح ديالك، وما كيمشيوش السيرفر. الحفظ ديال المدينة كذلك محلي.</p>
          </div>
        </div>
      ) : null}

      {/* ============ مودال: اختار الخريطة ============ */}
      {modal === "maps" ? (
        <div className="casa-modal" role="dialog" aria-modal="true" aria-label="اختار الخريطة">
          <div className="casa-paper casa-paper-wide">
            <button type="button" className="casa-modal-x" onClick={() => setModal(null)} aria-label="سدّ">✕</button>
            <h2 className="casa-paper-title">🗺️ لعبة جديدة — Step 1 of 2 : اختار مدينة</h2>
            <div className="casa-maps">
              <button type="button" className="casa-map casa-map-live" onClick={startNewGame}>
                <img src="/casa-map-corniche.png" alt="كازا الكورنيش — الخريطة" />
                <span className="casa-map-meta">
                  <strong>كازا الكورنيش</strong>
                  <small>Atlantic فالجنب، درب السلطان كبداية، جامع الحسن التاني وphare d'El Hank — ابنِ على بحر علىطول.</small>
                  <span className="casa-map-tags"><i>بحر</i><i>كورنيش</i><i>مدينة حرة</i></span>
                </span>
              </button>
              <div className="casa-map casa-map-locked" aria-hidden>
                <img src="/casa-map-corniche.png" alt="" className="casa-map-dim" />
                <span className="casa-map-meta"><strong>المدينة القديمة</strong><small>شوارع ضيقة + أسوار + أسواق. غادية تكون فـ v0.3.</small><span className="casa-map-tags"><i>⭐ قريباً</i></span></span>
              </div>
              <div className="casa-map casa-map-locked" aria-hidden>
                <img src="/casa-map-corniche.png" alt="" className="casa-map-dim" />
                <span className="casa-map-meta"><strong>الميناء الجديد</strong><small>كران المدينة، مقاعد صناعية، نسيم البحر. غادية تكون فـ v0.3.</small><span className="casa-map-tags"><i>⭐ قريباً</i></span></span>
              </div>
            </div>
            <button type="button" className="casa-paper-cta" onClick={startNewGame}>ابنِ هنا →</button>
          </div>
        </div>
      ) : null}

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
