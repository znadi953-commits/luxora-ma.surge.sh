import { timingSafeEqual } from "node:crypto";

import { isAdmin, unauthorized, userFromRequest } from "@/auth/current";
import { auditTarget } from "@/security/audit";
import { runCyber } from "@/cyber/run";

/* /api/cyber — l'agent CYBERSECURITY du propriétaire et ses 8 spécialistes.
 *
 * Triple verrou, dans l'ordre :
 *   1. Compte connecté ET rôle admin (le propriétaire, personne d'autre).
 *      Les clients et visiteurs reçoivent 403 — l'outil n'existe pas pour eux.
 *   2. Si le propriétaire a défini CYBER_ACCESS_CODE dans l'environnement,
 *      un second code (« sarout ») est exigé à chaque lancement, comparé en
 *      temps constant. Sans variable définie, le verrou admin seul s'applique.
 *   3. Déclaration de propriété : le corps doit affirmer confirmOwned=true,
 *      et auditTarget refuse de toute façon les hôtes privés/réseaux internes.
 * Défensif uniquement : audit d'exposition et de configuration, DNS public,
 * extraction d'indicateurs depuis un texte fourni. Aucun payload. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const WINDOW_MS = 10 * 60_000;
const LIMIT = 10;
const hits = new Map<string, number[]>();

function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(userId, recent);
  return true;
}

function codeOk(given: unknown): boolean {
  const expected = process.env.CYBER_ACCESS_CODE ?? "";
  if (!expected) return true; /* pas de second verrou défini par le propriétaire */
  if (typeof given !== "string" || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!isAdmin(user)) return Response.json({ error: "Réservé au propriétaire du studio." }, { status: 403 });

  let body: { url?: unknown; confirmOwned?: unknown; code?: unknown; forensicsText?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!codeOk(body.code)) return Response.json({ error: "Code d'accès CYBERSECURITY incorrect." }, { status: 403 });
  if (body.confirmOwned !== true)
    return Response.json({ error: "Déclarez que cet actif vous appartient (confirmOwned) — l'agent n'examine que les actifs du propriétaire." }, { status: 400 });
  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!url) return Response.json({ error: "URL de l'actif manquante." }, { status: 400 });
  const target = await auditTarget(url);
  if (!target.ok) return Response.json({ error: target.error }, { status: 400 });
  if (!allow(user.id)) return Response.json({ error: "Trop de lancements : 10 par 10 minutes maximum." }, { status: 429 });

  const report = await runCyber({
    url: target.url,
    forensicsText: typeof body.forensicsText === "string" ? body.forensicsText : undefined,
  });
  if (!report.ok) return Response.json({ error: report.error }, { status: 400 });
  return Response.json(report);
}
