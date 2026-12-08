import { dbConfigured, one, query, t } from "@/db";

/* Mémoire longue durée des agents (batch 15, 2026-12-09).
 *
 * Implémentation HONNÊTE des fiches « How AI Agents Work » / « Types of Memory
 * in AI Agents » (Lead Gen Man, Pinterest — sourcées par le propriétaire) :
 *   semantic   = faits durables (le studio connaît X, le client préfère Y) ;
 *   episodic   = événements vécus (le 2026-12-08, l'audit Z a trouvé Q) ;
 *   procedural = savoir-faire (comment faire un tel audit, un tel déploiement).
 *
 * Ce que c'est : une table Postgres (le Neon déjà connecté à l'app), avec un
 * index plein texte (tsvector 'simple' — fonctionne pour FR/AR/EN sans
 * stemming). Ce que ce n'EST PAS : une base vectorielle — aucun fournisseur
 * d'embeddings n'est branché en production ; prétendre le contraire serait
 * un mensonge de plus. Pour passer aux vecteurs : ajouter une colonne
 * vector(768) + pgvector quand une clé d'embeddings existera en prod.
 *
 * chat_memories (souvenirs des VISITEURS, relus par le chat) existe déjà et
 * n'est pas touchée ici : agent_memory est la mémoire du STUDIO et de ses
 * agents, partagée entre Zin Live, le graphe et les sessions futures.
 */

export type AgentMemoryKind = "semantic" | "episodic" | "procedural";
export type AgentMemoryRow = {
  id: number;
  kind: AgentMemoryKind;
  scope: string;
  text: string;
  source: string;
  created_at: string;
};

const KINDS = new Set<AgentMemoryKind>(["semantic", "episodic", "procedural"]);
const MAX_TEXT = 2000;
const MAX_LIMIT = 20;

export function memoryPersistable(): boolean {
  return dbConfigured();
}

export async function saveAgentMemory(input: {
  text: string;
  kind?: string;
  scope?: string;
  source?: string;
}): Promise<{ ok: boolean; id?: number; reason?: string }> {
  const text = (input.text ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
  if (text.length < 10) return { ok: false, reason: "too-short" };
  const kind = (KINDS.has(input.kind as AgentMemoryKind) ? input.kind : "semantic") as AgentMemoryKind;
  const scope = (input.scope ?? "global").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40) || "global";
  const source = (input.source ?? "").slice(0, 120);
  if (!dbConfigured()) return { ok: false, reason: "no-database" };
  try {
    const row = await one<{ id: number | string }>(
      `insert into ${t("agent_memory")} (kind, scope, text, source) values ($1, $2, $3, $4) returning id`,
      [kind, scope, text, source],
    );
    return { ok: true, id: row?.id != null ? Number(row.id) : undefined };
  } catch {
    return { ok: false, reason: "insert-failed" };
  }
}

export async function searchAgentMemory(
  queryText: string,
  opts: { kind?: string; limit?: number } = {},
): Promise<AgentMemoryRow[]> {
  const q = (queryText ?? "").trim().slice(0, 200);
  if (q.length < 2 || !dbConfigured()) return [];
  const kind = KINDS.has(opts.kind as AgentMemoryKind) ? (opts.kind as AgentMemoryKind) : undefined;
  const limit = Math.min(Math.max(opts.limit ?? 8, 1), MAX_LIMIT);
  try {
    const sql = `select id, kind, scope, text, source, created_at,
                        ts_rank(fts, websearch_to_tsquery('simple', $1)) as rank
                   from ${t("agent_memory")}
                  where fts @@ websearch_to_tsquery('simple', $1)${kind ? " and kind = $2" : ""}
                  order by rank desc, id desc
                  limit ${limit}`;
    return await query<AgentMemoryRow>(sql, kind ? [q, kind] : [q]);
  } catch {
    /* ponctuation-only query or tsquery parser hiccup — never crash the agent */
    return [];
  }
}

export async function listAgentMemory(opts: { kind?: string; limit?: number } = {}): Promise<AgentMemoryRow[]> {
  if (!dbConfigured()) return [];
  const kind = KINDS.has(opts.kind as AgentMemoryKind) ? (opts.kind as AgentMemoryKind) : undefined;
  const limit = Math.min(Math.max(opts.limit ?? 10, 1), MAX_LIMIT);
  try {
    return await query<AgentMemoryRow>(
      `select id, kind, scope, text, source, created_at
         from ${t("agent_memory")}${kind ? " where kind = $1" : ""}
        order by created_at desc limit ${limit}`,
      kind ? [kind] : [],
    );
  } catch {
    return [];
  }
}

export async function forgetAgentMemory(id: number | string): Promise<boolean> {
  const n = Number(id);
  if (!Number.isFinite(n) || n <= 0 || !dbConfigured()) return false;
  try {
    const rows = await query<{ id: number | string }>(`delete from ${t("agent_memory")} where id = $1 returning id`, [Math.floor(n)]);
    return rows.length > 0;
  } catch {
    return false;
  }
}
