import { NextResponse } from "next/server";

import { currentUser } from "@/auth/current";
import { claim, dueCount, finish } from "@/events/bus";
import { prepareQuoteEvent } from "@/events/plan-quote";
import type { Brief } from "@/atelier/types";
import type { ServiceId } from "@/services/catalog";

/* POST /api/events/run — le passage du balai sur la file.
 *
 * Le plan Hobby de Vercel n'a pas de cron : plutôt que de faire semblant d'en avoir un, la file est
 * vidée par un appel explicite, protégé par un jeton (`EVENTS_TOKEN`) ou par une session admin.
 * Le formulaire de devis, lui, vide sa propre file à l'instant où il l'alimente — c'est le
 * déclencheur événementiel. Cette route sert aux reprises : un événement tombé pendant une panne.
 *
 * Contre-pression : trois événements par appel, jamais plus. Un événement qui échoue trois fois
 * devient `dead` — il se lit, il ne se rejoue plus.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PER_CALL = 3;

async function allowed(request: Request): Promise<{ ok: boolean; how: string }> {
  const token = (process.env.EVENTS_TOKEN ?? "").trim();
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (token && given && given === token) return { ok: true, how: "token" };
  const user = await currentUser().catch(() => null);
  if (user && user.role === "admin") return { ok: true, how: "admin" };
  return { ok: false, how: token ? "ni jeton valide, ni session admin" : "aucun EVENTS_TOKEN configuré, et pas de session admin" };
}

export async function GET(request: Request) {
  const gate = await allowed(request);
  if (!gate.ok) return NextResponse.json({ error: "Cette file se vide sur autorisation.", why: gate.how }, { status: 401 });
  return NextResponse.json({
    due: await dueCount(),
    perCall: PER_CALL,
    kinds: ["quote.received"],
    note: "POST sur cette même adresse pour vider la file. Trois événements par appel.",
  });
}

export async function POST(request: Request) {
  const gate = await allowed(request);
  if (!gate.ok) return NextResponse.json({ error: "Cette file se vide sur autorisation.", why: gate.how }, { status: 401 });

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  const limit = Math.min(PER_CALL, Math.max(1, Number(body.limit) || PER_CALL));

  const runs: { id: string; ready: boolean; why?: string }[] = [];
  for (let index = 0; index < limit; index += 1) {
    const event = await claim("quote.received");
    if (!event) break;
    const payload = event.payload as { ref?: string; service?: string; need?: string; lang?: string };
    if (!payload.ref || !payload.service) {
      await finish(event.id, "failed", null, "événement incomplet : pas de référence ou pas d'offre");
      runs.push({ id: event.id, ready: false, why: "événement incomplet" });
      continue;
    }
    /* the same handler the form uses — a reprise must do exactly what the first attempt did */
    const prepared = await prepareQuoteEvent({
      ref: String(payload.ref),
      service: payload.service as ServiceId,
      need: String(payload.need ?? ""),
      lang: (payload.lang as Brief["lang"]) ?? "fr",
      budgetMs: 12_000,
    });
    runs.push({ id: event.id, ready: prepared.ready, why: prepared.why });
  }

  return NextResponse.json({
    ran: runs.length,
    runs,
    due: await dueCount(),
    note: runs.length
      ? `Trois événements au plus par appel. ${runs.filter((run) => run.ready).length} plan(s) prêt(s).`
      : "Rien à faire : la file est vide.",
  });
}
