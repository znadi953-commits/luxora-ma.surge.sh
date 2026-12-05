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

/** Supprimer UN souvenir — toujours scopé user_id : on n'efface jamais la mémoire de quelqu'un d'autre. */
export async function deleteMemory(userId: string, id: number): Promise<boolean> {
  try {
    const rows = await query<{ id: number }>(
      `delete from ${t("chat_memories")} where id = $1 and user_id = $2 returning id`,
      [id, userId],
    );
    return rows.length > 0;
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

/* Mémoire de PROJET : les décisions prises sur un projet nommé survivent aux
   sessions comme des souvenirs structurés (« Projet « X » — décision : … »),
   relisibles par projet. C'est la différence entre « je retiens des faits »
   et « je sais où en est chaque projet ». */
const PROJECT_DECISION_PATTERNS: { re: RegExp; make: (m: RegExpExecArray) => string }[] = [
  {
    re: /(?:pour|sur)\s+(?:le\s+|mon\s+)?projet\s+([A-Za-zÀ-ÿ0-9' -]{2,50}?)\s*[:,—-]?\s*(?:on a décidé|nous avons décidé|décision\s*[:：]?|on a choisi|le choix est|on part sur)\s*(?:que\s+|de\s+|d')?(.{4,300})/i,
    make: (m) => `Projet « ${m[1].trim()} » — décision : ${m[2].trim().replace(/\s*(retiens-le|retiens le|note-le|remember it)\.?$/i, "").slice(0, 260)}`,
  },
  {
    re: /\bprojet\s+([A-Za-zÀ-ÿ0-9' -]{2,40}?)\s*[:：]\s*(?:décision|decision|choix|on part sur)\s*[:：]?\s*(.{4,300})/i,
    make: (m) => `Projet « ${m[1].trim()} » — décision : ${m[2].trim().replace(/\s*(retiens-le|retiens le|note-le|remember it)\.?$/i, "").slice(0, 260)}`,
  },
  {
    re: /(?:قررنا|رقرنا|r9rna)\s+(?:في|على|f)?\s*(?:مشروع|projet|machrou3)\s*([A-Za-zÀ-ÿ0-9' -]{2,40}?)\s*[:：]?\s*(?:بلي|أن|bli)?\s*(.{4,300})/i,
    make: (m) => `Projet « ${m[1].trim()} » — décision : ${m[2].trim().replace(/\s*(retiens-le|retiens le|note-le|remember it)\.?$/i, "").slice(0, 260)}`,
  },
];

export const PROJECT_RECALL_INTENT =
  /(?:qu['’]?est-ce qu['’]?(?:on|nous) (?:a|avait|avons|avez) (?:décidé|choisi)|(?:les?\s+)?décisions?\s+(?:pour|sur|du|de)\s+(?:le\s+|mon\s+)?projet|quels?\s+choix\s+(?:pour|sur)\s+(?:le\s+)?projet|شنو قررنا\s+(?:في|على)\s*(?:مشروع|المشروع)|what did we decide\s+(?:for|on)\s+(?:the\s+)?project)\s*[:«"']?\s*([A-Za-zÀ-ÿ0-9' -]{0,50})/i;

export function projectFromRecall(message: string): string | null {
  const m = PROJECT_RECALL_INTENT.exec(message);
  const name = (m?.[1] ?? "")
    .trim()
    .replace(/^(?:pour|sur|du|de)\s+(?:le\s+|mon\s+)?projet\s*[:«"']?\s*/i, "")
    .replace(/^(?:le\s+|mon\s+)?projet\s*[:«"']?\s*/i, "")
    .replace(/[?»"']+$/, "")
    .trim();
  return name.length >= 2 ? name : null;
}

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
  for (const { re, make } of PROJECT_DECISION_PATTERNS) {
    const m = re.exec(message);
    if (m) return make(m);
  }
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

export async function logQuality(kind: "critic" | "correction" | "guardrail", userId: string | null, question: string, detail: string): Promise<void> {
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

/** Résumé déterministe de la mémoire (flèche « Summary » du schéma
    Perception→Brain→Action) : la mémoire brute grandit sans borne, le
    cerveau ne doit pas la relire en entier à chaque message. On déduplique
    (même fait appris deux fois), on garde les faits les plus récents, et
    on plafonne la taille injectée — les anciens faits restent en base et
    ressortent à la demande explicite (« qu'est-ce que tu retiens ? »). */
export function summarizeMemories(rows: MemoryRow[], maxFacts = 8, maxChars = 1_200): string {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const r of [...rows].reverse()) {
    const key = r.text.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(r.text);
  }
  /* Faits d'identité (nom, projet) épinglés en tête : ce sont eux que le
     « Recall » du schéma sert en premier, même s'ils sont anciens. */
  const pinned = unique.filter((t) => /s'appelle|nom est|projet/i.test(t)).slice(0, 2);
  const rest = unique.filter((t) => !pinned.includes(t));
  const facts = [...pinned, ...rest].slice(0, maxFacts);
  let out = facts.map((t) => `- ${t}`).join("\n");
  if (out.length > maxChars) out = out.slice(0, maxChars) + " […]";
  const older = unique.length - facts.length;
  if (older > 0) out += `\n- (+ ${older} souvenir(s) plus ancien(s), consultables à la demande)`;
  return out;
}
