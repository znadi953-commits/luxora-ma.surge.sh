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

/* السماء + البحر — جودة سينمائية : شمس وقمر يقطعو القوس، نجوم فالليل،
   غيوم تتحرك، سفن فالعرض، ولمعة القمر فالماء. الجزيرة هي لي فوق البحر. */
function drawBackground(ctx: CanvasRenderingContext2D, t: number, night: number, minutes: number, zoom: number, w: number, h: number) {
  const horizon = h * 0.3;
  const nightCapped = Math.min(1, night * 1.3);
  /* قرب الشمس/القمر من الأفق → حزام الغروب/الشروق البرتقالي */
  const sp0 = (minutes - 360) / 720;
  const spC = Math.min(1, Math.max(0, sp0));
  const horizonFactor = sp0 > -0.08 && sp0 < 1.08 ? 1 - Math.min(1, Math.sin(spC * Math.PI) * 2.1) : 0;
  const below = Math.max(nightCapped, horizonFactor * 0.6); // ساعة الغروب/الشروق
  /* سماء النهار */

  /* --- السماء : تدرج دقة جديدة (نهار/غروب/ليل) --- */
  const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
  if (below > 0.65) {
    sky.addColorStop(0, "#070b26");
    sky.addColorStop(0.55, "#141a3f");
    sky.addColorStop(1, "#2b3159");
  } else if (below > 0.2) {
    /* غروب/شروق : حزام برتقالي قرب الأفق */
    sky.addColorStop(0, "#1e2a52");
    sky.addColorStop(0.5, "#5b3a63");
    sky.addColorStop(0.8, "#c2553d");
    sky.addColorStop(1, "#f59e5b");
  } else {
    sky.addColorStop(0, "#1e6fb8");
    sky.addColorStop(0.45, "#4a9fd8");
    sky.addColorStop(0.85, "#a5d8ef");
    sky.addColorStop(1, "#d9eef7");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon * 1.25);

  /* --- النجوم (deterministic, تخبو فالنهار) --- */
  if (night > 0.25) {
    const rs = mulberry32(4242);
    ctx.fillStyle = "#f8fafc";
    for (let i = 0; i < 90; i += 1) {
      const sx = rs() * w;
      const sy = rs() * horizon * 0.82;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t / 700 + i * 1.7));
      ctx.globalAlpha = (night - 0.2) * tw;
      const r = rs() > 0.86 ? 1.6 : 0.9;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* --- قوس الشمس والقمر حسب minutes --- */
  const sunP = (minutes - 360) / 720; // 06:00 → 18:00
  if (sunP > -0.08 && sunP < 1.08) {
    const sp = Math.min(1.08, Math.max(-0.08, sunP));
    const sx = w * (0.08 + 0.84 * sp);
    const sy = horizon * 0.96 - Math.sin(Math.max(0, Math.min(1, sp)) * Math.PI) * horizon * 0.78;
    const low = Math.abs(Math.sin(Math.max(0, Math.min(1, sp)) * Math.PI)) < 0.32; // قرب الغروب/الشروق
    const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, low ? 60 : 46);
    grad.addColorStop(0, low ? "#ffedd5" : "#fff7d6");
    grad.addColorStop(0.35, low ? "#fb923c" : "#fde68a");
    grad.addColorStop(1, "rgba(253, 230, 138, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, low ? 60 : 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = low ? "#ffedd5" : "#fffbeb";
    ctx.beginPath();
    ctx.arc(sx, sy, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  const moonP = ((minutes + 1440 - 1140) % 1440) / 720; // 19:00 → 07:00
  if (minutes >= 19 * 60 || minutes <= 7 * 60) {
    const mp = Math.min(1, Math.max(0, moonP));
    const mx = w * (0.1 + 0.8 * mp);
    const my = horizon * 0.9 - Math.sin(mp * Math.PI) * horizon * 0.7;
    const mg = ctx.createRadialGradient(mx, my, 1, mx, my, 34);
    mg.addColorStop(0, "#f1f5f9");
    mg.addColorStop(0.25, "rgba(226, 232, 240, 0.9)");
    mg.addColorStop(1, "rgba(226, 232, 240, 0)");
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.arc(mx, my, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.arc(mx - 2.5, my - 1.5, 1.7, 0, Math.PI * 2);
    ctx.arc(mx + 3, my + 2.2, 1.2, 0, Math.PI * 2);
    ctx.arc(mx + 1, my - 3.4, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }

  /* --- الغيوم : بيضاوية ناعمة تدور فالسما --- */
  if (night < 0.75) {
    const rc = mulberry32(777);
    ctx.fillStyle = night > 0.2 ? "#c7cedd" : "#ffffff";
    for (let i = 0; i < 6; i += 1) {
      const base = rc() * (w + 500);
      const cy = horizon * (0.18 + rc() * 0.55);
      const speed = 9 + rc() * 8;
      const cx = ((base + (t / 1000) * speed) % (w + 520)) - 260;
      const scale = 0.7 + rc() * 0.8;
      ctx.globalAlpha = (night > 0.2 ? 0.35 : 0.85) * (0.55 + rc() * 0.45);
      for (const [ox, oy, rx, ry] of [[-26, 2, 22, 8], [0, -5, 27, 11], [27, 3, 20, 8], [4, 6, 34, 7]] as const) {
        ctx.beginPath();
        ctx.ellipse(cx + ox * scale, cy + oy * scale, rx * scale, ry * scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /* --- ضباب الأفق : ما كيشوفش بعيد بنفس الوضوح --- */
  const haze = ctx.createLinearGradient(0, horizon * 0.55, 0, horizon * 1.3);
  haze.addColorStop(0, "rgba(255,255,255,0)");
  haze.addColorStop(1, below > 0.2 && below <= 0.65 ? "rgba(253, 186, 116, 0.5)" : night > 0.3 ? "rgba(120, 134, 180, 0.35)" : "rgba(219, 234, 254, 0.55)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon * 0.55, w, horizon);

  /* --- البحر --- */
  const sea = ctx.createLinearGradient(0, horizon * 0.82, 0, h);
  if (night > 0.35) {
    sea.addColorStop(0, "#0b1830");
    sea.addColorStop(0.5, "#122544");
    sea.addColorStop(1, "#1b3a5e");
  } else if (below > 0.2) {
    /* غروب : انعكاس برتقالي فـ الماء */
    sea.addColorStop(0, "#8a5b4a");
    sea.addColorStop(0.3, "#4a4a68");
    sea.addColorStop(0.72, "#173e5c");
    sea.addColorStop(1, "#102e47");
  } else {
    sea.addColorStop(0, "#2f6d9e");
    sea.addColorStop(0.35, "#2b7fb8");
    sea.addColorStop(0.8, "#1e6ea8");
    sea.addColorStop(1, "#155a8c");
  }
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon * 0.82, w, h);

  /* --- لمعة القمر فالماء (عمود ضوئي) أو لمعة الشمس فالنهار --- */
  const glitterX = minutes >= 19 * 60 || minutes <= 7 * 60 ? w * (0.1 + 0.8 * Math.min(1, Math.max(0, (((minutes + 1440 - 1140) % 1440) / 720)))) : sunP > 0 && sunP < 1 ? w * (0.08 + 0.84 * sunP) : null;
  if (glitterX !== null) {
    const gg = ctx.createLinearGradient(0, horizon * 0.9, 0, h);
    const col = night > 0.35 ? "226,232,240" : "254, 243, 199";
    gg.addColorStop(0, `rgba(${col},0.38)`);
    gg.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.moveTo(glitterX - 9, horizon * 0.9);
    ctx.lineTo(glitterX + 9, horizon * 0.9);
    ctx.lineTo(glitterX + 34, h);
    ctx.lineTo(glitterX - 34, h);
    ctx.closePath();
    ctx.fill();
  }

  /* --- موجات : ضربات قصيرة + سطوع عشوائي متحرك --- */
  ctx.save();
  const rw = mulberry32(99);
  for (let i = 0; i < 64; i += 1) {
    const bx = rw() * (w + 300) - 150;
    const band = rw();
    const by = horizon * 0.9 + band * band * (h - horizon * 0.85);
    const len = (9 + rw() * 40) * (0.5 + band) * zoom;
    const phase = t / (700 + rw() * 500) + i * 1.7;
    ctx.globalAlpha = 0.16 + 0.3 * Math.abs(Math.sin(phase));
    ctx.strokeStyle = night > 0.35 ? "#94a3b8" : "#d8f0fb";
    ctx.lineWidth = Math.max(1, (0.9 + band * 1.6) * zoom);
    const drift = Math.sin(phase) * 12 * zoom;
    ctx.beginPath();
    ctx.moveTo(bx + drift, by);
    ctx.lineTo(bx + drift + len, by);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  /* --- سفينة شحن بعيدة + مركب شراعي صغير --- */
  const shipX = ((t / 90) % (w + 700)) - 350;
  ctx.fillStyle = night > 0.35 ? "#1e293b" : "#334155";
  ctx.fillRect(shipX, horizon * 0.74, 34, 5);
  ctx.fillRect(shipX + 6, horizon * 0.74 - 7, 8, 7);
  if (night > 0.2) {
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(shipX + 30, horizon * 0.74 - 3, 2, 2);
  }
  const boatX = w - ((t / 140) % (w + 500)) + 100;
  ctx.strokeStyle = night > 0.35 ? "#475569" : "#e2e8f0";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(boatX, horizon * 0.8);
  ctx.lineTo(boatX, horizon * 0.8 - 9);
  ctx.lineTo(boatX + 6, horizon * 0.8);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(boatX - 4, horizon * 0.8 + 1.5);
  ctx.lineTo(boatX + 9, horizon * 0.8 + 1.5);
  ctx.stroke();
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

      drawBackground(ctx, t, night, s.minutes, zoom, cw, chh);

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
        if (cell.t === "sand") {
          /* رمل متدرج مع شريط رطب قرب الماء */
          const gg = ctx.createLinearGradient(poly.p0.x, poly.p0.y, poly.p2.x, poly.p2.y);
          gg.addColorStop(0, "#f0e2b8");
          gg.addColorStop(0.55, "#e7d3a5");
          gg.addColorStop(1, "#cbb582");
          ctx.fillStyle = gg;
          ctx.fill();
          /* رغوة الموج على الحد مع الماء (متموجه) */
          const nearWater = [[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]].some(([dx, dy]) => s.grid[j + dy]?.[i + dx]?.t === "water");
          if (nearWater) {
            ctx.save();
            ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.3 * Math.sin(t / 650 + (i + j) * 1.3)})`;
            ctx.lineWidth = Math.max(2, 2.6 * zoom);
            ctx.beginPath();
            ctx.moveTo(poly.p0.x, poly.p0.y);
            ctx.lineTo(poly.p3.x, poly.p3.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo((poly.p0.x + poly.p3.x) / 2, (poly.p0.y + poly.p3.y) / 2 + 3 * zoom);
            ctx.lineTo(poly.p3.x, poly.p3.y + 3 * zoom);
            ctx.strokeStyle = `rgba(255,255,255,${0.28 + 0.2 * Math.sin(t / 900 + i * 2 + j)})`;
            ctx.lineWidth = Math.max(1, 1.4 * zoom);
            ctx.stroke();
            ctx.restore();
          }
        } else if (cell.t === "water") continue;
        else {
          /* عشب بدرجتين + بقع ضوء */
          const gBase = ["#3f7d4f", "#447f52", "#3a7749", "#4a8453"][Math.floor(rand() * 4)];
          ctx.fillStyle = gBase;
          ctx.fill();
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = rand() > 0.5 ? "#57a068" : "#2e6440";
          ctx.beginPath();
          ctx.ellipse(
            poly.p0.x + rand() * (poly.p2.x - poly.p0.x),
            poly.p0.y + rand() * (poly.p2.y - poly.p0.y),
            (8 + rand() * 14) * zoom,
            (4 + rand() * 7) * zoom,
            0, 0, Math.PI * 2,
          );
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        if (cell.t === "grass") {
          ctx.fillStyle = "rgba(0,0,0,0.1)";
          for (let d = 0; d < 7; d += 1) {
            const px = poly.p0.x + rand() * (poly.p2.x - poly.p0.x);
            const py = poly.p0.y + rand() * (poly.p2.y - poly.p0.y);
            ctx.fillRect(px, py, 1.7, 1.7);
          }
        }
        ctx.strokeStyle = "rgba(0,0,0,0.1)";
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
      /* نوافذ مضيئة تتسجل هنا باش glow pass (بعد الليل) يرسم الضو مضبوط على نفس المكان */
      const litHouseWindows: { x: number; y: number }[] = [];

      const prism = (i: number, j: number, hpx: number, top: string | CanvasGradient, left: string | CanvasGradient, right: string | CanvasGradient, glow = false) => {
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
        /* الظل الملقى على الأرض (نحو الجنوب الشرقي تقريباً) */
        const shx = H * 0.62 + 6 * zoom;
        const shy = H * 0.34 + 3 * zoom;
        ctx.beginPath();
        ctx.moveTo(W.x + shx, W.y + shy);
        ctx.lineTo(S.x + shx, S.y + shy);
        ctx.lineTo(E.x + shx, E.y + shy);
        ctx.lineTo(E.x, E.y);
        ctx.lineTo(S.x, S.y);
        ctx.lineTo(W.x, W.y);
        ctx.closePath();
        ctx.fillStyle = "rgba(15, 23, 42, 0.26)";
        ctx.fill();
        /* الوجه الأيسر — متدرج */
        let gl: CanvasGradient | string = left;
        if (typeof left === "string") {
          const g = ctx.createLinearGradient(W.x, W.y, S.x, S.y);
          g.addColorStop(0, shade(left, 14));
          g.addColorStop(1, shade(left, -16));
          gl = g;
        }
        ctx.beginPath();
        ctx.moveTo(W.x, W.y);
        ctx.lineTo(S.x, S.y);
        ctx.lineTo(ST.x, ST.y);
        ctx.lineTo(WT.x, WT.y);
        ctx.closePath();
        ctx.fillStyle = gl;
        if (glow) { ctx.shadowColor = "rgba(255,240,180,0.55)"; ctx.shadowBlur = 18 * zoom; }
        ctx.fill();
        ctx.shadowBlur = 0;
        /* الوجه الأيمن — متدرج أعمق */
        let gr: CanvasGradient | string = right;
        if (typeof right === "string") {
          const g = ctx.createLinearGradient(E.x, E.y, S.x, S.y);
          g.addColorStop(0, shade(right, 12));
          g.addColorStop(1, shade(right, -20));
          gr = g;
        }
        ctx.beginPath();
        ctx.moveTo(E.x, E.y);
        ctx.lineTo(S.x, S.y);
        ctx.lineTo(ST.x, ST.y);
        ctx.lineTo(ET.x, ET.y);
        ctx.closePath();
        ctx.fillStyle = gr;
        if (glow) { ctx.shadowColor = "rgba(255,240,180,0.55)"; ctx.shadowBlur = 18 * zoom; }
        ctx.fill();
        ctx.shadowBlur = 0;
        /* السطح — متدرج مع حافة parapet */
        let gt: CanvasGradient | string = top;
        if (typeof top === "string") {
          const g = ctx.createLinearGradient(NT.x, NT.y, ST.x, ST.y);
          g.addColorStop(0, shade(top, 24));
          g.addColorStop(0.5, top);
          g.addColorStop(1, shade(top, -18));
          gt = g;
        }
        ctx.beginPath();
        ctx.moveTo(NT.x, NT.y);
        ctx.lineTo(ET.x, ET.y);
        ctx.lineTo(ST.x, ST.y);
        ctx.lineTo(WT.x, WT.y);
        ctx.closePath();
        ctx.fillStyle = gt;
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.18)";
        ctx.lineWidth = Math.max(1, 1.1 * zoom);
        ctx.stroke();
        return { cx: cMid.x, baseY: cMid.y, topY: ST.y, H, hw, hh, W, E, S, N, WT, ET, ST, NT };
      };

      for (const { i, j, cell } of sorted) {
        const v = cell.v;
        const cMid = project(i + 0.5, j + 0.5, 0);

        if (cell.b === "road") {
          const rp = tilePoly(ctx, i, j, zoom, camX, camY);
          /* زفتية متدرجة + رصيف حجر على الحواف */
          const rg = ctx.createLinearGradient(rp.p0.x, rp.p0.y, rp.p2.x, rp.p2.y);
          rg.addColorStop(0, "#4b5563");
          rg.addColorStop(0.5, "#3f4756");
          rg.addColorStop(1, "#333b49");
          ctx.fillStyle = rg;
          ctx.fill();
          ctx.strokeStyle = "rgba(226,232,240,0.28)";
          ctx.lineWidth = Math.max(1, 1.3 * zoom);
          ctx.beginPath();
          ctx.moveTo(rp.p0.x, rp.p0.y);
          ctx.lineTo(rp.p1.x, rp.p1.y);
          ctx.moveTo(rp.p3.x, rp.p3.y);
          ctx.lineTo(rp.p2.x, rp.p2.y);
          ctx.stroke();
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
          /* عمود ضوء كل 3 بلايص — الضو فال-glow pass */
          if ((i * 7 + j * 13) % 3 === 0) {
            const lp = project(i + (along === "x" ? 0.5 : 0.12), j + (along === "x" ? 0.12 : 0.5), 0);
            ctx.strokeStyle = "#1f2937";
            ctx.lineWidth = Math.max(1.1, 1.5 * zoom);
            ctx.beginPath();
            ctx.moveTo(lp.x, lp.y);
            ctx.lineTo(lp.x, lp.y - 9.5 * zoom);
            ctx.lineTo(lp.x + 3.4 * zoom, lp.y - 10.5 * zoom);
            ctx.stroke();
            ctx.fillStyle = "#fbbf24";
            ctx.beginPath();
            ctx.arc(lp.x + 3.4 * zoom, lp.y - 10.5 * zoom, 1.1 * zoom, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }
        if (cell.b === "tram") {
          tilePoly(ctx, i, j, zoom, camX, camY);
          ctx.fillStyle = "#3b1765";
          ctx.fill();
          /* قضبان + عارضات */
          ctx.strokeStyle = "#f5d0fe";
          ctx.lineWidth = Math.max(1.4, 2.4 * zoom);
          const a = project(i, j + 0.5);
          const b = project(i + 1, j + 0.5);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.moveTo(project(i + 0.5, j).x, project(i + 0.5, j).y);
          ctx.lineTo(project(i + 0.5, j + 1).x, project(i + 0.5, j + 1).y);
          ctx.stroke();
          ctx.strokeStyle = "rgba(245,208,254,0.55)";
          ctx.lineWidth = Math.max(0.8, 1 * zoom);
          for (let k = 1; k < 4; k += 1) {
            const sx = a.x + ((b.x - a.x) * k) / 4;
            const sy = a.y + ((b.y - a.y) * k) / 4;
            ctx.beginPath();
            ctx.moveTo(sx - 2.2 * zoom, sy - 1.1 * zoom);
            ctx.lineTo(sx + 2.2 * zoom, sy + 1.1 * zoom);
            ctx.stroke();
          }
          /* عمود كاتينار هندي كل جوج بلايص + سلك علوي */
          if ((i + j) % 2 === 0) {
            const cp = project(i + 0.82, j + 0.18, 0);
            ctx.strokeStyle = "#312e81";
            ctx.lineWidth = Math.max(1.2, 1.7 * zoom);
            ctx.beginPath();
            ctx.moveTo(cp.x, cp.y);
            ctx.lineTo(cp.x, cp.y - 13.5 * zoom);
            ctx.stroke();
            ctx.fillStyle = "#c4b5fd";
            ctx.beginPath();
            ctx.arc(cp.x, cp.y - 13.5 * zoom, 1.05 * zoom, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }
        if (cell.b === "park") {
          tilePoly(ctx, i, j, zoom, camX, camY);
          ctx.fillStyle = "#14532d";
          ctx.fill();
          /* ممر ترابي دائري */
          ctx.strokeStyle = "#a3874f";
          ctx.lineWidth = Math.max(1.6, 2.6 * zoom);
          ctx.beginPath();
          ctx.ellipse(cMid.x, cMid.y, TILE_W * 0.3 * zoom, TILE_H * 0.3 * zoom, 0, 0, Math.PI * 2);
          ctx.stroke();
          if ((i * 3 + j * 5) % 2 === 0) {
            /* نافورة صغيرة */
            ctx.fillStyle = "#94a3b8";
            ctx.beginPath();
            ctx.ellipse(cMid.x, cMid.y - 1 * zoom, 4.6 * zoom, 2.4 * zoom, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#38bdf8";
            ctx.beginPath();
            ctx.ellipse(cMid.x, cMid.y - 1.6 * zoom, 3.1 * zoom, 1.5 * zoom, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#e0f2fe";
            ctx.beginPath();
            ctx.arc(cMid.x, cMid.y - 3.4 * zoom, 0.8 * zoom, 0, Math.PI * 2);
            ctx.fill();
          }
          /* أشجار نخيل + أشجار قبابية الظل */
          for (let p = 0; p < 3; p += 1) {
            const off = [[-0.26, -0.14], [0.22, -0.06], [-0.04, 0.22]][p];
            const base = project(i + 0.5 + off[0], j + 0.5 + off[1], 0);
            ctx.strokeStyle = "#7c2d12";
            ctx.lineWidth = Math.max(1.6, 2.2 * zoom);
            ctx.beginPath();
            ctx.moveTo(base.x, base.y);
            ctx.lineTo(base.x, base.y - 9 * zoom);
            ctx.stroke();
            const tg = ctx.createRadialGradient(base.x - 1.5 * zoom, base.y - 11.5 * zoom, 0.6 * zoom, base.x, base.y - 9 * zoom, 6.4 * zoom);
            tg.addColorStop(0, "#4ade80");
            tg.addColorStop(0.55, "#16a34a");
            tg.addColorStop(1, "#14532d");
            ctx.fillStyle = tg;
            ctx.beginPath();
            ctx.arc(base.x, base.y - 10.4 * zoom, 4.9 * zoom, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }
        if (cell.b === "house") {
          const h = 16 + v * 4;
          const geo = prism(i, j, h, shade("#c4574a", v * 7 - 7), shade("#b04a3e", v * 9 - 9), "#8f3c33");
          const { W, S, E, H, WT, ET, ST, NT } = geo;
          /* باب خشبي على الوجه الأيمن */
          const dcx = (E.x + S.x) / 2;
          const dcy = (E.y + S.y) / 2;
          ctx.fillStyle = "#402a1d";
          ctx.fillRect(dcx - 3.4 * zoom, dcy - 7.4 * zoom, 6.8 * zoom, 7.4 * zoom);
          ctx.fillStyle = "#5d4030";
          ctx.fillRect(dcx - 3.4 * zoom, dcy - 7.4 * zoom, 6.8 * zoom, 1.6 * zoom);
          ctx.fillStyle = "#fbbf24";
          ctx.beginPath();
          ctx.arc(dcx + 2 * zoom, dcy - 3.4 * zoom, 0.55 * zoom, 0, Math.PI * 2);
          ctx.fill();
          /* شبابيك بإطار — الطابق الأرضي + الأول (على الوجهين) */
          const winFrame = (fx: number, fy: number, lit: boolean) => {
            ctx.fillStyle = "#f3e9d2";
            ctx.fillRect(fx - 2.5 * zoom, fy - 2.5 * zoom, 5 * zoom, 5 * zoom);
            ctx.fillStyle = lit ? "#ffe9a8" : "#334e68";
            ctx.fillRect(fx - 1.7 * zoom, fy - 1.7 * zoom, 3.4 * zoom, 3.4 * zoom);
          };
          const wy = (face: "L" | "R", frac: number, hf: number) => {
            const A = face === "L" ? W : E;
            const B = S;
            const bx = A.x + (B.x - A.x) * frac;
            const by = A.y + (B.y - A.y) * frac;
            return { x: bx, y: by - H * hf };
          };
          const seedH = mulberry32(i * 911 + j * 577 + 13);
          const winLit: boolean[] = [seedH() > 0.35, seedH() > 0.4, seedH() > 0.35, seedH() > 0.4];
          let wi = 0;
          for (const frac of [0.24, 0.66]) {
            const pL = wy("L", frac, 0.52);
            winFrame(pL.x, pL.y, winLit[wi]);
            if (winLit[wi]) litHouseWindows.push({ x: pL.x, y: pL.y });
            wi += 1;
            const pR = wy("R", frac, 0.52);
            winFrame(pR.x, pR.y, winLit[wi]);
            if (winLit[wi]) litHouseWindows.push({ x: pR.x, y: pR.y });
            wi += 1;
          }
          /* خزان الماء الأبيض فوق السطح (نصف الدور) + هوائي (ثلث) */
          const topCx = (NT.x + ET.x + ST.x + WT.x) / 4;
          const topCy = (NT.y + ET.y + ST.y + WT.y) / 4;
          if ((i * 31 + j * 17 + v) % 10 < 5) {
            ctx.fillStyle = "#cbd5e1";
            ctx.fillRect(topCx - 2.6 * zoom, topCy - 5.4 * zoom, 5.2 * zoom, 4.4 * zoom);
            ctx.fillStyle = "#f1f5f9";
            ctx.beginPath();
            ctx.ellipse(topCx, topCy - 5.4 * zoom, 2.6 * zoom, 1.15 * zoom, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "rgba(15,23,42,0.25)";
            ctx.lineWidth = 0.8 * zoom;
            ctx.beginPath();
            ctx.moveTo(topCx - 2.6 * zoom, topCy - 3.2 * zoom);
            ctx.lineTo(topCx + 2.6 * zoom, topCy - 3.2 * zoom);
            ctx.stroke();
          } else if ((i * 13 + j * 7 + v) % 10 < 3) {
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1 * zoom;
            ctx.beginPath();
            ctx.moveTo(topCx, topCy - 1 * zoom);
            ctx.lineTo(topCx, topCy - 8.5 * zoom);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(topCx - 2.6 * zoom, topCy - 6.4 * zoom);
            ctx.lineTo(topCx + 2.6 * zoom, topCy - 7.6 * zoom);
            ctx.stroke();
          }
          continue;
        }
        if (cell.b === "shop") {
          prism(i, j, 13, "#fb7185", "#e11d48", "#be123d");
          /* لافتة «دكّان» على الواجهة اليسرى */
          const awn = project(i + 0.5, j + 0.5, 13);
          const faceCx = (awn.x + (project(i, j, 0).x + project(i, j + 1, 0).x) / 2) / 2;
          const faceCy = (awn.y + (project(i, j, 0).y + project(i, j + 1, 0).y) / 2) / 2;
          ctx.fillStyle = "#7f1d1d";
          const bw = 21 * zoom, bh = 5.6 * zoom;
          ctx.fillRect(faceCx - bw / 2, faceCy - 1.2 * zoom, bw, bh);
          ctx.strokeStyle = "#fecaca";
          ctx.lineWidth = 0.8 * zoom;
          ctx.strokeRect(faceCx - bw / 2, faceCy - 1.2 * zoom, bw, bh);
          ctx.fillStyle = "#fff7ed";
          ctx.font = `700 ${5.2 * zoom}px "Noto Sans Arabic", "Segoe UI", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("دكّان", faceCx, faceCy - 1.2 * zoom + bh / 2 + 0.3 * zoom);
          /* مظلة مخططة نصف دائرية (scalloped) */
          const ay = faceCy + 3.4 * zoom;
          for (let sIx = -3; sIx < 3; sIx += 1) {
            ctx.fillStyle = sIx % 2 === 0 ? "#fff1f2" : "#e11d48";
            ctx.fillRect(faceCx + sIx * 7 * zoom, ay, 7 * zoom, 3.1 * zoom);
            ctx.beginPath();
            ctx.arc(faceCx + sIx * 7 * zoom + 3.5 * zoom, ay + 3.1 * zoom, 3.5 * zoom, 0, Math.PI);
            ctx.fill();
          }
          /* صناديق بضاعة فالضاربة */
          const cs = project(i + 0.16, j + 0.78, 0);
          ctx.fillStyle = "#a16207";
          ctx.fillRect(cs.x - 2.4 * zoom, cs.y - 2.6 * zoom, 4.8 * zoom, 2.6 * zoom);
          ctx.fillStyle = "#854d0e";
          ctx.fillRect(cs.x + 2 * zoom, cs.y - 1.8 * zoom, 3.6 * zoom, 1.8 * zoom);
          continue;
        }
        if (cell.b === "cafe") {
          prism(i, j, 11, "#facc15", "#a16207", "#854d0e");
          /* لافتة «قهوة» */
          const awn = project(i + 0.5, j + 0.5, 11);
          const faceCx = (awn.x + (project(i, j, 0).x + project(i, j + 1, 0).x) / 2) / 2;
          const faceCy = (awn.y + (project(i, j, 0).y + project(i, j + 1, 0).y) / 2) / 2;
          ctx.fillStyle = "#422006";
          const bw = 15 * zoom, bh = 5 * zoom;
          ctx.fillRect(faceCx - bw / 2, faceCy - 1 * zoom, bw, bh);
          ctx.fillStyle = "#fde68a";
          ctx.font = `700 ${5 * zoom}px "Noto Sans Arabic", "Segoe UI", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("قهوة ", faceCx, faceCy - 1 * zoom + bh / 2 + 0.2 * zoom);
          /* طاولات + مظلات طاولة (نصف دائرة متموجة) + كراسي */
          const spots = [[-0.26, 0.3], [0.24, 0.34]];
          for (const [ox, oy] of spots) {
            const p = project(i + 0.5 + ox, j + 0.5 + oy, 0);
            /* الطاولة */
            ctx.fillStyle = "#fefce8";
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, 2.4 * zoom, 1.5 * zoom, 0, 0, Math.PI * 2);
            ctx.fill();
            /* المظلة : نصف دائرة + أسنان */
            ctx.fillStyle = "#16a34a";
            ctx.beginPath();
            ctx.arc(p.x, p.y - 5.6 * zoom, 4.6 * zoom, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = "#14532d";
            for (let scallop = -2; scallop <= 2; scallop += 1) {
              ctx.beginPath();
              ctx.arc(p.x + scallop * 2.3 * zoom, p.y - 5.6 * zoom, 1.15 * zoom, 0, Math.PI);
              ctx.fill();
            }
            ctx.strokeStyle = "#422006";
            ctx.lineWidth = 1 * zoom;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - 5.6 * zoom);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
            /* كرسيان */
            ctx.fillStyle = "#78350f";
            ctx.beginPath();
            ctx.arc(p.x - 3.4 * zoom, p.y + 0.6 * zoom, 1 * zoom, 0, Math.PI * 2);
            ctx.arc(p.x + 3.4 * zoom, p.y + 0.6 * zoom, 1 * zoom, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }
        if (cell.b === "mosque") {
          const geo = prism(i, j, 15, "#e8e6da", "#d9d7cb", "#c4c2b6");
          /* skirting بالأخضر */
          ctx.fillStyle = "#0f766e";
          ctx.beginPath();
          ctx.moveTo(geo.W.x, geo.W.y - geo.H * 0.12);
          ctx.lineTo(geo.S.x, geo.S.y - geo.H * 0.12);
          ctx.lineTo(geo.S.x, geo.S.y);
          ctx.lineTo(geo.W.x, geo.W.y);
          ctx.closePath();
          ctx.fill();
          /* القبة الخضراء بظلال نصف كروية */
          const dome = project(i + 0.5, j + 0.5, 15);
          const dg = ctx.createRadialGradient(dome.x - 2.4 * zoom, dome.y - 5.4 * zoom, 0.6 * zoom, dome.x, dome.y - 1.6 * zoom, 8 * zoom);
          dg.addColorStop(0, "#a7f3d0");
          dg.addColorStop(0.35, "#34d399");
          dg.addColorStop(0.8, "#059669");
          dg.addColorStop(1, "#065f46");
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.arc(dome.x, dome.y - 1.6 * zoom, 6.6 * zoom, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "rgba(6,95,70,0.8)";
          ctx.lineWidth = 0.9 * zoom;
          ctx.beginPath();
          ctx.ellipse(dome.x, dome.y - 1.6 * zoom, 6.6 * zoom, 1.9 * zoom, 0, 0, Math.PI);
          ctx.stroke();
          /* هلال ذهبي */
          const crY = dome.y - 9.6 * zoom;
          ctx.fillStyle = "#fbbf24";
          ctx.beginPath();
          ctx.arc(dome.x, crY, 2 * zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#059669";
          ctx.beginPath();
          ctx.arc(dome.x + 0.8 * zoom, crY - 0.25 * zoom, 1.7 * zoom, 0, Math.PI * 2);
          ctx.fill();
          /* المنارة : عمود مدرج + شرفة + قبة */
          const mx = dome.x + 9.2 * zoom;
          const mBase = dome.y + 3.4 * zoom;
          const mH = 21 * zoom;
          ctx.fillStyle = "#e8e6da";
          ctx.beginPath();
          ctx.moveTo(mx - 2.3 * zoom, mBase);
          ctx.lineTo(mx - 1.5 * zoom, mBase - mH * 0.62);
          ctx.lineTo(mx + 1.5 * zoom, mBase - mH * 0.62);
          ctx.lineTo(mx + 2.3 * zoom, mBase);
          ctx.closePath();
          ctx.fill();
          /* شرفة */
          ctx.fillStyle = "#0f766e";
          ctx.fillRect(mx - 2 * zoom, mBase - mH * 0.62 - 1.6 * zoom, 4 * zoom, 1.7 * zoom);
          /* الطابق العلوي */
          ctx.fillStyle = "#d9d7cb";
          ctx.fillRect(mx - 1.5 * zoom, mBase - mH, 3 * zoom, mH * 0.38 - 1.4 * zoom);
          /* قبة المنارة */
          const mg2 = ctx.createRadialGradient(mx - 0.7 * zoom, mBase - mH - 0.8 * zoom, 0.2 * zoom, mx, mBase - mH, 3.4 * zoom);
          mg2.addColorStop(0, "#6ee7b7");
          mg2.addColorStop(1, "#047857");
          ctx.fillStyle = mg2;
          ctx.beginPath();
          ctx.arc(mx, mBase - mH, 2.6 * zoom, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#fbbf24";
          ctx.fillRect(mx - 0.32 * zoom, mBase - mH - 3.6 * zoom, 0.65 * zoom, 1.6 * zoom);
          continue;
        }
        if (cell.b === "school") {
          prism(i, j, 12, "#bfdbfe", "#3b82f6", "#1e40af");
          /* علم متموجه */
          const flag = project(i + 0.5, j + 0.5, 12);
          ctx.strokeStyle = "#f8fafc";
          ctx.lineWidth = 1.2 * zoom;
          ctx.beginPath();
          ctx.moveTo(flag.x, flag.y - 1 * zoom);
          ctx.lineTo(flag.x, flag.y - 11 * zoom);
          ctx.stroke();
          const wave = Math.sin(t / 260 + i) * 1.6 * zoom;
          ctx.fillStyle = "#ef4444";
          ctx.beginPath();
          ctx.moveTo(flag.x, flag.y - 11 * zoom);
          ctx.quadraticCurveTo(flag.x + 4 * zoom, flag.y - 11.6 * zoom + wave, flag.x + 7.6 * zoom, flag.y - 10 * zoom + wave * 0.6);
          ctx.lineTo(flag.x + 7.6 * zoom, flag.y - 6.6 * zoom + wave * 0.6);
          ctx.quadraticCurveTo(flag.x + 4 * zoom, flag.y - 8.4 * zoom + wave, flag.x, flag.y - 7.2 * zoom);
          ctx.closePath();
          ctx.fill();
          /* لافتة صغيرة */
          ctx.fillStyle = "#eff6ff";
          const sy = flag.y + 3.4 * zoom;
          ctx.fillRect(flag.x - 6.5 * zoom, sy, 13 * zoom, 3.4 * zoom);
          ctx.fillStyle = "#1e3a8a";
          ctx.font = `700 ${2.6 * zoom}px "Noto Sans Arabic", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("مدرسة", flag.x, sy + 1.75 * zoom);
          continue;
        }
        if (cell.b === "hospital") {
          prism(i, j, 17, "#fff1f2", "#fda4af", "#be123d");
          const cross = project(i + 0.5, j + 0.5, 17);
          /* دائرة + صليب أحمر على السطح */
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.ellipse(cross.x, cross.y - 1 * zoom, 5.4 * zoom, 2.7 * zoom, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#dc2626";
          ctx.fillRect(cross.x - 3 * zoom, cross.y - 2.1 * zoom, 6 * zoom, 2.1 * zoom);
          ctx.fillRect(cross.x - 1.05 * zoom, cross.y - 3.15 * zoom, 2.1 * zoom, 4.3 * zoom);
          /* لافتة سبيطار على الواجهة */
          ctx.fillStyle = "#9f1239";
          const faceCx = cross.x;
          const faceCy = cross.y + 8.4 * zoom;
          ctx.fillRect(faceCx - 10 * zoom, faceCy, 20 * zoom, 4.6 * zoom);
          ctx.fillStyle = "#fff1f2";
          ctx.font = `700 ${4.4 * zoom}px "Noto Sans Arabic", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("سبيطار", faceCx, faceCy + 2.35 * zoom);
          continue;
        }
        if (cell.b === "tower") {
          const h = 42 + v * 9;
          /* واجهة زجاجية متدرجة + خطوط الطوابق */
          const cT = project(i + 0.5, j + 0.5, h);
          const cB = project(i + 0.5, j + 0.5, 0);
          const glass = ctx.createLinearGradient(cT.x, cT.y, cB.x, cB.y);
          glass.addColorStop(0, "#bfe3ff");
          glass.addColorStop(0.28, "#6fb6e8");
          glass.addColorStop(0.62, "#2f7fb8");
          glass.addColorStop(1, "#155a8c");
          prism(i, j, h, "#8fd0f7", glass, "#0b4a6f");
          const floors = Math.floor(h / 6.5);
          for (let floor = 1; floor < floors; floor += 1) {
            const fy = cMid.y - ((h * floor) / floors) * zoom;
            ctx.strokeStyle = "rgba(224,242,254,0.5)";
            ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
            ctx.beginPath();
            ctx.moveTo(cMid.x - 7.4 * zoom, fy);
            ctx.lineTo(cMid.x, fy + 3.7 * zoom);
            ctx.lineTo(cMid.x + 7.4 * zoom, fy);
            ctx.stroke();
          }
          /* منارة حمراء توبيل (تبلم) */
          const beaconOn = Math.sin(t / 380 + i * 2 + j) > 0.1;
          if (beaconOn) {
            ctx.fillStyle = "#ef4444";
            ctx.shadowColor = "#ef4444";
            ctx.shadowBlur = 9 * zoom;
            ctx.beginPath();
            ctx.arc(cT.x, cT.y - 3.2 * zoom, 1.7 * zoom, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
          } else {
            ctx.fillStyle = "#7f1d1d";
            ctx.beginPath();
            ctx.arc(cT.x, cT.y - 3.2 * zoom, 1.3 * zoom, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }
      }

      /* جامع الحسن التاني — landmark ثابت على الكورنيش */
      const h2 = project(4.6, 14.6, 0);
      const h2g = ctx.createLinearGradient(h2.x - 16 * zoom, h2.y, h2.x + 16 * zoom, h2.y);
      h2g.addColorStop(0, "#cbd5e1");
      h2g.addColorStop(0.5, "#f1f5f9");
      h2g.addColorStop(1, "#94a3b8");
      ctx.fillStyle = h2g;
      ctx.fillRect(h2.x - 16 * zoom, h2.y - 10 * zoom, 32 * zoom, 10 * zoom);
      /* باب مقوس + نوافذ طويلة */
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.arc(h2.x, h2.y - 2.2 * zoom, 2.6 * zoom, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(h2.x - 2.6 * zoom, h2.y - 2.2 * zoom, 5.2 * zoom, 2.2 * zoom);
      ctx.fillStyle = "#475569";
      for (const wx of [-11, -7.5, 7.5, 11]) {
        ctx.fillRect(h2.x + wx * zoom - 0.8 * zoom, h2.y - 6.4 * zoom, 1.6 * zoom, 4 * zoom);
      }
      /* المئذنة المخططة (أحمر/أبيض) */
      const mg = ctx.createLinearGradient(h2.x - 7 * zoom, h2.y, h2.x - 1 * zoom, h2.y);
      mg.addColorStop(0, "#cbd5e1");
      mg.addColorStop(0.5, "#f8fafc");
      mg.addColorStop(1, "#94a3b8");
      ctx.fillStyle = mg;
      ctx.fillRect(h2.x - 7 * zoom, h2.y - 30 * zoom, 6 * zoom, 22 * zoom);
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(h2.x - 7 * zoom, h2.y - 23.4 * zoom, 6 * zoom, 2.2 * zoom);
      ctx.fillRect(h2.x - 7 * zoom, h2.y - 15.6 * zoom, 6 * zoom, 2.2 * zoom);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(h2.x - 6.4 * zoom, h2.y - 33.4 * zoom, 4.8 * zoom, 2.6 * zoom);
      ctx.beginPath();
      ctx.arc(h2.x - 4 * zoom, h2.y - 8.2 * zoom, 4.6 * zoom, Math.PI, 0);
      ctx.fillStyle = "#059669";
      ctx.fill();

      /* كخليت فالبحر : phare d'El Hank */
      const ph = project(2.2, 16.4, 0);
      const phg = ctx.createLinearGradient(ph.x - 2.4 * zoom, ph.y, ph.x + 2.4 * zoom, ph.y);
      phg.addColorStop(0, "#cbd5e1");
      phg.addColorStop(0.45, "#ffffff");
      phg.addColorStop(1, "#94a3b8");
      ctx.fillStyle = phg;
      ctx.fillRect(ph.x - 2.4 * zoom, ph.y - 26 * zoom, 4.8 * zoom, 26 * zoom);
      ctx.fillStyle = "#dc2626";
      ctx.fillRect(ph.x - 2.4 * zoom, ph.y - 20 * zoom, 4.8 * zoom, 3.4 * zoom);
      ctx.fillRect(ph.x - 2.4 * zoom, ph.y - 12 * zoom, 4.8 * zoom, 3.4 * zoom);
      ctx.fillStyle = "#334155";
      ctx.fillRect(ph.x - 3 * zoom, ph.y - 29.4 * zoom, 6 * zoom, 3.4 * zoom);
      ctx.beginPath();
      ctx.arc(ph.x, ph.y - 29.4 * zoom, 3.2 * zoom, Math.PI, 0);
      ctx.fillStyle = "#fbbf24";
      ctx.fill();

      /* كراين الميناء + حاوية ملونة */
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
      ctx.strokeStyle = "rgba(249,115,22,0.6)";
      ctx.lineWidth = 0.9 * zoom;
      ctx.beginPath();
      ctx.moveTo(crane.x + 6 * zoom, crane.y - 18 * zoom);
      ctx.lineTo(crane.x + 6 * zoom, crane.y - 12 * zoom);
      ctx.stroke();
      ctx.fillStyle = "#0ea5e9";
      ctx.fillRect(crane.x + 4.2 * zoom, crane.y - 12 * zoom, 3.6 * zoom, 2.6 * zoom);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(crane.x - 9 * zoom, crane.y - 2.4 * zoom, 5 * zoom, 2.4 * zoom);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(crane.x - 3.4 * zoom, crane.y - 2.4 * zoom, 5 * zoom, 2.4 * zoom);

      /* السيارات : تمشي فالزفتية حسب الاتجاه */
      const carPalette = ["#dc2626", "#f8fafc", "#111827", "#f59e0b", "#2563eb", "#16a34a", "#a78bfa"];
      const carList: { x: number; y: number; ang: number; c: string }[] = [];
      for (const { i, j, cell } of cells) {
        if (cell.b !== "road") continue;
        const hCar = mulberry32(i * 131 + j * 197 + 41);
        if (hCar() > 0.42) continue;
        const horizontal = (s.grid[j]?.[i - 1]?.b === "road" || s.grid[j]?.[i - 1]?.b === "tram" || s.grid[j]?.[i + 1]?.b === "road" || s.grid[j]?.[i + 1]?.b === "tram");
        const dir = hCar() > 0.5 ? 1 : -1;
        const phase = hCar();
        const raw = (t * 0.000055 * Math.max(s.speed, 0.25) + phase) % 1;
        const pos = dir === 1 ? raw : 1 - raw;
        const aPt = horizontal ? project(i, j + 0.5) : project(i + 0.5, j);
        const bPt = horizontal ? project(i + 1, j + 0.5) : project(i + 0.5, j + 1);
        const cxp = aPt.x + (bPt.x - aPt.x) * pos;
        const cyp = aPt.y + (bPt.y - aPt.y) * pos;
        const ang = Math.atan2(bPt.y - aPt.y, bPt.x - aPt.x) + (dir === -1 ? Math.PI : 0);
        carList.push({ x: cxp, y: cyp, ang, c: carPalette[Math.floor(hCar() * carPalette.length)] });
      }
      for (const car of carList) {
        ctx.save();
        ctx.translate(car.x, car.y - 2.4 * zoom);
        ctx.rotate(car.ang);
        ctx.fillStyle = car.c;
        ctx.beginPath();
        ctx.roundRect(-4.6 * zoom, -1.7 * zoom, 9.2 * zoom, 3.4 * zoom, 1.6 * zoom);
        ctx.fill();
        ctx.fillStyle = "rgba(15,23,42,0.55)";
        ctx.beginPath();
        ctx.roundRect(-1.6 * zoom, -1.35 * zoom, 3.6 * zoom, 2.7 * zoom, 0.9 * zoom);
        ctx.fill();
        ctx.restore();
      }

      /* overlay الليل */
      if (night > 0) {
        ctx.fillStyle = `rgba(7, 10, 30, ${Math.min(0.34, night)})`;
        ctx.fillRect(0, 0, cw, chh);
      }

      /* ===== طبقة الضو (بعد الليل، additive) ===== */
      if (night > 0.06) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        /* بريق نوافذ الدور : النوافذ اللي تسجلات فـ building pass */
        for (const win of litHouseWindows) {
          const gWin = ctx.createRadialGradient(win.x, win.y, 0.3 * zoom, win.x, win.y, 6.2 * zoom);
          gWin.addColorStop(0, `rgba(255, 226, 140, ${0.9 * night})`);
          gWin.addColorStop(1, "rgba(255, 226, 140, 0)");
          ctx.fillStyle = gWin;
          ctx.beginPath();
          ctx.arc(win.x, win.y, 6.2 * zoom, 0, Math.PI * 2);
          ctx.fill();
        }
        /* بركة الضوء تحت كل عمود ضوء */
        for (const { i, j, cell } of cells) {
          if (cell.b !== "road" || (i * 7 + j * 13) % 3 !== 0) continue;
          const lp = project(i + 0.5, j + 0.5, 0);
          const gPool = ctx.createRadialGradient(lp.x, lp.y, 1 * zoom, lp.x, lp.y, 17 * zoom);
          gPool.addColorStop(0, `rgba(255, 209, 102, ${0.42 * night})`);
          gPool.addColorStop(1, "rgba(255, 209, 102, 0)");
          ctx.fillStyle = gPool;
          ctx.beginPath();
          ctx.ellipse(lp.x, lp.y, 17 * zoom, 9 * zoom, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        /* ضوء phare d'El Hank يدور */
        const ph2 = project(2.2, 16.4, 26);
        const beamA = (t / 1100) % (Math.PI * 2);
        for (const off of [0, Math.PI]) {
          const ang = beamA + off;
          const bg = ctx.createLinearGradient(ph2.x, ph2.y, ph2.x + Math.cos(ang) * 130, ph2.y + Math.sin(ang) * 130);
          bg.addColorStop(0, `rgba(254, 240, 138, ${0.55 * night})`);
          bg.addColorStop(1, "rgba(254, 240, 138, 0)");
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.moveTo(ph2.x, ph2.y);
          ctx.lineTo(ph2.x + Math.cos(ang - 0.16) * 130, ph2.y + Math.sin(ang - 0.16) * 130);
          ctx.lineTo(ph2.x + Math.cos(ang + 0.16) * 130, ph2.y + Math.sin(ang + 0.16) * 130);
          ctx.closePath();
          ctx.fill();
        }
        /* ضو السيارات الأمامي */
        for (const car of carList) {
          const fx2 = car.x + Math.cos(car.ang) * 5.4 * zoom;
          const fy2 = car.y - 2.4 * zoom + Math.sin(car.ang) * 5.4 * zoom;
          const gHead = ctx.createRadialGradient(fx2, fy2, 0.2 * zoom, fx2, fy2, 4.6 * zoom);
          gHead.addColorStop(0, `rgba(255, 255, 220, ${0.8 * night})`);
          gHead.addColorStop(1, "rgba(255, 255, 220, 0)");
          ctx.fillStyle = gHead;
          ctx.beginPath();
          ctx.arc(fx2, fy2, 4.6 * zoom, 0, Math.PI * 2);
          ctx.fill();
        }
        /* الهلال الذهبي ديال الجامع يبرق */
        for (const { i, j, cell } of sorted) {
          if (cell.b !== "mosque") continue;
          const cM = project(i + 0.5, j + 0.5, 15);
          const gCrescent = ctx.createRadialGradient(cM.x, cM.y - 9.6 * zoom, 0.2 * zoom, cM.x, cM.y - 9.6 * zoom, 7 * zoom);
          gCrescent.addColorStop(0, `rgba(251, 191, 36, ${0.5 * night})`);
          gCrescent.addColorStop(1, "rgba(251, 191, 36, 0)");
          ctx.fillStyle = gCrescent;
          ctx.beginPath();
          ctx.arc(cM.x, cM.y - 9.6 * zoom, 7 * zoom, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      /* طيور النورس فوق البحر */
      const gullSeed = mulberry32(31337);
      ctx.strokeStyle = night > 0.3 ? "rgba(226,232,240,0.65)" : "rgba(15,23,42,0.6)";
      ctx.lineWidth = 1.5;
      for (let gIdx = 0; gIdx < 5; gIdx += 1) {
        const speedG = 0.028 + gIdx * 0.006;
        const gx = ((t * speedG + gullSeed() * (cw + 300)) % (cw + 260)) - 130;
        const gy = chh * 0.13 + Math.sin(t / 1150 + gIdx * 1.9) * 22 + gIdx * 9;
        const flap = Math.sin(t / 150 + gIdx * 2.4) * 3.2;
        ctx.beginPath();
        ctx.moveTo(gx - 5.4, gy);
        ctx.quadraticCurveTo(gx - 2, gy - 3.4 - flap, gx, gy);
        ctx.quadraticCurveTo(gx + 2, gy - 3.4 - flap, gx + 5.4, gy);
        ctx.stroke();
      }

      /* vignette سينمائية */
      const vg = ctx.createRadialGradient(cw / 2, chh * 0.42, chh * 0.35, cw / 2, chh * 0.55, Math.max(cw, chh) * 0.75);
      vg.addColorStop(0, "rgba(8,10,22,0)");
      vg.addColorStop(1, "rgba(8,10,22,0.42)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, cw, chh);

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
