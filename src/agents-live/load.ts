import { dbConfigured, ensureSchema, query, t } from "@/db";

import { LIVE_AGENTS, type LiveAgent } from "./manifest";
import { STUDIO_AGENTS } from "./studio-catalog";

/* Server-side loader for the agents-live roster. Reads the live_agents table (seeded by the
   migration in src/db/index.ts). Falls back to the bundled manifest on any failure — the room
   must always render, even mid-migration or without DATABASE_URL. */

const COMMON =
  "Tu parles français et tu peux répondre en darija marocaine si le message est en darija ou en arabe. " +
  "Réponses COURTES (2 à 5 phrases maximum), ton naturel, voix parlée, pas de listes à puces sauf si on te le demande. " +
  "JAMAIS de chiffres inventés : si tu ne sais pas, dis-le simplement. " +
  "Le contexte : Zin AI Studio, un studio marocain d’agents IA (vidéo, image, voix, pubs locales). Sois concret et utile. ";

type Row = {
  id: string;
  sort: number;
  name_fr: string;
  name_ar: string;
  role_fr: string | null;
  role_ar: string | null;
  mission: string | null;
  voice: string | null;
  color: string | null;
  glow: string | null;
  skills: unknown;
  starters: unknown;
  system: string | null;
  boss: boolean | null;
};

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).slice(0, 12);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.map(String).slice(0, 12) : [];
    } catch {
      return [];
    }
  }
  return [];
}

let cache: { at: number; agents: LiveAgent[] } | null = null;
const TTL_MS = 60_000;

export async function loadLiveAgents(): Promise<LiveAgent[]> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.agents;
  if (!dbConfigured()) return [...LIVE_AGENTS.map((a) => ({ domain: "technique", ...a })), ...STUDIO_AGENTS];
  try {
    await ensureSchema();
    const rows = await query<Row>(
      `select id, sort, name_fr, name_ar, role_fr, role_ar, mission, voice, color, glow, skills, starters, system, boss from ${t("live_agents")} order by sort asc`,
    );
    const agents: LiveAgent[] = rows
      .filter((row) => row.id && row.name_fr && row.name_ar)
      .map((row) => ({
        id: String(row.id),
        order: Number(row.sort) || 0,
        nameFr: String(row.name_fr),
        nameAr: String(row.name_ar),
        roleFr: String(row.role_fr ?? ""),
        roleAr: String(row.role_ar ?? ""),
        mission: String(row.mission ?? ""),
        voice: String(row.voice ?? "Kore"),
        color: String(row.color ?? "#fbbf24"),
        glow: String(row.glow ?? "rgba(251,191,36,.25)"),
        skills: asStringArray(row.skills),
        starters: asStringArray(row.starters),
        system: COMMON + String(row.system ?? ""),
        boss: Boolean(row.boss),
        domain: "technique",
        keywords: [String(row.id).toLowerCase(), String(row.name_fr ?? "").toLowerCase(), ...asStringArray(row.skills).map((skill) => skill.toLowerCase())].filter(Boolean),
      }));
    /* les 48 du studio (chat) rejoints à l'équipe technique — Zin Live = TOUT le studio */
    const full = [...(agents.length > 0 ? agents : LIVE_AGENTS).map((a) => ({ domain: "technique", ...a })), ...STUDIO_AGENTS];
    cache = { at: now, agents: full };
    return full;
  } catch {
    return [...LIVE_AGENTS.map((a) => ({ domain: "technique", ...a })), ...STUDIO_AGENTS];
  }
}
