/* src/chatagent/store.ts
 * Moteur Multi-Locataires (Multi-Tenant) de ChatAgent :
 * - Chaque entreprise crée son propre agent, l'entraîne UNIQUEMENT sur ses propres données
 *   (PDF, Excel, Word, PowerPoint, URLs, Catalogue/SOP via RAG-Anything + LightRAG),
 *   et le connecte à ses plateformes (WhatsApp, Telegram, Web Widget, Shopify, n8n, MCP)
 *   et appareils (PC, Mobile, Smartwatch, IoT ESP32/Raspberry Pi, Caisse POS).
 * - Stockage persistant dans Neon Postgres (`company_agents` + `company_agent_docs`)
 *   avec repli mémoire automatique hors-ligne.
 */

import crypto from "node:crypto";

import { dbConfigured, one, query, t } from "@/db";
import { runRagAnything, type Modality } from "@/rag/rag-anything";
import { routeChatComplete, type ChatMessage } from "@/router/engine";

export type DeviceKind = "web" | "mobile" | "watch" | "iot" | "whatsapp" | "pos" | "api";

export interface CompanyAgentRecord {
  id: string;
  slug: string;
  ownerId: string;
  companyName: string;
  agentName: string;
  emoji: string;
  sector: string;
  welcomeMsg: string;
  instructions: string;
  sopRules: string;
  whatsappHandoff: string;
  connectors: string[];
  apiKeyPrefix: string;
  queriesCount: number;
  docsCount: number;
  sources: string[];
  createdAt: string;
}

export interface CompanyDocInput {
  sourceName: string;
  heading?: string;
  modality?: Modality;
  content: string;
}

interface StoredDoc {
  id: string;
  agentId: string;
  sourceName: string;
  heading: string;
  modality: Modality;
  content: string;
  createdAt: string;
}

/* Repli mémoire hors-ligne + agent vitrine prêt à tester immédiatement */
const memAgents = new Map<string, CompanyAgentRecord & { apiKeyHash: string }>();
const memDocs = new Map<string, StoredDoc[]>();

const DEMO_AGENT_ID = "ca_demo_atlas";
const DEMO_SLUG = "atlas-demo";

function seedDemoIfNeeded() {
  if (memAgents.has(DEMO_SLUG)) return;
  const now = new Date().toISOString();
  memAgents.set(DEMO_SLUG, {
    id: DEMO_AGENT_ID,
    slug: DEMO_SLUG,
    ownerId: "public",
    companyName: "Atlas Mobility Maroc",
    agentName: "Salma · Agent Atlas",
    emoji: "🚗",
    sector: "Location & Flotte Auto Connectée",
    welcomeMsg:
      "Salam 👋 Ana Salma, l-agent dyal Atlas Mobility. N9der n3tik les tarifs exacts, la disponibilité, wla n7wlek l conseiller f WhatsApp.",
    instructions:
      "Tu es l'agent officiel d'Atlas Mobility Maroc. Réponds en Darija, Arabe, Français ou Anglais de façon claire et chaleureuse.",
    sopRules:
      "Ne cite que les tarifs présents dans les documents d'Atlas Mobility. Toute remise hors barème ou urgence panne déclenche une escalade vers un conseiller humain.",
    whatsappHandoff: "",
    connectors: ["web-widget", "whatsapp", "rest-api", "watch", "iot"],
    apiKeyPrefix: "ca_demo_",
    apiKeyHash: "",
    queriesCount: 12,
    docsCount: 2,
    sources: ["catalogue-atlas-2026.xlsx", "conditions-assurance-atlas.pdf"],
    createdAt: now,
  });
  memDocs.set(DEMO_AGENT_ID, [
    {
      id: "doc_demo_1",
      agentId: DEMO_AGENT_ID,
      sourceName: "catalogue-atlas-2026.xlsx",
      heading: "Grille Tarifaire Atlas Mobility 2026",
      modality: "table",
      content: `| Modèle | Catégorie | Prix Jour | Caution | Km Inclus | Assistance IoT |
| --- | --- | --- | --- | --- | --- |
| Dacia Sandero BVA | Économique | 290 MAD | 3000 MAD | 250 km/j | GPS + Alerte 24/7 |
| Hyundai Tucson Hybrid | SUV Familial | 590 MAD | 5000 MAD | Illimité | Télémétrie OBD-II |
| Peugeot e-208 | Électrique | 420 MAD | 4000 MAD | 300 km/j | Carte Recharge Incluse |`,
      createdAt: now,
    },
    {
      id: "doc_demo_2",
      agentId: DEMO_AGENT_ID,
      sourceName: "conditions-assurance-atlas.pdf",
      heading: "Conditions & Livraison Aéroport Mohammed V / Casa",
      modality: "text",
      content:
        "Livraison gratuite à l'Aéroport Mohammed V (CMN) et Casablanca Gare Casa-Voyageurs dès 3 jours de location. Permis de conduire de plus de 2 ans requis. Rachat partiel de franchise disponible à 90 MAD/jour.",
      createdAt: now,
    },
  ]);
}

export function slugifyCompany(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return base || "entreprise";
}

function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

function safeParseConnectors(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function createCompanyAgent(input: {
  ownerId?: string;
  companyName: string;
  agentName?: string;
  emoji?: string;
  sector?: string;
  welcomeMsg?: string;
  instructions?: string;
  sopRules?: string;
  whatsappHandoff?: string;
  connectors?: string[];
  initialDocs?: CompanyDocInput[];
}): Promise<{ agent: CompanyAgentRecord; apiKey: string }> {
  seedDemoIfNeeded();

  const companyName = input.companyName.trim().slice(0, 100) || "Mon Entreprise";
  const agentName = (input.agentName?.trim() || `Agent ${companyName}`).slice(0, 80);
  const emoji = (input.emoji?.trim() || "🤖").slice(0, 8);
  const sector = (input.sector?.trim() || "Service Client & Opérations").slice(0, 100);
  const welcomeMsg =
    input.welcomeMsg?.trim().slice(0, 500) ||
    `Salam 👋 Bienvenue chez ${companyName}. Je suis ${agentName}, entraîné sur nos données officielles. Comment puis-je vous aider ?`;
  const instructions =
    input.instructions?.trim().slice(0, 4000) ||
    `Tu es ${agentName}, l'agent IA officiel de l'entreprise ${companyName} (${sector}). Réponds dans la langue du client (Darija, Arabe, Français ou Anglais) uniquement à partir des données vérifiées de ${companyName}.`;
  const sopRules =
    input.sopRules?.trim().slice(0, 2000) ||
    "Zéro prix ni condition inventés hors des documents de l'entreprise. Si une information manque ou si le client demande un humain, propose immédiatement le relais conseiller.";
  const whatsappHandoff = (input.whatsappHandoff?.trim() || "").slice(0, 30);
  const connectors =
    input.connectors && input.connectors.length > 0
      ? input.connectors.slice(0, 12)
      : ["web-widget", "whatsapp", "rest-api", "watch", "iot"];

  const id = `ca_${crypto.randomBytes(6).toString("hex")}`;
  const suffix = crypto.randomBytes(2).toString("hex");
  const slug = `${slugifyCompany(companyName)}-${suffix}`;
  const apiKey = `ca_live_${crypto.randomBytes(16).toString("hex")}`;
  const apiKeyPrefix = apiKey.slice(0, 12);
  const apiKeyHash = hashApiKey(apiKey);
  const ownerId = input.ownerId || "anon";
  const now = new Date().toISOString();

  if (dbConfigured()) {
    try {
      await query(
        `insert into ${t("company_agents")}
         (id, slug, owner_id, company_name, agent_name, emoji, sector, welcome_msg, instructions, sop_rules, whatsapp_handoff, connectors_json, api_key_hash, api_key_prefix, queries_count)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 0)`,
        [
          id,
          slug,
          ownerId,
          companyName,
          agentName,
          emoji,
          sector,
          welcomeMsg,
          instructions,
          sopRules,
          whatsappHandoff,
          JSON.stringify(connectors),
          apiKeyHash,
          apiKeyPrefix,
        ]
      );
    } catch {
      /* bascule mémoire si base momentanément indisponible */
    }
  }

  const record: CompanyAgentRecord & { apiKeyHash: string } = {
    id,
    slug,
    ownerId,
    companyName,
    agentName,
    emoji,
    sector,
    welcomeMsg,
    instructions,
    sopRules,
    whatsappHandoff,
    connectors,
    apiKeyPrefix,
    apiKeyHash,
    queriesCount: 0,
    docsCount: 0,
    sources: [],
    createdAt: now,
  };
  memAgents.set(slug, record);

  if (input.initialDocs && input.initialDocs.length > 0) {
    await addCompanyAgentDocs(slug, input.initialDocs);
  }

  const refreshed = (await getCompanyAgentBySlug(slug)) ?? record;
  return { agent: refreshed, apiKey };
}

export async function addCompanyAgentDocs(
  slug: string,
  docs: CompanyDocInput[]
): Promise<{ added: number; totalDocs: number; sources: string[] }> {
  seedDemoIfNeeded();
  const agent = await getCompanyAgentBySlug(slug);
  if (!agent) throw new Error("Agent introuvable.");

  const valid = docs.filter((d) => d.content && d.content.trim());
  const now = new Date().toISOString();
  const list = memDocs.get(agent.id) ?? [];

  for (const doc of valid.slice(0, 25)) {
    const docId = `cadoc_${crypto.randomBytes(6).toString("hex")}`;
    const sourceName = (doc.sourceName || "document.txt").slice(0, 120);
    const heading = (doc.heading || sourceName).slice(0, 160);
    const modality: Modality = doc.modality ?? "text";
    const content = doc.content.trim().slice(0, 120_000);

    if (dbConfigured() && agent.id !== DEMO_AGENT_ID) {
      try {
        await query(
          `insert into ${t("company_agent_docs")} (id, agent_id, source_name, heading, modality, content)
           values ($1, $2, $3, $4, $5, $6)`,
          [docId, agent.id, sourceName, heading, modality, content]
        );
      } catch {
        /* conserve aussi en mémoire */
      }
    }

    list.push({
      id: docId,
      agentId: agent.id,
      sourceName,
      heading,
      modality,
      content,
      createdAt: now,
    });
  }
  memDocs.set(agent.id, list);

  const updated = await getCompanyAgentBySlug(slug);
  return {
    added: valid.length,
    totalDocs: updated?.docsCount ?? list.length,
    sources: updated?.sources ?? [...new Set(list.map((d) => d.sourceName))],
  };
}

interface DbAgentRow {
  id: string;
  slug: string;
  owner_id: string;
  company_name: string;
  agent_name: string;
  emoji: string;
  sector: string;
  welcome_msg: string;
  instructions: string;
  sop_rules: string;
  whatsapp_handoff: string;
  connectors_json: string;
  api_key_prefix: string;
  queries_count: number;
  created_at: string;
}

export async function getCompanyAgentBySlug(slug: string): Promise<CompanyAgentRecord | null> {
  seedDemoIfNeeded();
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

  if (cleanSlug === DEMO_SLUG) {
    const demo = memAgents.get(DEMO_SLUG)!;
    const dDocs = memDocs.get(DEMO_AGENT_ID) ?? [];
    return {
      ...demo,
      docsCount: dDocs.length,
      sources: [...new Set(dDocs.map((d) => d.sourceName))],
    };
  }

  if (dbConfigured()) {
    try {
      const row = await one<DbAgentRow>(
        `select id, slug, owner_id, company_name, agent_name, emoji, sector, welcome_msg,
                instructions, sop_rules, whatsapp_handoff, connectors_json, api_key_prefix,
                queries_count, created_at::text
         from ${t("company_agents")} where slug = $1`,
        [cleanSlug]
      );
      if (row) {
        const docRows = await query<{ source_name: string }>(
          `select source_name from ${t("company_agent_docs")} where agent_id = $1 order by created_at desc`,
          [row.id]
        );
        return {
          id: row.id,
          slug: row.slug,
          ownerId: row.owner_id,
          companyName: row.company_name,
          agentName: row.agent_name,
          emoji: row.emoji,
          sector: row.sector,
          welcomeMsg: row.welcome_msg,
          instructions: row.instructions,
          sopRules: row.sop_rules,
          whatsappHandoff: row.whatsapp_handoff,
          connectors: safeParseConnectors(row.connectors_json),
          apiKeyPrefix: row.api_key_prefix,
          queriesCount: Number(row.queries_count ?? 0),
          docsCount: docRows.length,
          sources: [...new Set(docRows.map((d) => d.source_name))],
          createdAt: row.created_at,
        };
      }
    } catch {
      /* repli mémoire */
    }
  }

  const mem = memAgents.get(cleanSlug);
  if (!mem) return null;
  const docs = memDocs.get(mem.id) ?? [];
  return {
    ...mem,
    docsCount: docs.length,
    sources: [...new Set(docs.map((d) => d.sourceName))],
  };
}

export async function listCompanyAgents(ownerId?: string): Promise<CompanyAgentRecord[]> {
  seedDemoIfNeeded();
  const results: CompanyAgentRecord[] = [];
  const demo = await getCompanyAgentBySlug(DEMO_SLUG);
  if (demo) results.push(demo);

  if (dbConfigured() && ownerId) {
    try {
      const rows = await query<DbAgentRow>(
        `select id, slug, owner_id, company_name, agent_name, emoji, sector, welcome_msg,
                instructions, sop_rules, whatsapp_handoff, connectors_json, api_key_prefix,
                queries_count, created_at::text
         from ${t("company_agents")}
         where owner_id = $1
         order by created_at desc limit 30`,
        [ownerId]
      );
      for (const row of rows) {
        if (results.some((r) => r.slug === row.slug)) continue;
        const docRows = await query<{ source_name: string }>(
          `select source_name from ${t("company_agent_docs")} where agent_id = $1`,
          [row.id]
        );
        results.push({
          id: row.id,
          slug: row.slug,
          ownerId: row.owner_id,
          companyName: row.company_name,
          agentName: row.agent_name,
          emoji: row.emoji,
          sector: row.sector,
          welcomeMsg: row.welcome_msg,
          instructions: row.instructions,
          sopRules: row.sop_rules,
          whatsappHandoff: row.whatsapp_handoff,
          connectors: safeParseConnectors(row.connectors_json),
          apiKeyPrefix: row.api_key_prefix,
          queriesCount: Number(row.queries_count ?? 0),
          docsCount: docRows.length,
          sources: [...new Set(docRows.map((d) => d.source_name))],
          createdAt: row.created_at,
        });
      }
    } catch {
      /* ignore */
    }
  }

  for (const [slug, mem] of memAgents.entries()) {
    if (slug === DEMO_SLUG || results.some((r) => r.slug === slug)) continue;
    if (!ownerId || mem.ownerId === ownerId || mem.ownerId === "anon") {
      const docs = memDocs.get(mem.id) ?? [];
      results.push({
        ...mem,
        docsCount: docs.length,
        sources: [...new Set(docs.map((d) => d.sourceName))],
      });
    }
  }

  return results;
}

async function loadAgentDocs(agentId: string): Promise<StoredDoc[]> {
  seedDemoIfNeeded();
  if (agentId === DEMO_AGENT_ID) return memDocs.get(DEMO_AGENT_ID) ?? [];

  if (dbConfigured()) {
    try {
      const rows = await query<{
        id: string;
        agent_id: string;
        source_name: string;
        heading: string;
        modality: string;
        content: string;
        created_at: string;
      }>(
        `select id, agent_id, source_name, heading, modality, content, created_at::text
         from ${t("company_agent_docs")}
         where agent_id = $1 order by created_at desc limit 60`,
        [agentId]
      );
      if (rows.length > 0) {
        return rows.map((r) => ({
          id: r.id,
          agentId: r.agent_id,
          sourceName: r.source_name,
          heading: r.heading,
          modality: (["text", "table", "equation", "image"].includes(r.modality)
            ? r.modality
            : "text") as Modality,
          content: r.content,
          createdAt: r.created_at,
        }));
      }
    } catch {
      /* repli mémoire */
    }
  }
  return memDocs.get(agentId) ?? [];
}

/* ── Capture de leads (générique pour tous les agents d'entreprise) ──
   Si le client écrit un numéro marocain (06/07, ou +212/00212) dans sa question —
   par ex. en demandant un rappel via le widget du site ou le formulaire contact —
   le numéro + la question sont stockés dans company_agent_leads (Neon Postgres).
   Aucune capture sans numéro présent. Fire-and-forget : jamais dans le chemin critique. */
export interface CompanyAgentLeadInput {
  agentId: string;
  slug: string;
  phone: string;
  context: string;
}
const memLeads: (CompanyAgentLeadInput & { createdAt: string })[] = [];

export function extractMoroccanPhones(text: string): string[] {
  const flat = text.replace(/[\s().\/_-]/g, "");
  const raw = flat.match(/(?:\+212|00212|0)[67]\d{8}/g) ?? [];
  return [...new Set(raw.map((m) => m.replace(/^(\+212|00212)/, "0")))];
}

export async function saveCompanyAgentLead(lead: CompanyAgentLeadInput): Promise<boolean> {
  if (lead.agentId === DEMO_AGENT_ID) return false;
  const entry = { ...lead, context: lead.context.slice(0, 900), createdAt: new Date().toISOString() };
  if (dbConfigured()) {
    try {
      await query(
        `insert into ${t("company_agent_leads")} (agent_id, slug, phone, context) values ($1, $2, $3, $4)`,
        [entry.agentId, entry.slug, entry.phone.slice(0, 20), entry.context]
      );
      return true;
    } catch {
      /* repli mémoire */
    }
  }
  memLeads.push(entry);
  return true;
}

/* ── Interrogation Multi-Plateformes & Multi-Appareils d'un Agent Entreprise ── */

export async function askCompanyAgent(
  slug: string,
  params: {
    question: string;
    history?: { role: "user" | "assistant"; content: string }[];
    device?: DeviceKind;
    signal?: AbortSignal;
  }
): Promise<{
  ok: true;
  agent: { slug: string; companyName: string; agentName: string; emoji: string };
  device: DeviceKind;
  answer: string;
  escalate: boolean;
  citations: string[];
  ragStats: { docsIndexed: number; unitsMatched: number; crossModalEdges: number };
  model: string;
  ms: number;
}> {
  const started = Date.now();
  const agent = await getCompanyAgentBySlug(slug);
  if (!agent) throw new Error("Agent entreprise introuvable.");

  const device: DeviceKind = params.device ?? "web";
  const docs = await loadAgentDocs(agent.id);

  // Incrémenter compteur de requêtes en tâche de fond
  if (dbConfigured() && agent.id !== DEMO_AGENT_ID) {
    void query(`update ${t("company_agents")} set queries_count = queries_count + 1 where id = $1`, [
      agent.id,
    ]).catch(() => {});
  }

  let contextBlock = "Aucun document d'entreprise encore chargé — réponds uniquement selon les règles générales ci-dessus et propose un conseiller humain pour tout tarif précis.";
  let citations: string[] = [];
  let unitsMatched = 0;
  let crossModalEdges = 0;

  if (docs.length > 0) {
    const ragOut = await runRagAnything({
      question: params.question,
      docs: docs.map((d, idx) => ({
        id: `d${idx + 1}`,
        source: d.sourceName,
        heading: d.heading,
        text: d.content,
        ...(d.modality === "image" ? { forcedModality: "image" as const } : {}),
      })),
      k: device === "watch" || device === "iot" ? 3 : 5,
      synthesize: false,
      signal: params.signal,
    });

    const top = ragOut.stages.reranked;
    unitsMatched = top.length;
    crossModalEdges = ragOut.knowledgeGraph.crossModalEdges;
    citations = [...new Set(top.map((h) => h.source))];

    if (top.length > 0) {
      contextBlock = top
        .map(
          (h) =>
            `[Source: ${h.source} | Section: ${h.heading} | Modalité: ${h.modality}]${
              h.analysis ? `\nStats : ${h.analysis}` : ""
            }\n${h.quote}`
        )
        .join("\n\n---\n\n");
    }
  }

  const conciseDirective =
    device === "watch" || device === "iot"
      ? "\nFORMAT APPAREIL COMPACT (Smartwatch / IoT) : Réponds en 2 phrases courtes maximum (moins de 45 mots), ultra-claires, prêtes à être lues à voix haute sur une montre connectée ou un écran embarqué."
      : "";

  const systemPrompt = [
    agent.instructions,
    `ENTREPRISE : ${agent.companyName} (${agent.sector})`,
    `GARDE-FOUS SOP OBLIGATOIRES : ${agent.sopRules}`,
    "RÈGLE D'ESCALADE : Si le client demande un conseiller humain, une remise hors catalogue, ou signale une urgence critique, ajoute le mot-clé `[ESCALADE]` à la toute fin de ta réponse.",
    conciseDirective,
    `\nDONNÉES PRIVÉES VÉRIFIÉES DE L'ENTREPRISE (${docs.length} document(s)) :\n${contextBlock}`,
  ]
    .filter(Boolean)
    .join("\n");

  const priorTurns: ChatMessage[] = (params.history ?? [])
    .slice(-6)
    .map((t) => ({ role: t.role === "assistant" ? "assistant" : "user", content: String(t.content ?? "").slice(0, 2000) }));

  const done = await routeChatComplete(
    "auto",
    [
      { role: "system", content: systemPrompt },
      ...priorTurns,
      { role: "user", content: params.question.slice(0, 3000) },
    ],
    {
      maxTokens: device === "watch" || device === "iot" ? 520 : 900,
      temperature: 0.2,
      signal: params.signal,
    }
  );

  const rawAnswer = done.content.trim() || "Je transmets votre demande à notre conseiller humain.";
  const escalate =
    /\[ESCALADE\]/i.test(rawAnswer) ||
    /\b(conseiller humain| parler à un humain|مستشار بشري|bghit bnadem|urgent)\b/i.test(params.question);
  const cleanAnswer = rawAnswer.replace(/\s*\[ESCALADE\]\s*/gi, "").trim();

  /* Lead capture: a marocain phone number in the question => stored for the owner (site forms pack everything here). */
  const phones = extractMoroccanPhones(params.question);
  if (phones.length && agent.id !== DEMO_AGENT_ID) {
    for (const phone of phones.slice(0, 2)) {
      void saveCompanyAgentLead({ agentId: agent.id, slug: agent.slug, phone, context: params.question }).catch(() => false);
    }
  }

  return {
    ok: true,
    agent: {
      slug: agent.slug,
      companyName: agent.companyName,
      agentName: agent.agentName,
      emoji: agent.emoji,
    },
    device,
    answer: cleanAnswer,
    escalate,
    citations,
    ragStats: {
      docsIndexed: docs.length,
      unitsMatched,
      crossModalEdges,
    },
    model: done.model,
    ms: Date.now() - started,
  };
}
