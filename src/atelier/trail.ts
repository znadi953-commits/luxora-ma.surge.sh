import { createHash } from "node:crypto";

import type { AtelierRun, Mission } from "./types";

/* La piste — qui a produit quoi, avec quelles entrées, et quel contrôle l'a validé.
 *
 * C'est le trou « supervision » de l'article, côté preuve : un orchestrateur qui délègue sans laisser
 * de trace ne permet pas de dire « ce défaut vient de là ». Il permet seulement de dire « on ne sait
 * pas ». Une piste par livrable répond à quatre questions, et rien de plus :
 *
 *   1. quel outil a produit le fichier, et par quelle entrée (empreinte, pas le prompt entier) ;
 *   2. quand, et avec quelle version du code (le commit, quand Vercel le donne) ;
 *   3. ce qui est sorti : type, URL, taille — de quoi retrouver le fichier ;
 *   4. quel contrôle est passé, et son verdict réel, pas un « ok » de politesse.
 *
 * Règle de conduite : une mission non livrée apparaît quand même, avec son état. Une piste qui cache
 * une ligne est une piste fausse.
 */

export type TrailCheck = {
  tool: string;
  /** "vert" | "rouge" | "non contrôlé" */
  verdict: string;
  note: string;
};

export type TrailEntry = {
  id: string;
  kind: string;
  tool: string;
  /** short, stable fingerprint of the arguments — never the whole prompt */
  fingerprint: string;
  /** how many bytes of arguments the tool received, so a truncated brief is visible */
  argsBytes: number;
  state: string;
  output: { kind: string; url?: string; bytes?: number } | null;
  checks: TrailCheck[];
};

/** the deployment the run happened on. A CLI deploy has no commit, so the deployment id is used
 *  instead of pretending there is none — and neither is invented when both are missing. */
export function codeVersion(): string {
  const sha = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").trim();
  if (sha) return `le commit ${sha.slice(0, 7)}`;
  const deployment = (process.env.VERCEL_DEPLOYMENT_ID ?? "").trim();
  if (deployment) return `le déploiement ${deployment}`;
  return "";
}

function fingerprintOf(args: Record<string, unknown>): { fingerprint: string; argsBytes: number } {
  const json = JSON.stringify(args ?? {});
  return {
    fingerprint: createHash("sha256").update(json).digest("hex").slice(0, 12),
    argsBytes: Buffer.byteLength(json, "utf8"),
  };
}

function outputOf(mission: Mission): TrailEntry["output"] {
  const artifact = mission.artifact;
  if (!artifact) return null;
  return {
    kind: artifact.kind,
    url: artifact.url,
    bytes: artifact.html
      ? Buffer.byteLength(artifact.html, "utf8")
      : artifact.text
        ? Buffer.byteLength(artifact.text, "utf8")
        : undefined,
  };
}

export function buildTrail(run: AtelierRun): TrailEntry[] {
  return run.missions.map((mission) => {
    const { fingerprint, argsBytes } = fingerprintOf(mission.args ?? {});
    const checks: TrailCheck[] = run.audits
      .filter((audit) => audit.target === mission.id)
      .map((audit) => ({
        tool: audit.tool || "—",
        verdict: audit.kind === "none" ? "non contrôlé" : audit.ok ? "vert" : "rouge",
        note: audit.note,
      }));
    return {
      id: mission.id,
      kind: mission.kind,
      tool: mission.tool || "— (brief remis à l'agent)",
      fingerprint,
      argsBytes,
      state: mission.state,
      output: outputOf(mission),
      checks,
    };
  });
}

/** the trail as the report prints it: one line per deliverable, the checks underneath */
export function trailMarkdown(run: AtelierRun): string[] {
  const trail = buildTrail(run);
  if (!trail.length) return [];

  const version = codeVersion();
  const lines = [
    "## La piste",
    "",
    version
      ? `Course exécutée sur ${version}. Chaque empreinte est un sha256 tronqué des entrées de l'outil : deux missions identiques ont la même empreinte, et le prompt n'est pas recopié ici.`
      : "Course exécutée hors d'un déploiement : aucune version de code n'est attachée, et la piste ne prétend pas le contraire.",
    "",
    "| livrable | outil | empreinte | entrée | sortie | état |",
    "|---|---|---|---|---|---|",
    ...trail.map((entry) => {
      const output = entry.output
        ? `${entry.output.kind}${entry.output.bytes ? ` ${Math.round(entry.output.bytes / 1024)} Ko` : ""}${entry.output.url ? ` · ${entry.output.url}` : ""}`
        : "rien";
      return `| ${entry.id} | ${entry.tool} | \`${entry.fingerprint}\` | ${entry.argsBytes} o | ${output} | ${entry.state} |`;
    }),
    "",
  ];

  const withChecks = trail.filter((entry) => entry.checks.length);
  if (withChecks.length) {
    lines.push("**Contrôles attachés au livrable :**", "");
    for (const entry of withChecks) {
      for (const check of entry.checks) {
        lines.push(`- **${entry.id}** · \`${check.tool}\` → ${check.verdict} — ${check.note}`);
      }
    }
  } else {
    lines.push("**Contrôles attachés au livrable :** aucun — rien n'a été relu automatiquement dans cette course.");
  }
  return lines;
}
