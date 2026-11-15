import { NextResponse } from "next/server";

import { dbConfigured, query, t } from "@/db";
import { prepareQuoteEvent } from "@/events/plan-quote";
import { getLang } from "@/i18n/server";
import { SERVICES, priceLine, serviceById } from "@/services/catalog";

/* POST /api/quote — a client asks for a paid service.
 *
 *   { service, name, contact, need, budget?, dry? }  →  { ok, ref, service, price, next[] }
 *
 * What it does: checks the demand, keeps it if the database is connected, and answers with a
 * reference the person can quote back to us. No account, no password, no card — a client who wants
 * to buy something must not have to sign up to say so.
 *
 * What it does not do: it never says "we received it" unless a row was really written. If the
 * database is down the answer is an error and the page tells the person to send it by hand, with
 * the message already written for them. A form that lies about delivery is worse than no form.
 *
 * GET /api/quote → the offers themselves, so the terminal and the page read one list.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const MINUTE = 60_000;
const SEEN = new Map<string, number[]>();
const PER_HOUR = 6;

function allow(key: string): boolean {
  const now = Date.now();
  const mine = (SEEN.get(key) ?? []).filter((at) => now - at < 60 * MINUTE);
  if (mine.length >= PER_HOUR) return false;
  mine.push(now);
  SEEN.set(key, mine);
  if (SEEN.size > 5_000) SEEN.clear();
  return true;
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** An email, or a phone number that can be dialled from Morocco or abroad. */
export function contactKind(value: string): "email" | "phone" | null {
  if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value)) return "email";
  if (/^\+?[\d\s().-]{8,20}$/.test(value) && value.replace(/\D/g, "").length >= 8) return "phone";
  return null;
}

function reference(): string {
  const body = Math.random().toString(36).slice(2, 6).toUpperCase();
  const when = Date.now().toString(36).slice(-4).toUpperCase();
  return `ZN-${when}-${body}`;
}

export async function GET(): Promise<Response> {
  return NextResponse.json(
    {
      ok: true,
      count: SERVICES.length,
      services: SERVICES.map((service) => ({
        id: service.id,
        name: service.name,
        line: service.line,
        price: service.price,
        priceLine: priceLine(service),
        days: service.days,
        command: service.command,
        /* the page that proves it, and the number of things that are NOT in the box — the two
           things a price page is judged on, so the audit can check them without a browser */
        proof: service.proof.map((link) => link.href),
        includes: service.includes.length,
        notIncluded: service.notIncluded.length,
      })),
    },
    { headers: { "cache-control": "public, max-age=300, s-maxage=3600" } },
  );
}

export async function POST(request: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "send JSON" }, { status: 400 });
  }

  const service = serviceById(clean(body.service, 40));
  if (!service)
    return NextResponse.json(
      { ok: false, error: `Unknown service. One of: ${SERVICES.map((entry) => entry.id).join(", ")}` },
      { status: 400 },
    );

  const name = clean(body.name, 80);
  const contact = clean(body.contact, 120);
  const need = clean(body.need, 900);
  const budget = clean(body.budget, 40);
  const dry = body.dry === true;

  if (name.length < 2) return NextResponse.json({ ok: false, error: "Your name, so we know who we are writing to.", field: "name" }, { status: 400 });
  if (contact.length < 6)
    return NextResponse.json({ ok: false, error: "An email or a phone number — one way to answer you.", field: "contact" }, { status: 400 });
  const kind = contactKind(contact);
  if (!kind) return NextResponse.json({ ok: false, error: "That does not look like an email or a phone number.", field: "contact" }, { status: 400 });
  if (need.length < 10)
    return NextResponse.json({ ok: false, error: "One sentence about what you need — ten characters at least.", field: "need" }, { status: 400 });

  const forward = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  const ref = reference();
  const answer = {
    ok: true,
    ref,
    service: service.id,
    serviceName: service.name,
    price: service.price,
    priceLine: priceLine(service),
    days: service.days,
    checked: true,
    stored: false,
    /* what happens next, in the client's words */
    next: [
      `On garde la référence ${ref} : c'est elle qu'on cite quand on se parle.`,
      `On répond sous un jour ouvré${kind === "phone" ? ", par WhatsApp sur le numéro que vous avez donné" : ", à l'adresse que vous avez donné"}.`,
      service.price
        ? `Prix : ${priceLine(service)}. On confirme le montant exact après un appel de 15 minutes.`
        : "Un outil sur mesure se chiffre après un appel de périmètre — 20 minutes, et vous avez un devis écrit.",
    ],
  };

  if (dry) {
    /* the tests use this: everything is checked, nothing is written */
    return NextResponse.json({ ...answer, stored: false, dry: true });
  }

  if (!allow(forward))
    return NextResponse.json({ ok: false, error: "Six demandes par heure et par adresse — écrivez-nous directement si c'est urgent." }, { status: 429 });

  if (!dbConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error: "La base n'est pas connectée sur cette installation : la demande n'a pas été gardée. Envoyez-la par email avec le texte ci-dessous.",
        draft: `${service.name}\n${name} — ${contact}\n${need}`,
      },
      { status: 503 },
    );
  }

  try {
    const table = t("quotes");
    await query(
      `insert into ${table} (id, service, name, contact, need, budget, price, source, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'new')`,
      [ref, service.id, name, contact, need, budget || null, service.price || null, request.headers.get("x-forwarded-host") ?? "local"],
    );
    /* ── le déclencheur ─────────────────────────────────────────────────────
     * La demande est écrite : on prépare la recherche avant que quiconque ait répondu. Le plan de
     * l'atelier ne coûte rien (recherche publique, tri arithmétique, aucun outil lancé), il a un
     * budget de temps dur, et son échec ne fait JAMAIS échouer le formulaire — le client a sa
     * référence quoi qu'il arrive. */
    const lang = await getLang().catch(() => "fr" as const);
    const plan = await prepareQuoteEvent({
      ref,
      service: service.id,
      need,
      lang,
      budgetMs: 3_500,
    }).catch((error: Error) => ({ ready: false as const, why: error.message.slice(0, 120) }));

    return NextResponse.json({
      ...answer,
      stored: true,
      /* what the studio can read before answering — named for what it is, a preparation */
      plan: plan.ready
        ? { ready: true, picked: plan.picked, missions: plan.missions, sources: plan.sources }
        : { ready: false, why: plan.why },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: `La demande n'a pas pu être enregistrée (${error instanceof Error ? error.message.slice(0, 80) : "erreur"}). Envoyez-la par email avec le texte ci-dessous.`,
        draft: `${service.name}\n${name} — ${contact}\n${need}`,
      },
      { status: 503 },
    );
  }
}
