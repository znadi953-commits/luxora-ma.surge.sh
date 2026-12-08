/* Zin Reels Factory — noyau partagé (pur, sans IO) : parse de sous-titres,
   moments heuristiques déterministes, coercition JSON LLM. Utilisé par la
   route /api/reels/analyze ; la logique d'analyse complète (probe ffmpeg,
   rendu, QC) vit dans tools/reels_factory/reels.py (local / runner). */

export interface Cue {
  start: number;
  end: number;
  text: string;
}

export interface ReelMoment {
  index: number;
  start: number;
  end: number;
  hook: string;
  score: number;
  why: string;
}

const TS_RE = /(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})/;

function parseTs(raw: string): number | null {
  const m = TS_RE.exec(raw.trim());
  if (!m) return null;
  const h = m[1] ? Number(m[1]) : 0;
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4].padEnd(3, "0").slice(0, 3));
  if (![h, min, sec, ms].every(Number.isFinite)) return null;
  return h * 3600 + min * 60 + sec + ms / 1000;
}

function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, "").replace(/\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
}

/** Parse SRT ou WebVTT. Fail-soft : entrées vides → []. Chevauchements fusionnés par chevauchement strictement croissant. */
export function parseSrt(input: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = input.replace(/\r/g, "").split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const arrow = lines.findIndex((l) => l.includes("-->"));
    if (arrow === -1) continue;
    const [a, b] = lines[arrow].split("-->");
    const start = parseTs(a ?? "");
    const end = parseTs(b ?? "");
    if (start === null || end === null || end <= start) continue;
    const text = stripTags(lines.slice(arrow + 1).join(" "));
    if (text) cues.push({ start, end, text });
  }
  cues.sort((a, b) => a.start - b.start);
  /* merge overlaps */
  const out: Cue[] = [];
  for (const cue of cues) {
    const last = out[out.length - 1];
    if (last && cue.start < last.end) {
      last.end = Math.max(last.end, cue.end);
      last.text = `${last.text} ${cue.text}`.slice(0, 400);
    } else out.push({ ...cue });
  }
  return out;
}

export function formatTs(t: number): string {
  const s = Math.max(0, Math.floor(t));
  const h = Math.floor(s / 3600);
  const min = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function tsOfLoose(raw: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[,.](\d{1,3}))?$/.exec(raw.trim());
  if (!m) return null;
  const h = m[1] ? Number(m[1]) : 0;
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = m[4] ? Number(m[4].padEnd(3, "0").slice(0, 3)) : 0;
  if (sec >= 60 || min >= 60) return null;
  return h * 3600 + min * 60 + sec + ms / 1000;
}

/** Transcript horodaté ([01:23] texte / 01:23 texte / (00:01:23)) → cues. null si pas de timecodes exploitables. */
export function parseTimestampedTranscript(input: string): Cue[] | null {
  const lines = input.replace(/\r/g, "").split("\n");
  const rows: { t: number; text: string }[] = [];
  const lineRe = /(?:^|[\s\[\(])((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[,.]\d{1,3})?(?:\]|\))?\s*[-–—]?\s*/;
  let hits = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const m = lineRe.exec(line);
    const t = m ? tsOfLoose(m[1]) : null;
    if (t === null) continue;
    const text = stripTags(line.replace(lineRe, ""));
    if (text) {
      rows.push({ t, text });
      hits += 1;
    }
  }
  if (hits < 3 || hits < lines.filter((l) => l.trim()).length * 0.25) return null;
  rows.sort((a, b) => a.t - b.t);
  const cues: Cue[] = [];
  for (let i = 0; i < rows.length; i++) {
    const start = rows[i].t;
    const end = i + 1 < rows.length ? rows[i + 1].t : rows[i].t + 4;
    cues.push({ start, end: Math.max(end, start + 0.5), text: rows[i].text });
  }
  return cues;
}

const EXCITE_RE = /(!|\?!|ha{2,}|wah+|oulallah|wtf|wow|enfin|crazy|incroyable|unbelievable|lmaooo?|lol|😂|🤯|😱|🔥|ههه)/gi;
const CLIMAX_RE = /\b(enfin|finalement|alors|boom|bam|oh my|oh mon dieu|non mais|attends|regardez|look at|watch this|that's it|voilà)\b/gi;

function countMatches(re: RegExp, text: string): number {
  re.lastIndex = 0;
  return text.match(re)?.length ?? 0;
}

export interface HeuristicOptions {
  count?: number;
  minSeconds?: number;
  maxSeconds?: number;
}

/** Score déterministe d'une fenêtre de cues : rythme de parole + marqueurs d'excitation + densité. */
export function scoreWindow(cues: Cue[], start: number, end: number): { score: number; why: string } {
  const dur = Math.max(0.5, end - start);
  const inside = cues.filter((c) => c.end > start && c.start < end);
  const text = inside.map((c) => c.text).join(" ");
  const words = text.split(/\s+/).filter(Boolean).length;
  const wps = words / dur;
  const excite = countMatches(EXCITE_RE, text) + countMatches(CLIMAX_RE, text);
  const pace = Math.min(1, wps / 3.0); /* 3 mots/s ≈ débit soutenu */
  const density = Math.min(1, inside.length / (dur / 2.5)); /* un cue toutes les ~2.5s = riche */
  const payoff = Math.min(1, excite / 3);
  const raw = 0.35 * pace + 0.2 * density + 0.45 * payoff;
  const score = Math.round(raw * 100);
  const parts = [
    `${wps.toFixed(1)} mots/s`,
    `${inside.length} répliques`,
    excite > 0 ? `${excite} marqueur(s) d'excitation` : "aucun marqueur d'excitation",
  ];
  return { score, why: `Fenêtre ${dur.toFixed(0)}s · ${parts.join(" · ")}` };
}

export function heuristicMoments(cues: Cue[], options: HeuristicOptions = {}): ReelMoment[] {
  const count = Math.min(9, Math.max(1, options.count ?? 3));
  const minSec = options.minSeconds ?? 15;
  const maxSec = options.maxSeconds ?? 45;
  if (cues.length === 0) return [];
  const candidates: { start: number; end: number; score: number; why: string }[] = [];
  for (let i = 0; i < cues.length; i++) {
    const start = cues[i].start;
    /* ferme la fenêtre sur une frontière de cue entre minSec et maxSec */
    for (let j = i; j < cues.length; j++) {
      const end = cues[j].end;
      const dur = end - start;
      if (dur < minSec) continue;
      if (dur > maxSec) break;
      const { score, why } = scoreWindow(cues, start, end);
      candidates.push({ start, end, score, why });
      break; /* une fenêtre par frontière de départ suffit */
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.start - b.start);
  const picked: typeof candidates = [];
  for (const cand of candidates) {
    if (picked.length >= count) break;
    if (cand.score < 25) break;
    if (picked.some((p) => cand.start < p.end && p.start < cand.end)) continue; /* chevauchement */
    picked.push(cand);
  }
  picked.sort((a, b) => a.start - b.start);
  return picked.map((p, index) => {
    const firstText = cues.find((c) => c.start >= p.start - 0.25)?.text ?? "";
    const hookWords = firstText.split(/\s+/).filter(Boolean).slice(0, 8).join(" ");
    return {
      index: index + 1,
      start: Math.round(p.start * 10) / 10,
      end: Math.round(p.end * 10) / 10,
      hook: hookWords ? hookWords.charAt(0).toUpperCase() + hookWords.slice(1) : "Moment à clipper",
      score: p.score,
      why: p.why,
    };
  });
}

const FENCE_RE = /```(?:json)?\s*([\s\S]*?)```/i;
const ARRAY_RE = /\[[\s\S]*\]/;

/** Coercition fail-soft d'une réponse LLM (JSON strict ou entouré) → moments bornés. */
export function coerceMoments(raw: string, duration: number, maxCount = 6): ReelMoment[] {
  let text = raw.trim();
  const fenced = FENCE_RE.exec(text);
  if (fenced) text = fenced[1].trim();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    const arr = ARRAY_RE.exec(text);
    if (arr) {
      try {
        parsed = JSON.parse(arr[0]);
      } catch {
        parsed = null;
      }
    }
  }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { moments?: unknown[] }).moments)
      ? ((parsed as { moments: unknown[] }).moments as unknown[])
      : null;
  if (!list) return [];
  const out: ReelMoment[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const start = Number(rec.start);
    const end = Number(rec.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (start < 0 || end > duration + 0.5 || end - start < 5 || end - start > 90) continue;
    const hook = String(rec.hook ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
    const why = String(rec.why ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
    const score = Math.max(0, Math.min(100, Math.round(Number(rec.score) || 60)));
    out.push({ index: 0, start: Math.round(start * 10) / 10, end: Math.round(end * 10) / 10, hook: hook || "Moment à clipper", score, why: why || "Sélection du modèle" });
    if (out.length >= maxCount) break;
  }
  out.sort((a, b) => a.start - b.start);
  out.forEach((m, i) => {
    m.index = i + 1;
  });
  return out;
}

/** SRT chunké (groupes de mots) pour une fenêtre — captions de renfort pour le rendu local. */
export function cuesToChunkedSrt(cues: Cue[], start: number, end: number, maxWords = 3): string {
  const inside = cues.filter((c) => c.end > start && c.start < end);
  const lines: string[] = [];
  let seq = 0;
  for (const cue of inside) {
    const local = (t: number) => Math.max(0, t - start);
    const words = cue.text.split(/\s+/).filter(Boolean);
    const total = words.length;
    const dur = Math.max(0.4, cue.end - cue.start);
    for (let i = 0; i < total; i += maxWords) {
      const chunk = words.slice(i, i + maxWords);
      const f0 = i / total;
      const f1 = Math.min(1, (i + chunk.length) / total);
      const t0 = local(cue.start + f0 * dur);
      const t1 = local(cue.start + f1 * dur);
      if (t1 - t0 < 0.15) continue;
      seq += 1;
      lines.push(String(seq));
      lines.push(`${srtTs(t0)} --> ${srtTs(t1)}`);
      lines.push(chunk.join(" "));
      lines.push("");
    }
  }
  return lines.join("\n");
}

function srtTs(t: number): string {
  const h = Math.floor(t / 3600);
  const min = Math.floor((t % 3600) / 60);
  const sec = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}
