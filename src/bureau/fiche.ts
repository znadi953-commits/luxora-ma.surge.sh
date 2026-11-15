import { bestMatch, plan, ROLES, type CmdId, type RoleId } from "./roles";

/* La fiche — l'objet que le receveur accepte.
 *
 * Une idée, un prompt, un plan, un bout de code : le même geste. On la garde telle quelle, on calcule
 * son empreinte, on la découpe en lignes, et pour chaque ligne on dit **à qui** elle s'adresse. Ce
 * qui ne s'adresse à personne est compté comme refusé — jamais glissé en douce vers un rôle qui n'a
 * rien à en faire.
 *
 * Ce que cette fiche n'est pas : un modèle. Aucun appel réseau ici. C'est un découpage déterministe,
 * et il est reproductible : la même fiche donne toujours la même empreinte et les mêmes étapes.
 */

export type FicheLine = {
  texte: string;
  role: RoleId | null;
  command: CmdId | null;
  /** the reason it goes there, or why it goes nowhere */
  why: string;
};

export type Fiche = {
  texte: string;
  /** SHA-256 of the normalised text, first 16 hex — the same fiche always gives the same print */
  empreinte: string;
  objectif: string;
  lignes: FicheLine[];
  adressables: number;
  refusees: number;
  /** what will be checked once it has run — written before, not after */
  controles: string[];
};

/** the shortest normalisation that still keeps the meaning: spaces, case, invisible characters */
export function normalise(text: string): string {
  return text.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().toLowerCase();
}

export async function empreinte(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalise(text));
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].slice(0, 8).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  /* sans WebCrypto (vieux runtime) : une somme déterministe, annoncée comme telle */
  let hash = 2166136261;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `fnv-${hash.toString(16).padStart(8, "0")}`;
}

export function decouper(text: string): FicheLine[] {
  const lines = text
    .split(/\n+|(?<=[.;!?])\s+/)
    .map((line) => line.replace(/^\s*(?:[-•*]|\d+[).])\s*/, "").trim())
    .filter((line) => line.length > 2);

  return lines.map((line) => {
    const match = bestMatch(line);
    if (!match) return { texte: line, role: null, command: null, why: "aucune commande du bureau ne répond à cette ligne" };
    const role = ROLES.find((entry) => entry.id === match.role);
    const command = role?.commands.find((entry) => entry.id === match.command);
    return { texte: line, role: match.role, command: match.command, why: command?.runs ?? "" };
  });
}

/** what "it worked" will mean for this fiche — decided before running, so it cannot be reworded after */
export function controlesDe(lignes: FicheLine[], steps: number): string[] {
  const controls = [
    "chaque étape rend une ligne et le nom de la fonction qui a tourné",
    "aucun chiffre affiché ne vient d'un modèle",
  ];
  if (lignes.some((line) => line.role === "chercheuse")) controls.push("toute source citée porte une URL réellement lue");
  if (lignes.some((line) => line.role === "generatif")) controls.push("tout texte du modèle est étiqueté « écrit par un modèle »");
  if (lignes.some((line) => line.role === "codeur")) controls.push("aucune revue ne prétend avoir compilé");
  controls.push(`la boucle s'arrête à ${steps} étape(s) maximum, et au premier échec`);
  return controls;
}

export async function lire(text: string): Promise<Fiche> {
  const lignes = decouper(text);
  const adressables = lignes.filter((line) => line.role).length;
  const steps = plan(text).length;
  return {
    texte: text.trim().slice(0, 2_000),
    empreinte: await empreinte(text),
    objectif: lignes[0]?.texte.slice(0, 160) ?? text.trim().slice(0, 160),
    lignes: lignes.slice(0, 12),
    adressables,
    refusees: lignes.length - adressables,
    controles: controlesDe(lignes, Math.min(steps || 1, 6)),
  };
}

/* La mémoire du bureau n'est pas un historique de conversation : ce sont les fichiers du dépôt qui
 * portent une date. Trois sources, toutes lisibles dans le code, aucune reconstituée de souvenir. */
export const ARCHIVES: { where: string; what: string }[] = [
  { where: "src/atlas/gates.json", what: "le compte des vérifications, écrit par les portiers à chaque tournée" },
  { where: "src/services/manifests.ts", what: "les neuf offres, leurs outils, leurs refus" },
  { where: "src/services/catalog.ts", what: "les prix et les délais publiés" },
  { where: "src/bureau/roles.ts", what: "qui fait quoi dans ce bureau, et ce que chacun refuse de faire" },
  { where: "reports/", what: "les captures et les rapports datés" },
];
