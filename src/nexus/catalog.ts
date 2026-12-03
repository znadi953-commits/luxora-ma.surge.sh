/* ZIN NEXUS — every thing in one place, counted not guessed.
 *
 * Numbers come from the repo: sitemap (PLACES.length), conversion catalog, system checks, MCP.
 * TOOLS/CEO counts are the published catalogue totals — hard-coded to avoid pulling a server
 * module (agent/tools) into a client bundle, which Next forbids (it drags in gallery/headers).
 * If the catalog grows, update the constants here; the page states them explicitly.
 */

import { PLACES, SECTIONS } from "@/nav/sitemap";

/* Known totals — mirror the source-of-truth registries (2026-11-07):
 *  TOOLS from src/agent/tools.ts = 66, CEO catalog = 42 tools over 5 departments,
 *  conversion routes 72, system checks 9, MCP tools 9, graph nodes 8.
 * PLACES.length is live (88); publicRoutes is from src/app/sitemap.ts (28 public locs).
 * No number invented — each constant names its registry.
 */
export const NEXUS_STATS = {
  routes: PLACES.length, // live: sitemap PLACES.length (89)
  publicRoutes: 30,
  agentTools: 66,
  ceoTools: 42,
  departments: 5,
  graphNodes: 8,
  conversionRoutes: 72,
  systemChecks: 14,
  mcpTools: 9,
  sections: SECTIONS.length, // live: SECTIONS.length
} as const;

export type NexusAgent = {
  id: string;
  name: string;
  role: string;
  href: string;
  accent: string;
  tools: number;
  status: "live" | "ready" | "beta";
  does: string;
  cannot: string;
  badge: string;
};

export const NEXUS_AGENTS: readonly NexusAgent[] = [
  {
    id: "zin",
    name: "ZIN",
    role: "Agent unique — 6 capacités",
    href: "/agent",
    accent: "#d1fe17",
    tools: 66,
    status: "live",
    does: "Planifie, appelle les 66 outils, vérifie et rend un résultat utilisable. Chaque étape facturée.",
    cannot: "Ne décide pas à ta place : une action qui coûte attend ton OK.",
    badge: "66 outils · vérifié",
  },
  {
    id: "team",
    name: "Agent Team",
    role: "Graphe 8 nœuds — planner / researcher / worker / critic",
    href: "/agents",
    accent: "#22d3ee",
    tools: 8,
    status: "live",
    does: "Graphe checkpointé, HITL, chaque run rejouable. Dry-run gratuit sans token.",
    cannot: "Un stop attend ton yes — il ne contourne pas l'humain.",
    badge: "8 nœuds · checkpoint",
  },
  {
    id: "ceo",
    name: "ZIN CEO",
    role: "5 départements — 42 outils réels",
    href: "/ceo",
    accent: "#a78bfa",
    tools: 42,
    status: "live",
    does: "BUILD/DESIGN/GROW/MAKE/RUN — routage LLM ou mots-clés étiqueté, traces par course.",
    cannot: "Le modèle choisit dans la liste fermée — il n'invente ni prix ni chiffre.",
    badge: "42 outils · 5 deps",
  },
  {
    id: "lead",
    name: "Lead Catcher",
    role: "Répond <60s · qualifie · book",
    href: "/lead-catcher",
    accent: "#f472b6",
    tools: 3,
    status: "live",
    does: "WhatsApp/IG/site/form → chaud/tiède/froid → RDV Google/Cal.com + rappels 24h/2h.",
    cannot: "N'invente aucun prix promo — sinon ESCALADE.",
    badge: "3 packs · live demo",
  },
  {
    id: "doctor",
    name: "Site Doctor",
    role: "Audit passif A→F + protection",
    href: "/site-doctor",
    accent: "#60a5fa",
    tools: 8,
    status: "live",
    does: "Headers/SSL/.env/DMARC avec preuve, grade A→F, fixes Nginx/Apache/Cloudflare.",
    cannot: "Jamais 100% safe — il réduit le risque et alerte. Pas un pentest.",
    badge: "8 familles · A→F",
  },
  {
    id: "system",
    name: "Système",
    role: "Console commune — 9 checks",
    href: "/system",
    accent: "#34d399",
    tools: 14,
    status: "live",
    does: "Agents/mémoire/outils/MCP/A2A/RAG 768-d/SOP/FinOps — 14 contrôles déterministes sans modèle.",
    cannot: "Un contrôle qui dépend d'un modèle est une opinion — ici ce sont des preuves.",
    badge: "14 checks · public",
  },
  {
    id: "tier1",
    name: "Gouvernance Tier 1",
    role: "SOP multi-clients · FinOps MAD · Reçus SHA-256",
    href: "/tier1",
    accent: "#38bdf8",
    tools: 5,
    status: "live",
    does: "Catalogue prix Darija/AR/FR sans invention, plafonds 99/199/299 MAD, HITL Telegram signé & pont ACP n8n.",
    cannot: "N'accorde aucune remise hors catalogue et bloque toute écriture n8n sans approbation humaine.",
    badge: "5 moteurs · A2A",
  },
  {
    id: "apex",
    name: "Apex Face",
    role: "Parle à l'agent en voix",
    href: "/apex",
    accent: "#fb7185",
    tools: 1,
    status: "ready",
    does: "Tête qui bouge pendant qu'il parle — 3 questions gratuites sans compte.",
    cannot: "Voix = navigateur — un très vieux téléphone peut abandonner.",
    badge: "voix · 3 essais",
  },
] as const;

export type NexusToolGroup = {
  section: string;
  label: string;
  note: string;
  icon: string;
  count: number;
};

export const TOOL_GROUPS: readonly NexusToolGroup[] = SECTIONS.map((s) => ({
  section: s.id,
  label: s.label,
  note: s.note,
  icon: s.icon,
  count: PLACES.filter((p) => p.section === s.id).length,
}));

export const QUICK_ACTIONS = [
  { id: "chat", label: "Chat", desc: "Parle à Zin", href: "/chat", icon: "chat", hotkey: "C" },
  { id: "agents", label: "Agents", desc: "Graphe 8 nœuds", href: "/agents", icon: "agent", hotkey: "A" },
  { id: "lead", label: "Leads", desc: "Lead Catcher", href: "/lead-catcher", icon: "leads", hotkey: "L" },
  { id: "doctor", label: "Doctor", desc: "Audit site", href: "/site-doctor", icon: "shield", hotkey: "D" },
  { id: "studio", label: "Studio", desc: "Image & vidéo", href: "/studio", icon: "image", hotkey: "S" },
  { id: "terminal", label: "Terminal", desc: "1 ligne = 1 action", href: "/terminal", icon: "terminal", hotkey: "T" },
] as const;

/* Featured tools — a curated subset for the one-page spotlight */
export const FEATURED_TOOLS: readonly { name: string; href: string; tag: string }[] = [
  { name: "Content Engine", href: "/content", tag: "1 idée → 30 pièces" },
  { name: "Leads", href: "/leads", tag: "Google Maps → CSV" },
  { name: "Diagnostic", href: "/diagnostic", tag: "3 agents · rapport PDF" },
  { name: "Séquence e-mail", href: "/sequence", tag: "6 étapes · 12 messages" },
  { name: "Périmètre", href: "/perimetre", tag: "8 branches · 30 lignes" },
  { name: "Convert", href: "/convert", tag: "72 routes · 11 moteurs" },
  { name: "Montage", href: "/montage", tag: "157 styles · éditeur" },
  { name: "Vérifier trucage", href: "/verify", tag: "deepfake · voix clonée" },
] as const;
