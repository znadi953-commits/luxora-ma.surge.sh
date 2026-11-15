/* Le diagnostic — les faits qu'on lit sur un site, et les règles qui en tirent des constats.
 *
 * Trois agents, un seul passage réseau :
 *   1. lecture   — ce que la page dit d'elle-même : titres, images, vidéos, formulaires, poids ;
 *   2. failles   — ce que la page laisse ouvert : en-têtes absents, contenu mixte, fichiers exposés ;
 *   3. correctifs — chaque constat reçoit le bout de configuration qui le ferme, et un script à
 *                   faire tourner chez soi pour revérifier sans nous.
 *
 * Le contrat de ce module : aucune donnée inventée. Chaque constat porte la preuve observée
 * (l'en-tête manquant, l'URL en 200, le compte d'images sans alt). Si la page ne répond pas, il n'y a
 * pas de rapport — il y a une erreur, et elle est dite.
 */

export type Severity = "critical" | "high" | "medium" | "low" | "info" | "ok";

export type Area = "securite" | "contenu" | "performance" | "seo" | "fuite";

export type RuleId =
  | "https"
  | "csp"
  | "hsts"
  | "frame"
  | "nosniff"
  | "referrer"
  | "permissions"
  | "mixed"
  | "banner"
  | "exposed"
  | "securit txt"
  | "img-alt"
  | "video-track"
  | "blank"
  | "form-target"
  | "emails"
  | "third-party"
  | "h1"
  | "description"
  | "slow";

export type Finding = {
  rule: RuleId;
  severity: Severity;
  area: Area;
  /** which agent found it: 1 lecture, 2 failles, 3 correctifs */
  agent: 1 | 2 | 3;
  /** exactement où : l'en-tête, le sélecteur, l'URL, le compte */
  where: string;
  /** ce qui a été observé, sans arrondir */
  evidence: string;
  /** la preuve chiffrée quand il y en a une */
  count?: number;
};

export type Asset = {
  kind: "image" | "video" | "script" | "style" | "form" | "link";
  label: string;
  host?: string;
  problem?: RuleId;
};

export type SiteFacts = {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  ok: boolean;
  ms: number;
  bytes: number;
  https: boolean;
  server: string;
  poweredBy: string;
  title: string;
  description: string;
  lang: string;
  canonical: string;
  viewport: boolean;
  h1: string[];
  headings: { h1: number; h2: number; h3: number };
  images: { total: number; noAlt: number; lazy: number; hosts: string[] };
  videos: { tags: number; embeds: number; tracks: number; hosts: string[] };
  scripts: { total: number; thirdParty: number; noSri: number; inline: number; hosts: string[] };
  styles: { total: number; hosts: string[] };
  forms: { total: number; insecure: number; mailto: number };
  links: { internal: number; external: number; blank: number; blankUnsafe: number };
  headers: Record<string, string>;
  security: {
    csp: boolean;
    hsts: boolean;
    frame: boolean;
    nosniff: boolean;
    referrer: boolean;
    permissions: boolean;
    coop: boolean;
  };
  mixed: number;
  emails: number;
  /** status = la première réponse, sans suivre de redirection ; final = après une redirection. Un
   *  fichier privé exposé, c'est un 200 **direct** — pas un 307 vers la page de connexion. */
  probes: { path: string; status: number; final: number; note: string }[];
  robots: number;
  sitemap: number;
  assets: Asset[];
  notes: string[];
};

export type Report = {
  url: string;
  generatedAt: string;
  facts: SiteFacts;
  findings: Finding[];
  score: { security: number; content: number; performance: number; total: number };
  counts: { critical: number; high: number; medium: number; low: number };
};
