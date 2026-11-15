/* L'architecture — la pile réelle, pas celle d'une plaquette.
 *
 * Quatre planches ont inspiré cette page : une pile en couches avec deux rails verticaux, une boucle
 * d'agent (percevoir → planifier → raisonner → mémoire → agir), une feuille de route en pastilles, et
 * un schéma de collaboration entre agents. Les quatre procédés sont repris ici, mais avec une règle :
 * une couche ne cite que ce qui existe dans ce dépôt et s'ouvre d'un lien. Ce qui n'existe pas est
 * dans la feuille de route, sous « ensuite » ou sous « refusé » — jamais dans la pile.
 */

export type LayerId =
  | "entrees"
  | "experience"
  | "orchestration"
  | "connaissance"
  | "modeles"
  | "outils"
  | "donnees";

export type Part = { label: string; href?: string };

export type Layer = {
  id: LayerId;
  index: number;
  /** les briques de cette couche : un nom, et la page qui le prouve quand il y en a une */
  parts: Part[];
};

export const LAYERS: Layer[] = [
  {
    id: "entrees",
    index: 1,
    parts: [
      { label: "Formulaire de demande", href: "/services#demande" },
      { label: "Adresse à diagnostiquer", href: "/diagnostic" },
      { label: "Capture que vous collez", href: "/atlas" },
    ],
  },
  {
    id: "experience",
    index: 2,
    parts: [
      { label: "Pages publiques", href: "/atlas" },
      { label: "Routes API", href: "/api/diagnostic" },
      { label: "Proxy : qui entre, et comment", href: "/perimetre" },
    ],
  },
  {
    id: "orchestration",
    index: 3,
    parts: [
      { label: "Routeur", href: "/router" },
      { label: "Six agents du contenu", href: "/content" },
      { label: "Un superviseur par campagne", href: "/campaign" },
      { label: "Trois agents du diagnostic", href: "/diagnostic" },
    ],
  },
  {
    id: "connaissance",
    index: 4,
    parts: [
      { label: "RAG maison", href: "/rag" },
      { label: "Le corpus du site", href: "/brain" },
      { label: "Les sources, une par fiche", href: "/learn" },
    ],
  },
  {
    id: "modeles",
    index: 5,
    parts: [
      { label: "Chaîne gratuite, sans clé", href: "/free" },
      { label: "Vos clés, si vous en voulez", href: "/keys" },
      { label: "Prompts versionnés", href: "/prompt" },
    ],
  },
  {
    id: "outils",
    index: 6,
    parts: [
      { label: "Commandes gratuites", href: "/tools" },
      { label: "Sept couches, dont la porte humaine", href: "/automatisation" },
      { label: "La file d'approbation", href: "/queue" },
    ],
  },
  {
    id: "donnees",
    index: 7,
    parts: [
      { label: "Runs et traces", href: "/runs" },
      { label: "Vos comptes, vos clés", href: "/perimetre" },
      { label: "Ce qu'on ne garde pas", href: "/privacy" },
    ],
  },
];

export type RailId = "securite" | "observabilite";

export type Rail = { id: RailId; items: Part[] };

export const RAILS: Rail[] = [
  {
    id: "securite",
    items: [
      { label: "Qui entre", href: "/perimetre" },
      { label: "Ce qu'on refuse", href: "/automation" },
      { label: "Approbation humaine", href: "/queue" },
      { label: "Pas de mot de passe lu", href: "/privacy" },
    ],
  },
  {
    id: "observabilite",
    items: [
      { label: "Traces", href: "/runs" },
      { label: "Coût", href: "/obs" },
      { label: "Qualité", href: "/eval" },
      { label: "Retour dans la boucle", href: "/review" },
    ],
  },
];

/** La boucle d'un agent — le procédé de la troisième planche, appliqué à ce que nos agents font. */
export type CoreId = "entree" | "percevoir" | "planifier" | "raisonner" | "memoire" | "agir" | "sortie";

export const CORE: { id: CoreId; href?: string }[] = [
  { id: "entree", href: "/diagnostic" },
  { id: "percevoir" },
  { id: "planifier" },
  { id: "raisonner" },
  { id: "memoire", href: "/rag" },
  { id: "agir", href: "/automatisation" },
  { id: "sortie", href: "/diagnostic" },
];

/** La feuille de route : trois tons, et aucun ton ne mélange « c'est fait » et « ce serait bien ». */
export type Tone = "livre" | "ensuite" | "refus";

export type StageId =
  | "programmation"
  | "agents"
  | "modeles"
  | "outils"
  | "orchestration"
  | "memoire"
  | "connaissance"
  | "deploiement"
  | "securite";

export type Chip = { label: string; tone: Tone; href?: string };

export const ROADMAP: { id: StageId; chips: Chip[] }[] = [
  {
    id: "programmation",
    chips: [
      { label: "TypeScript", tone: "livre" },
      { label: "Python (scripts)", tone: "livre" },
      { label: "Prompts versionnés", tone: "livre", href: "/prompt" },
    ],
  },
  {
    id: "agents",
    chips: [
      { label: "Trois agents du diagnostic", tone: "livre", href: "/diagnostic" },
      { label: "Six agents du contenu", tone: "livre", href: "/content" },
      { label: "Agent qui publie seul", tone: "refus" },
    ],
  },
  {
    id: "modeles",
    chips: [
      { label: "Chaîne gratuite", tone: "livre", href: "/free" },
      { label: "Vos clés", tone: "livre", href: "/keys" },
      { label: "Modèle affiné maison", tone: "refus" },
    ],
  },
  {
    id: "outils",
    chips: [
      { label: "Commandes gratuites", tone: "livre", href: "/tools" },
      { label: "Sandbox JS", tone: "livre", href: "/sandbox" },
      { label: "Accès navigateur piloté", tone: "refus" },
    ],
  },
  {
    id: "orchestration",
    chips: [
      { label: "Sept couches", tone: "livre", href: "/automatisation" },
      { label: "File humaine", tone: "livre", href: "/queue" },
      { label: "n8n / Make en production", tone: "ensuite" },
    ],
  },
  {
    id: "memoire",
    chips: [
      { label: "Mémoire courte : le run", tone: "livre", href: "/runs" },
      { label: "Mémoire longue : le corpus", tone: "livre", href: "/rag" },
      { label: "Mémoire entre clients", tone: "refus" },
    ],
  },
  {
    id: "connaissance",
    chips: [
      { label: "RAG maison", tone: "livre", href: "/rag" },
      { label: "Recherche plein texte", tone: "livre", href: "/brain" },
      { label: "Index vectoriel externe", tone: "ensuite" },
    ],
  },
  {
    id: "deploiement",
    chips: [
      { label: "Vercel", tone: "livre" },
      { label: "Neon (Postgres)", tone: "livre" },
      { label: "GPU à nous", tone: "ensuite" },
    ],
  },
  {
    id: "securite",
    chips: [
      { label: "SSRF fermé", tone: "livre", href: "/diagnostic" },
      { label: "Trois scans par minute", tone: "livre", href: "/diagnostic" },
      { label: "Scraping de prospects", tone: "refus" },
    ],
  },
];

export const TONES: Tone[] = ["livre", "ensuite", "refus"];
