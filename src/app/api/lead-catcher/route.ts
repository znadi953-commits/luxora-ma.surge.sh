import { NextResponse } from "next/server";

import { buildLeadCatcherPrompt, DEFAULT_BUSINESS, type Business } from "@/lead-catcher/prompt";
import { routeChatComplete, type ChatMessage } from "@/router/engine";

/* POST /api/lead-catcher — l'agent Lead Catcher, branché sur le routeur réel.
 *
 * Aucun outil fantôme : un seul modèle via routeChatComplete (Auto).
 * La page envoie { text, history, business? } et reçoit le JSON du PDF
 * (reply, lang, lead, action, booking) après un parse tolérant.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type HistoryItem = { role: "user" | "assistant"; content: string };
type Body = {
  text?: string;
  history?: HistoryItem[];
  business?: Partial<Business>;
  lang?: string;
};

const LIMIT = new Map<string, { n: number; reset: number }>();
const WINDOW = 60_000;
const MAX_PER_WINDOW = 20;

function allowed(ip: string): boolean {
  const now = Date.now();
  const entry = LIMIT.get(ip);
  if (!entry || entry.reset < now) {
    LIMIT.set(ip, { n: 1, reset: now + WINDOW });
    if (LIMIT.size > 5000) for (const [k, v] of LIMIT) if (v.reset < now) LIMIT.delete(k);
    return true;
  }
  if (entry.n >= MAX_PER_WINDOW) return false;
  entry.n += 1;
  return true;
}

function ipOf(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  return (fwd.split(",")[0] || req.headers.get("x-real-ip") || "local").trim();
}

function asBusiness(partial: unknown): Business {
  const p = (partial ?? {}) as Record<string, string>;
  const pick = (k: keyof Business, fallback: string) =>
    typeof p[k] === "string" && p[k].trim() ? p[k].trim().slice(0, 800) : fallback;
  return {
    nomAgent: pick("nomAgent", DEFAULT_BUSINESS.nomAgent),
    nomBusiness: pick("nomBusiness", DEFAULT_BUSINESS.nomBusiness),
    description: pick("description", DEFAULT_BUSINESS.description),
    services: pick("services", DEFAULT_BUSINESS.services),
    prix: pick("prix", DEFAULT_BUSINESS.prix),
    horaires: pick("horaires", DEFAULT_BUSINESS.horaires),
    adresse: pick("adresse", DEFAULT_BUSINESS.adresse),
    faq: pick("faq", DEFAULT_BUSINESS.faq),
    lienCalendrier: pick("lienCalendrier", DEFAULT_BUSINESS.lienCalendrier),
  };
}

function tryParseJson(raw: string): unknown {
  const clean = raw.replace(/```json|```/g, "").trim();
  // Prend le premier { ... } complet si du texte entoure le JSON
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  const slice = start !== -1 && end !== -1 && end > start ? clean.slice(start, end + 1) : clean;
  try {
    return JSON.parse(slice);
  } catch {
    return null;
  }
}

function normalizeOutput(parsed: unknown, fallbackReply: string): {
  reply: string;
  lang: string;
  lead: { name: string; phone: string; service: string; urgency: string; budget: string; score: string };
  action: string;
  booking: { date: string; time: string };
  raw: unknown;
} {
  const d = (parsed ?? {}) as Record<string, unknown>;
  const lead = (d.lead ?? {}) as Record<string, string>;
  const booking = (d.booking ?? {}) as Record<string, string>;
  const action = typeof d.action === "string" ? d.action.trim().toUpperCase() : "CONTINUE";
  const allowedActions = new Set(["CONTINUE", "BOOK", "ESCALADE", "CLOSE"]);
  const safeAction = allowedActions.has(action) ? action : "CONTINUE";
  const score = typeof lead.score === "string" ? lead.score.toLowerCase() : "inconnu";
  const allowedScores = new Set(["chaud", "tiede", "froid", "inconnu"]);
  return {
    reply: typeof d.reply === "string" && d.reply.trim() ? d.reply.trim().slice(0, 2000) : fallbackReply,
    lang: typeof d.lang === "string" ? d.lang.trim().slice(0, 20) : "fr",
    lead: {
      name: typeof lead.name === "string" ? lead.name.slice(0, 80) : "",
      phone: typeof lead.phone === "string" ? lead.phone.slice(0, 40) : "",
      service: typeof lead.service === "string" ? lead.service.slice(0, 120) : "",
      urgency: typeof lead.urgency === "string" ? lead.urgency.slice(0, 120) : "",
      budget: typeof lead.budget === "string" ? lead.budget.slice(0, 120) : "",
      score: allowedScores.has(score) ? score : "inconnu",
    },
    action: safeAction,
    booking: {
      date: typeof booking.date === "string" ? booking.date.slice(0, 40) : "",
      time: typeof booking.time === "string" ? booking.time.slice(0, 40) : "",
    },
    raw: parsed,
  };
}

export async function POST(req: Request) {
  const ip = ipOf(req);
  if (!allowed(ip)) {
    return NextResponse.json({ error: "Trop de messages — réessaie dans une minute." }, { status: 429 });
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "JSON attendu : { text }" }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
  if (!text) return NextResponse.json({ error: "Texte vide." }, { status: 400 });
  if (text.length < 2) return NextResponse.json({ error: "Message trop court." }, { status: 400 });

  const business = asBusiness(body.business);
  const history = Array.isArray(body.history) ? body.history.slice(-10) : [];

  const system = buildLeadCatcherPrompt(business);

  const messages: ChatMessage[] = [
    { role: "system", content: system },
    ...history.map((h) => ({ role: h.role as "user" | "assistant", content: h.content.slice(0, 2000) } as ChatMessage)),
    { role: "user", content: text },
  ];

  let rawText = "";
  try {
    const completion = await routeChatComplete("auto", messages, { temperature: 0.3, maxTokens: 800 });
    rawText = completion.content;
    if (!rawText.trim()) throw new Error("Réponse vide du modèle.");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Fallback honnête : on n'invente pas, on escalade
    return NextResponse.json(
      {
        reply: "Smeh lina, ghadi nrje3 lik daba. L'équipe va te répondre très vite.",
        lang: "darija",
        lead: { name: "", phone: "", service: "", urgency: "", budget: "", score: "inconnu" },
        action: "ESCALADE",
        booking: { date: "", time: "" },
        meta: { error: msg, fallback: true },
      },
      { status: 200 }
    );
  }

  const parsed = tryParseJson(rawText);
  if (!parsed) {
    // Le modèle n'a pas renvoyé de JSON : on garde son texte comme reply et on escalade légèrement
    return NextResponse.json(
      {
        reply: rawText.slice(0, 2000),
        lang: "fr",
        lead: { name: "", phone: "", service: "", urgency: "", budget: "", score: "inconnu" },
        action: "CONTINUE",
        booking: { date: "", time: "" },
        meta: { raw: rawText.slice(0, 4000), parse: "fallback-text" },
      },
      { status: 200 }
    );
  }

  const out = normalizeOutput(parsed, rawText.slice(0, 2000));
  return NextResponse.json({ ...out, meta: { raw: rawText.slice(0, 4000) } }, { status: 200 });
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    usage: "POST { text, history?, business? } → { reply, lang, lead, action, booking }",
    example: DEFAULT_BUSINESS,
  });
}
