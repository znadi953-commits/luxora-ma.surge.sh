import crypto from "node:crypto";
import { notifyTelegram } from "@/router/telegram";

/* /api/handoff — Journalisation et alerte temps réel lors d'un passage de relais
 * vers un conseiller humain (WhatsApp / Escalade).
 * - Limite anti-abus : 20 relais / heure / IP.
 * - Aucune donnée secrète exposée, aucun envoi fantôme : indique honnêtement si
 *   l'alerte Telegram du propriétaire a été transmise.
 */

export const dynamic = "force-dynamic";

const LIMIT = 20;
const WINDOW_MS = 3_600_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const cur = buckets.get(ip);
  if (!cur || now > cur.resetAt) {
    buckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  cur.count += 1;
  return cur.count <= LIMIT;
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(ip)) {
    return Response.json(
      { ok: false, error: "Trop de demandes de transfert — réessayez dans quelques minutes." },
      { status: 429 }
    );
  }

  let body: {
    channel?: unknown;
    contextLabel?: unknown;
    urgent?: unknown;
    summary?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "JSON invalide" }, { status: 400 });
  }

  const channel = String(body.channel ?? "chat").slice(0, 40);
  const contextLabel = String(body.contextLabel ?? "Luxora Studio").slice(0, 100);
  const urgent = Boolean(body.urgent);
  const summary = String(body.summary ?? "").trim().slice(0, 2000);

  if (!summary) {
    return Response.json({ ok: false, error: "Résumé vide" }, { status: 400 });
  }

  const handoffId = `HO-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const telegramMessage = [
    `${urgent ? "🚨" : "📲"} Relais Conseiller WhatsApp [${handoffId}]`,
    `Canal : ${channel} (${contextLabel})`,
    "",
    summary,
  ].join("\n");

  const telegram = await notifyTelegram(telegramMessage);

  return Response.json({
    ok: true,
    handoffId,
    telegramSent: telegram.sent,
    recordedAt: new Date().toISOString(),
  });
}
