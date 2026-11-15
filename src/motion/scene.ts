/* Motion scenes: short animated-text videos (titles, kinetic words, lists,
   quotes, promos, outros) drawn on a 2D canvas, frame by frame, from a time
   value alone — so the preview and the exported MP4 are the same pictures.
   The idea follows HeyGen's HyperFrames (HTML → deterministic video), done
   with the browser's own canvas and our own easing curves. */

export type Template = "words" | "title" | "list" | "quote" | "promo" | "outro";
export type Ratio = "9:16" | "1:1" | "16:9";
export type PaletteId = "lime" | "desert" | "sunset" | "ocean" | "candy" | "paper";

export type MotionDoc = {
  template: Template;
  kicker: string;
  lines: string[];
  footer: string;
  palette: PaletteId;
  ratio: Ratio;
  /** 0.7 (slow) … 1.5 (fast) */
  speed: number;
};

export const FPS = 30;
export const SIZES: Record<Ratio, [number, number]> = { "9:16": [720, 1280], "1:1": [720, 720], "16:9": [1280, 720] };

type Palette = { name: string; bg: [string, string, string]; ink: string; accent: string; accentInk: string; dim: string };
export const PALETTES: Record<PaletteId, Palette> = {
  lime: { name: "Lime night", bg: ["#09090a", "#141a06", "#2c3d0a"], ink: "#f3f6ec", accent: "#d1fe17", accentInk: "#141a02", dim: "rgba(243,246,236,0.62)" },
  desert: { name: "Sahara", bg: ["#2a1306", "#7d3510", "#d98a32"], ink: "#fff5e8", accent: "#ffd9a0", accentInk: "#3a1a06", dim: "rgba(255,245,232,0.7)" },
  sunset: { name: "Sunset", bg: ["#170a1c", "#5a1838", "#f0623a"], ink: "#fff6ef", accent: "#ffd166", accentInk: "#2b0f10", dim: "rgba(255,246,239,0.7)" },
  ocean: { name: "Atlantic", bg: ["#02121d", "#073349", "#0f7290"], ink: "#eefaff", accent: "#5ef2d6", accentInk: "#03221d", dim: "rgba(238,250,255,0.68)" },
  candy: { name: "Candy", bg: ["#22094d", "#7429b8", "#ff5fa2"], ink: "#ffffff", accent: "#ffe14d", accentInk: "#2a1300", dim: "rgba(255,255,255,0.72)" },
  paper: { name: "Paper", bg: ["#f5f1e8", "#ece5d6", "#e0d6c2"], ink: "#151413", accent: "#e2442f", accentInk: "#ffffff", dim: "rgba(21,20,19,0.6)" },
};

export const TEMPLATES: Array<{ id: Template; label: string; hint: string; kicker: string; lines: string; footer: string }> = [
  { id: "words", label: "Kinetic words", hint: "Each line pops word by word — for Reel hooks and on-screen text", kicker: "Small label (optional)", lines: "One line per screen", footer: "Last words / handle (optional)" },
  { id: "title", label: "Title card", hint: "A big title that rises in, a line under it", kicker: "Small label above", lines: "Title, then the line under it", footer: "Bottom text (optional)" },
  { id: "list", label: "List / steps", hint: "Numbered points that appear one by one", kicker: "List title", lines: "One point per line", footer: "Bottom text (optional)" },
  { id: "quote", label: "Quote", hint: "A sentence typed out letter by letter", kicker: "Small label (optional)", lines: "The quote (one or more lines)", footer: "Who said it" },
  { id: "promo", label: "Promo / price", hint: "Product, a price that pops, the offer, the ask", kicker: "Brand or shop", lines: "Product, price, offer details", footer: "The ask (e.g. Commandez maintenant · lien en bio)" },
  { id: "outro", label: "Outro / follow", hint: "Your call to action and handle to end a video", kicker: "Small label (optional)", lines: "The call to action", footer: "@yourhandle" },
];

/* ── easing ── */
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const outCubic = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const inOutCubic = (x: number) => {
  const v = clamp01(x);
  return v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2;
};
const outBack = (x: number) => {
  const v = clamp01(x);
  const c1 = 1.70158;
  return 1 + (c1 + 1) * (v - 1) ** 3 + c1 * (v - 1) ** 2;
};
/** 0 → 1 between a and b */
const span = (t: number, a: number, b: number) => clamp01((t - a) / Math.max(0.0001, b - a));

const ARABIC = /[\u0600-\u06FF\u0750-\u077F]/;
const words = (text: string) => text.split(/\s+/).filter(Boolean);
const readTime = (text: string, speed: number) => Math.min(4.6, Math.max(1.2, 0.85 + words(text).length * 0.34)) / speed;

export function cleanLines(doc: MotionDoc): string[] {
  return doc.lines.map((line) => line.trim()).filter(Boolean).slice(0, 12);
}

/* ── timing ── */
export function duration(doc: MotionDoc): number {
  const lines = cleanLines(doc);
  const s = doc.speed || 1;
  const all = lines.join(" ");
  let total: number;
  switch (doc.template) {
    case "words":
      total = lines.reduce((sum, line) => sum + readTime(line, s), 0) + (doc.footer.trim() ? 1.6 / s : 0.5);
      break;
    case "title":
      total = 1.4 / s + readTime(all, s) + 0.9;
      break;
    case "list":
      total = 0.9 / s + lines.reduce((sum, line) => sum + readTime(line, s) * 0.75, 0) + 1.6 / s;
      break;
    case "quote":
      total = 0.5 + ([...all].length * 0.045) / s + 1.8 / s + (doc.footer.trim() ? 0.6 : 0);
      break;
    case "promo":
      total = 4.6 / s + (lines[2] ? readTime(lines[2], s) * 0.6 : 0);
      break;
    case "outro":
      total = 3.6 / s;
      break;
  }
  return Math.min(30, Math.max(2, Math.round(total * 10) / 10));
}

/* ── text helpers ── */
export type Fonts = { latin: string; arabic: string };

function font(fonts: Fonts, weight: number, size: number) {
  return `${weight} ${Math.round(size)}px ${fonts.latin}, ${fonts.arabic}, system-ui, sans-serif`;
}

/** Wraps text into lines no wider than max at this size. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of words(text)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** Largest size (down from base) at which the text fits in maxLines lines. */
function fit(ctx: CanvasRenderingContext2D, fonts: Fonts, text: string, weight: number, base: number, max: number, maxLines: number) {
  let size = base;
  for (; size > 18; size *= 0.92) {
    ctx.font = font(fonts, weight, size);
    const lines = wrap(ctx, text, max);
    if (lines.length <= maxLines && lines.every((line) => ctx.measureText(line).width <= max)) return { size, lines };
  }
  ctx.font = font(fonts, weight, size);
  return { size, lines: wrap(ctx, text, max) };
}

type Placed = { word: string; x: number; y: number; w: number; index: number };

/** Positions every word of centred lines (right to left for Arabic). */
function place(ctx: CanvasRenderingContext2D, lines: string[], cx: number, top: number, lineHeight: number): Placed[] {
  const space = ctx.measureText(" ").width;
  const placed: Placed[] = [];
  let index = 0;
  lines.forEach((line, row) => {
    const items = words(line);
    const widths = items.map((word) => ctx.measureText(word).width);
    const total = widths.reduce((sum, w) => sum + w, 0) + space * (items.length - 1);
    const rtl = ARABIC.test(line);
    let x = rtl ? cx + total / 2 : cx - total / 2;
    items.forEach((word, i) => {
      const w = widths[i]!;
      if (rtl) x -= w;
      placed.push({ word, x, y: top + row * lineHeight, w, index: index++ });
      x = rtl ? x - space : x + w + space;
    });
  });
  return placed;
}

function drawWord(ctx: CanvasRenderingContext2D, item: Placed, color: string) {
  /* "left" is absolute in canvas, whatever the direction: x is the word's left edge */
  ctx.direction = ARABIC.test(item.word) ? "rtl" : "ltr";
  ctx.textAlign = "left";
  ctx.fillStyle = color;
  ctx.fillText(item.word, item.x, item.y);
}

function centered(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.direction = ARABIC.test(text) ? "rtl" : "ltr";
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ── background ── */
function background(ctx: CanvasRenderingContext2D, w: number, h: number, p: Palette, t: number) {
  const angle = 0.6 + Math.sin(t * 0.25) * 0.25;
  const gx = Math.cos(angle) * h;
  const gy = Math.sin(angle) * h;
  const g = ctx.createLinearGradient(w / 2 - gx / 2, h / 2 - gy / 2, w / 2 + gx / 2, h / 2 + gy / 2);
  g.addColorStop(0, p.bg[0]);
  g.addColorStop(0.65, p.bg[1]);
  g.addColorStop(1, p.bg[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const blobs: Array<[number, number, number, string]> = [
    [0.22 + Math.sin(t * 0.5) * 0.08, 0.28 + Math.cos(t * 0.4) * 0.06, 0.55, p.bg[2]],
    [0.8 + Math.cos(t * 0.35) * 0.07, 0.78 + Math.sin(t * 0.45) * 0.06, 0.5, p.accent],
  ];
  for (const [bx, by, br, color] of blobs) {
    const r = br * Math.max(w, h);
    const radial = ctx.createRadialGradient(bx * w, by * h, 0, bx * w, by * h, r);
    radial.addColorStop(0, hexAlpha(color, 0.22));
    radial.addColorStop(1, hexAlpha(color, 0));
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, w, h);
  }
}

function hexAlpha(color: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/* ── the frame ── */
export function drawFrame(ctx: CanvasRenderingContext2D, doc: MotionDoc, t: number, fonts: Fonts) {
  const [w, h] = SIZES[doc.ratio];
  const p = PALETTES[doc.palette] ?? PALETTES.lime;
  const s = doc.speed || 1;
  const total = duration(doc);
  const lines = cleanLines(doc);
  const unit = Math.min(w, h) / 720; // 1 at 720 px
  const max = w * 0.84;
  const cx = w / 2;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  background(ctx, w, h, p, t);
  ctx.textBaseline = "alphabetic";

  /* fade the whole picture in and out at the ends */
  const fadeOut = 1 - span(t, total - 0.35, total);

  const kicker = (alpha: number, y: number) => {
    if (!doc.kicker.trim()) return;
    ctx.globalAlpha = alpha * fadeOut;
    ctx.font = font(fonts, 700, 26 * unit);
    const text = doc.kicker.trim().toUpperCase();
    const tw = Math.min(max, ctx.measureText(text).width);
    roundRect(ctx, cx - tw / 2 - 18 * unit, y - 32 * unit, tw + 36 * unit, 46 * unit, 23 * unit);
    ctx.fillStyle = hexAlpha(p.accent, 0.16);
    ctx.fill();
    centered(ctx, text, cx, y, p.accent);
  };
  const footer = (alpha: number, y: number, pill = false) => {
    if (!doc.footer.trim()) return;
    ctx.globalAlpha = alpha * fadeOut;
    const { size, lines: rows } = fit(ctx, fonts, doc.footer.trim(), 700, (pill ? 40 : 34) * unit, max * 0.9, 2);
    ctx.font = font(fonts, 700, size);
    if (pill) {
      const tw = Math.max(...rows.map((row) => ctx.measureText(row).width));
      roundRect(ctx, cx - tw / 2 - 26 * unit, y - size * 1.05, tw + 52 * unit, size * 1.15 * rows.length + size * 0.55, size * 0.9);
      ctx.fillStyle = p.accent;
      ctx.fill();
    }
    rows.forEach((row, i) => centered(ctx, row, cx, y + i * size * 1.15, pill ? p.accentInk : p.dim));
  };

  switch (doc.template) {
    case "words": {
      let at = 0;
      kicker(outCubic(span(t, 0, 0.4)), h * 0.16);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const len = readTime(line, s);
        const start = at;
        at += len;
        if (t < start - 0.01 || t > at + 0.3) continue;
        const exit = i < lines.length - 1 || doc.footer.trim() ? outCubic(span(t, at - 0.12, at + 0.22)) : 0;
        const { size, lines: rows } = fit(ctx, fonts, line, 800, (doc.ratio === "16:9" ? 92 : 100) * unit, max, doc.ratio === "16:9" ? 3 : 5);
        ctx.font = font(fonts, 800, size);
        const lh = size * 1.12;
        const top = h / 2 - ((rows.length - 1) * lh) / 2 + size * 0.35 - exit * 90 * unit;
        const placed = place(ctx, rows, cx, top, lh);
        const per = Math.min(0.3, (len * 0.55) / Math.max(1, placed.length)) || 0.2;
        /* the word that just landed wears the accent colour, one at a time */
        const latest = t < start + placed.length * per + 0.25 ? Math.floor((t - start) / per) : -1;
        for (const item of placed) {
          const k = span(t, start + item.index * per, start + item.index * per + 0.28);
          if (k <= 0) continue;
          const scale = 0.6 + 0.4 * outBack(k);
          const current = item.index === Math.min(latest, placed.length - 1);
          ctx.save();
          ctx.globalAlpha = clamp01(k * 1.6) * (1 - exit) * fadeOut;
          ctx.translate(item.x + item.w / 2, item.y - size * 0.35);
          ctx.scale(scale, scale);
          ctx.translate(-(item.x + item.w / 2), -(item.y - size * 0.35));
          drawWord(ctx, item, current ? p.accent : p.ink);
          ctx.restore();
        }
      }
      if (doc.footer.trim()) footer(outCubic(span(t, at - 0.05, at + 0.45)), h / 2 + 10 * unit, true);
      break;
    }
    case "title": {
      const title = lines[0] ?? "";
      const sub = lines.slice(1).join(" ");
      kicker(outCubic(span(t, 0.05, 0.5)), h * 0.5 - 170 * unit);
      const { size, lines: rows } = fit(ctx, fonts, title, 800, (doc.ratio === "16:9" ? 104 : 96) * unit, max, 3);
      ctx.font = font(fonts, 800, size);
      const lh = size * 1.08;
      const top = h * 0.5 - ((rows.length - 1) * lh) / 2 - 10 * unit;
      const placed = place(ctx, rows, cx, top, lh);
      placed.forEach((item) => {
        const k = outCubic(span(t, 0.25 + item.index * 0.09 / s, 0.75 + item.index * 0.09 / s));
        ctx.save();
        ctx.globalAlpha = k * fadeOut;
        ctx.translate(0, (1 - k) * 46 * unit);
        drawWord(ctx, item, p.ink);
        ctx.restore();
      });
      const barK = inOutCubic(span(t, 0.75 / s, 1.25 / s));
      const barW = Math.min(max, 220 * unit) * barK;
      ctx.globalAlpha = fadeOut;
      ctx.fillStyle = p.accent;
      roundRect(ctx, cx - barW / 2, top + (rows.length - 1) * lh + size * 0.42 + 14 * unit, Math.max(1, barW), 8 * unit, 4 * unit);
      ctx.fill();
      if (sub) {
        const fitted = fit(ctx, fonts, sub, 500, 40 * unit, max * 0.92, 3);
        ctx.font = font(fonts, 500, fitted.size);
        const k = outCubic(span(t, 1.0 / s, 1.5 / s));
        ctx.globalAlpha = k * fadeOut;
        fitted.lines.forEach((row, i) => centered(ctx, row, cx, top + (rows.length - 1) * lh + size * 0.42 + 80 * unit + i * fitted.size * 1.25 + (1 - k) * 20 * unit, p.dim));
      }
      footer(outCubic(span(t, 1.3 / s, 1.8 / s)), h * 0.88);
      break;
    }
    case "list": {
      const heading = doc.kicker.trim();
      let y0 = h * (doc.ratio === "9:16" ? 0.22 : 0.17);
      if (heading) {
        const fitted = fit(ctx, fonts, heading, 800, 64 * unit, max, 2);
        ctx.font = font(fonts, 800, fitted.size);
        const k = outCubic(span(t, 0, 0.5));
        ctx.globalAlpha = k * fadeOut;
        fitted.lines.forEach((row, i) => centered(ctx, row, cx, y0 + i * fitted.size * 1.1 - (1 - k) * 20 * unit, p.ink));
        y0 += fitted.lines.length * fitted.size * 1.1 + 40 * unit;
      }
      const available = h * 0.86 - y0;
      const rowH = Math.min(150 * unit, available / Math.max(1, lines.length));
      let at = 0.8 / s;
      lines.forEach((line, i) => {
        const k = outCubic(span(t, at, at + 0.4));
        at += readTime(line, s) * 0.75;
        if (k <= 0) return;
        const y = y0 + i * rowH + rowH * 0.5;
        const left = w * 0.08;
        ctx.globalAlpha = k * fadeOut;
        const badge = Math.min(64 * unit, rowH * 0.62);
        ctx.fillStyle = p.accent;
        ctx.beginPath();
        ctx.arc(left + badge / 2 - (1 - k) * 60 * unit, y - badge * 0.18, badge / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = font(fonts, 800, badge * 0.5);
        centered(ctx, String(i + 1), left + badge / 2 - (1 - k) * 60 * unit, y - badge * 0.18 + badge * 0.18, p.accentInk);
        const fitted = fit(ctx, fonts, line, 700, Math.min(46 * unit, rowH * 0.42), w * 0.92 - left - badge - 24 * unit, 2);
        ctx.font = font(fonts, 700, fitted.size);
        const rtl = ARABIC.test(line);
        ctx.direction = rtl ? "rtl" : "ltr";
        ctx.textAlign = rtl ? "right" : "left";
        ctx.fillStyle = p.ink;
        const tx = rtl ? w * 0.92 : left + badge + 24 * unit + (1 - k) * 40 * unit;
        fitted.lines.forEach((row, r) => ctx.fillText(row, tx, y + (r - (fitted.lines.length - 1) / 2) * fitted.size * 1.15));
      });
      footer(outCubic(span(t, at, at + 0.5)), h * 0.93);
      break;
    }
    case "quote": {
      const text = lines.join(" ");
      kicker(outCubic(span(t, 0, 0.4)), h * 0.18);
      const markK = outBack(span(t, 0, 0.5));
      ctx.globalAlpha = clamp01(markK) * fadeOut;
      ctx.font = font(fonts, 800, 220 * unit * Math.max(0.01, markK));
      centered(ctx, "“", cx, h * 0.38, p.accent);
      const fitted = fit(ctx, fonts, text, 700, 64 * unit, max, doc.ratio === "16:9" ? 4 : 7);
      ctx.font = font(fonts, 700, fitted.size);
      const chars = Math.floor(span(t, 0.4, 0.4 + ([...text].length * 0.045) / s) * [...text].length);
      let shown = chars;
      const lh = fitted.size * 1.22;
      const top = h * 0.5 - ((fitted.lines.length - 1) * lh) / 2 + fitted.size * 0.3;
      ctx.globalAlpha = fadeOut;
      fitted.lines.forEach((row, i) => {
        const take = [...row].slice(0, Math.max(0, shown)).join("");
        shown -= [...row].length + 1;
        if (take) centered(ctx, take, cx, top + i * lh, p.ink);
      });
      footer(outCubic(span(t, 0.5 + ([...text].length * 0.045) / s, 1.0 + ([...text].length * 0.045) / s)), top + fitted.lines.length * lh + 30 * unit);
      break;
    }
    case "promo": {
      const [product = "", price = "", detail = ""] = lines;
      kicker(outCubic(span(t, 0, 0.4)), h * (doc.ratio === "9:16" ? 0.2 : 0.16));
      const pf = fit(ctx, fonts, product, 800, 88 * unit, max, 3);
      ctx.font = font(fonts, 800, pf.size);
      const pk = outCubic(span(t, 0.15, 0.75));
      const ptop = h * (doc.ratio === "9:16" ? 0.36 : 0.32);
      ctx.globalAlpha = pk * fadeOut;
      pf.lines.forEach((row, i) => centered(ctx, row, cx - (1 - pk) * 80 * unit, ptop + i * pf.size * 1.08, p.ink));
      if (price) {
        const k = outBack(span(t, 0.8 / s, 1.25 / s));
        const by = ptop + pf.lines.length * pf.size * 1.08 + 110 * unit;
        ctx.save();
        ctx.globalAlpha = clamp01(k) * fadeOut;
        ctx.translate(cx, by);
        ctx.rotate(-0.07);
        ctx.scale(Math.max(0.01, k), Math.max(0.01, k));
        const pricefit = fit(ctx, fonts, price, 800, 84 * unit, max * 0.7, 1);
        ctx.font = font(fonts, 800, pricefit.size);
        const tw = ctx.measureText(price).width;
        roundRect(ctx, -tw / 2 - 34 * unit, -pricefit.size * 0.95, tw + 68 * unit, pricefit.size * 1.35, 22 * unit);
        ctx.fillStyle = p.accent;
        ctx.fill();
        centered(ctx, price, 0, pricefit.size * 0.12, p.accentInk);
        ctx.restore();
      }
      if (detail) {
        const df = fit(ctx, fonts, detail, 500, 40 * unit, max * 0.9, 3);
        ctx.font = font(fonts, 500, df.size);
        const k = outCubic(span(t, 1.3 / s, 1.8 / s));
        ctx.globalAlpha = k * fadeOut;
        const dy = h * (doc.ratio === "9:16" ? 0.68 : 0.72);
        df.lines.forEach((row, i) => centered(ctx, row, cx, dy + i * df.size * 1.25 + (1 - k) * 16 * unit, p.dim));
      }
      const pulse = 1 + Math.sin(Math.max(0, t - 2) * 5) * 0.03 * span(t, 2, 2.2);
      ctx.save();
      ctx.translate(cx, h * 0.86);
      ctx.scale(pulse, pulse);
      ctx.translate(-cx, -h * 0.86);
      footer(outCubic(span(t, 1.8 / s, 2.2 / s)), h * 0.86, true);
      ctx.restore();
      break;
    }
    case "outro": {
      const zoom = 1 + t * 0.012;
      ctx.save();
      ctx.translate(cx, h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -h / 2);
      kicker(outCubic(span(t, 0, 0.4)), h * 0.32);
      const text = lines.join(" ");
      const fitted = fit(ctx, fonts, text, 800, 84 * unit, max, 4);
      ctx.font = font(fonts, 800, fitted.size);
      const lh = fitted.size * 1.1;
      const top = h * 0.48 - ((fitted.lines.length - 1) * lh) / 2;
      const placed = place(ctx, fitted.lines, cx, top, lh);
      placed.forEach((item) => {
        const k = outCubic(span(t, 0.2 + item.index * 0.07, 0.7 + item.index * 0.07));
        ctx.save();
        ctx.globalAlpha = k * fadeOut;
        ctx.translate(0, (1 - k) * 40 * unit);
        drawWord(ctx, item, p.ink);
        ctx.restore();
      });
      footer(outBack(span(t, 0.9 / s, 1.4 / s)), top + fitted.lines.length * lh + 70 * unit, true);
      ctx.restore();
      break;
    }
  }
  ctx.restore();
}
