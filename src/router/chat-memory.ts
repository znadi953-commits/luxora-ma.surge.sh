import { query, t } from "@/db";

/* « Designed to improve over time » — les trois mécanismes réels du chat,
   sans prétendre ré-entraîner quoi que ce soit :
 *
 * 1. Mémoire du visiteur — ce qu'un utilisateur connecté apprend au chat
 *    (« retiens que… », « je m'appelle… », « mon projet… ») est gardé dans
 *    chat_memories, relu à chaque nouvelle session et injecté au système.
 *    Le visiteur peut la relire (« qu'est-ce que tu retiens de moi ? ») et
 *    l'effacer (« oublie tout ») — les trois gestes sont déterministes.
 * 2. Journal de qualité — chaque correction publique du Critic et chaque
 *    correction explicite d'un visiteur part dans chat_quality_log : c'est
 *    la matière première des fiches de révision du propriétaire.
 * 3. Examens rejoués — voir chat-exams.ts (batterie fixe scorée et datée).
 *
 * Tout est borné : 20 souvenirs par visiteur, texte tronqué, et rien n'est
 * mémorisé sans un geste explicite (ou le schéma nom/projet annoncé). */

const MAX_MEMORIES = 20;

export type MemoryRow = { id: number; text: string; created_at: string };

export async function listMemories(userId: string): Promise<MemoryRow[]> {
  try {
    return await query<MemoryRow>(
      `select id, text, created_at from ${t("chat_memories")} where user_id = $1 order by created_at desc limit ${MAX_MEMORIES}`,
      [userId],
    );
  } catch {
    return [];
  }
}

export async function addMemory(userId: string, text: string): Promise<boolean> {
  const clean = text.replace(/\s+/g, " ").trim().slice(0, 400);
  if (clean.length < 3) return false;
  try {
    const existing = await listMemories(userId);
    if (existing.some((m) => m.text.toLowerCase() === clean.toLowerCase())) return true;
    if (existing.length >= MAX_MEMORIES) {
      await query(`delete from ${t("chat_memories")} where id = $1`, [existing[existing.length - 1].id]);
    }
    await query(`insert into ${t("chat_memories")} (user_id, text) values ($1, $2)`, [userId, clean]);
    return true;
  } catch {
    return false;
  }
}

export async function clearMemories(userId: string): Promise<number> {
  try {
    const rows = await query<{ count: string }>(
      `with d as (delete from ${t("chat_memories")} where user_id = $1 returning 1) select count(*)::text as count from d`,
      [userId],
    );
    return Number(rows[0]?.count ?? 0);
  } catch {
    return 0;
  }
}

/* ─────────────── les trois gestes, reconnus déterministiquement ─────────────── */

export const RECALL_INTENT =
  /(qu['’]?est-ce que tu (retiens|sais|te souviens)|what do you (remember|know) about me|شنو (كتتفكر|كتعرف) عليا|شنو تتفكر علي|ماذا تتذكر عني|chno katتفكر|شنو حافظ عليا)/i;

export const FORGET_INTENT =
  /(\b(oublie|oubliez|efface|supprime)\b[\s\S]{0,30}(tout|mémoire|souvenirs|ce que tu sais)|forget (everything|all|what you know)|امسح (كلشي|الذاكرة)|انسى (كلشي|كل شيء)|nsa kolchi|oublie-moi)/i;

const REMEMBER_TRIGGER =
  /(?:retiens(?:\s+bien)? que|retiens que|souviens-toi que|remember that|note que|تفكر بلي|تذكر أن|احفظ أن|حفظ بلي|fatker bli|tfker bli|ana كنسمى|اسمي|كنسمى)\s*[:：]?\s*(.+)/i;

const PROFILE_PATTERNS: { re: RegExp; make: (m: RegExpExecArray) => string }[] = [
  { re: /\bje m['’]appelle\s+([A-ZÀ-Ýa-zà-ÿ' -]{2,40})/i, make: (m) => `Le visiteur s'appelle ${m[1].trim()}.` },
  { re: /\bmy name is\s+([A-Za-z' -]{2,40})/i, make: (m) => `Le visiteur s'appelle ${m[1].trim()}.` },
  { re: /(?:^|\s)(?:انا|أنا)\s+(?:كنسمى|اسمي|سميتي)\s+([^\s.,،]{2,30})/, make: (m) => `Le visiteur s'appelle ${m[1].trim()}.` },
  { re: /\bmon projet (?:est|c['’]est)\s+(.{4,200})/i, make: (m) => `Projet du visiteur : ${m[1].trim().slice(0, 200)}` },
  { re: /\bmachrou3i (?:how|هو)\s+(.{4,200})/i, make: (m) => `Projet du visiteur : ${m[1].trim().slice(0, 200)}` },
  { re: /\bmy project is\s+(.{4,200})/i, make: (m) => `Projet du visiteur : ${m[1].trim().slice(0, 200)}` },
];

/** Ce que ce message apprend au chat, ou null. Explicite d'abord, puis les
    deux annonces de profil (nom, projet) que personne ne dit par hasard. */
export function learnFromMessage(message: string): string | null {
  const explicit = REMEMBER_TRIGGER.exec(message);
  if (explicit?.[1] && explicit[1].trim().length >= 3) return explicit[1].trim().slice(0, 400);
  for (const { re, make } of PROFILE_PATTERNS) {
    const m = re.exec(message);
    if (m) return make(m);
  }
  return null;
}

/** Une correction explicite du visiteur (« non, c'est faux », « لا، غلط »…). */
export const CORRECTION_INTENT =
  /(c['’]est faux|ce n['’]est pas (vrai|correct|ça)|tu t['’]es trompé|wrong|incorrect|not correct|لا[،,\s]+(غلط|خطأ|ماشي صحيح)|هذا (غلط|خطأ)|machi s7i7|machي صحيح|ghalat|ghalt)/i;

export async function logQuality(kind: "critic" | "correction", userId: string | null, question: string, detail: string): Promise<void> {
  try {
    await query(`insert into ${t("chat_quality_log")} (user_id, kind, question, detail) values ($1, $2, $3, $4)`, [
      userId,
      kind,
      question.replace(/\s+/g, " ").slice(0, 300),
      detail.replace(/\s+/g, " ").slice(0, 800),
    ]);
  } catch {
    /* le journal ne doit jamais casser une réponse */
  }
}

export type QualityRow = { id: number; kind: string; question: string; detail: string; created_at: string };

export async function listQuality(limit = 50): Promise<QualityRow[]> {
  try {
    return await query<QualityRow>(
      `select id, kind, question, detail, created_at from ${t("chat_quality_log")} order by created_at desc limit $1`,
      [limit],
    );
  } catch {
    return [];
  }
}
