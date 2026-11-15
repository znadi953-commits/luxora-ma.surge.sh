import type { Lang } from "@/i18n/lang";

/* The atelier's contracts — the shapes a run is made of.
 *
 * One rule decided everything in this folder: the atelier does not invent a tool. Every mission it
 * writes names a tool that already exists in src/agent/tools.ts, with that tool's real signature and
 * that tool's real price. If a kind of deliverable has no tool behind it (writing, an APK), the
 * mission is a `handoff`: a brief handed to the agent, never a fake execution.
 */

/** what the brief asks for. The order is the order the atelier works in. */
export const KINDS = ["text", "image", "video", "film", "site", "app", "algorithm", "plan"] as const;
export type Kind = (typeof KINDS)[number];

export type Brief = {
  /** the subject, in the client's words */
  topic: string;
  /** what the deliverable is for — one sentence, optional */
  goal?: string;
  lang: Lang;
  kinds: Kind[];
  /** minutes the person is willing to let the run take */
  minutes: number;
};

/** one thing the research stage kept, with the reason it was kept */
export type Source = {
  title: string;
  url: string;
  /** the line the source said, kept short enough to read */
  line: string;
  engine: "news" | "wiki" | "vault" | "brain";
};

/** a source that survived the tri, with its arithmetic exposed */
export type Scored = {
  source: Source;
  score: number;
  why: { term: number; depth: number; engine: number; recency: number };
};

/** the idea the atelier proposes: one source, one angle, one score */
export type Idea = {
  id: string;
  title: string;
  angle: string;
  score: number;
  sources: string[];
};

export type MissionState = "planifiee" | "faite" | "ratee" | "passe";

export type Mission = {
  id: string;
  kind: Kind;
  /** "tool" runs a real tool; "handoff" writes a brief for the agent because no tool does it */
  mode: "tool" | "handoff";
  /** the tool name, exactly as TOOLS in src/agent/tools.ts spells it — "" for a handoff */
  tool: string;
  args: Record<string, unknown>;
  /** seconds the tool asks for */
  needs: number;
  /** the features the tool bills, straight from its own cost() */
  costs: string[];
  state: MissionState;
  summary?: string;
  /** what the tool returned, when it returned something the report can carry */
  artifact?: { kind: string; url?: string; html?: string; text?: string };
};

export type AuditKind = "design" | "verify" | "seo" | "none";

export type Audit = {
  target: string;
  kind: AuditKind;
  tool: string;
  ok: boolean;
  note: string;
};

export type StageId = "recherche" | "tri" | "choix" | "missions" | "production" | "audit" | "paquet";
export type StageState = "attente" | "encours" | "fait" | "rate" | "saute";

export type Stage = {
  id: StageId;
  state: StageState;
  /** milliseconds it took, 0 when it has not run */
  ms: number;
  note: string;
};

export type AtelierRun = {
  id: string;
  brief: Brief;
  stages: Stage[];
  sources: Source[];
  scored: Scored[];
  ideas: Idea[];
  picked: Idea | null;
  missions: Mission[];
  audits: Audit[];
  /** the markdown report the person can keep, filled by the last stage */
  report: string;
  /** the execution receipt, in markdown: what ran, what it took, what it cost */
  receipt?: string;
  /** la piste, en markdown : quel outil a produit quel livrable, avec quelle entrée, quel contrôle */
  trail?: string;
  errors: string[];
};

/** the seven stages, in the order they run — the page prints this same list */
export const STAGES: { id: StageId; tools: string[]; what: string }[] = [
  {
    id: "recherche",
    tools: ["web_search", "read_deep", "study_vault", "brain_search"],
    what: "Quatre moteurs à la fois : le web (actualité + encyclopédie), la lecture longue d'une source, la bibliothèque du studio et les notes déjà apprises.",
  },
  { id: "tri", tools: [], what: "Chaque source reçoit une note calculée : recouvrement avec le sujet, profondeur, nature du moteur, fraîcheur. Le détail est affiché." },
  { id: "choix", tools: [], what: "L'idée la mieux notée gagne, avec l'angle qu'elle apporte — pas la plus flatteuse, la mieux étayée." },
  { id: "missions", tools: [], what: "Une mission par livrable demandé. Chaque mission nomme un outil réel, sa signature et son prix." },
  { id: "production", tools: ["generate_image", "generate_video", "build_website", "make_film", "scaffold", "run_code"], what: "Les missions d'outil s'exécutent, une par une, avec le temps et le coût annoncés à l'avance." },
  { id: "audit", tools: ["design_review", "verify", "seo_audit"], what: "Ce qui a été produit est relu par les trois portes du studio : design, vérification des promesses, SEO." },
  { id: "paquet", tools: [], what: "Un rapport markdown, les liens des livrables, et les échecs nommés au lieu d'être cachés." },
];
