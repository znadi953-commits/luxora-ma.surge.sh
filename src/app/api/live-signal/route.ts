import { unauthorized, userFromRequest } from "@/auth/current";
import { ensureSchema, query, t } from "@/db";

/* Zin Live — WebRTC signaling for the 1:1 calls in /agents-live (offer/answer/ICE trickle).
 * Not a media server: rows live 15 minutes max, media flows peer-to-peer between the two
 * signed-in browsers. SDP is not secret once connected, but rooms are still single-use codes.
 * Every caller is an authenticated site account (the whole /agents-live page sits behind /login).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const hits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60_000;
const LIMIT = 120;

function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5_000) for (const [id, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(id);
  return true;
}

const ROOM_RE = /^[a-z0-9]{6}$/;
const SIDES = new Set(["caller", "callee"]);
const KINDS = new Set(["join", "offer", "answer", "ice", "hangup"]);

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "Too many signals — slow down." }, { status: 429 });

  let body: { room?: unknown; side?: unknown; kind?: unknown; payload?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send JSON: { room, side, kind, payload? }" }, { status: 400 });
  }
  const room = typeof body.room === "string" ? body.room.toLowerCase() : "";
  const side = typeof body.side === "string" ? body.side : "";
  const kind = typeof body.kind === "string" ? body.kind : "";
  if (!ROOM_RE.test(room)) return Response.json({ error: "room must be 6 lowercase letters/digits." }, { status: 400 });
  if (!SIDES.has(side)) return Response.json({ error: "side must be caller|callee." }, { status: 400 });
  if (!KINDS.has(kind)) return Response.json({ error: "kind must be join|offer|answer|ice|hangup." }, { status: 400 });
  const payloadText = body.payload === undefined ? "{}" : JSON.stringify(body.payload);
  if (payloadText.length > 6_000) return Response.json({ error: "payload too big (6 KB max)." }, { status: 413 });

  try {
    await ensureSchema();
    await query(`delete from ${t("live_rtc_signals")} where created_at < now() - interval '15 minutes'`);
    const rows = await query<{ id: string }>(
      `insert into ${t("live_rtc_signals")} (room, side, kind, payload) values ($1, $2, $3, $4::jsonb) returning id`,
      [room, side, kind, payloadText],
    );
    return Response.json({ ok: true, id: rows[0]?.id ?? null });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message.slice(0, 160) : "DB error" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "Too many polls — slow down." }, { status: 429 });

  const url = new URL(request.url);
  const room = (url.searchParams.get("room") ?? "").toLowerCase();
  const side = url.searchParams.get("side") ?? "";
  const after = Number(url.searchParams.get("after") ?? "0") || 0;
  if (!ROOM_RE.test(room)) return Response.json({ error: "room must be 6 lowercase letters/digits." }, { status: 400 });
  if (!SIDES.has(side)) return Response.json({ error: "side must be caller|callee." }, { status: 400 });
  const other = side === "caller" ? "callee" : "caller";

  try {
    await ensureSchema();
    const rows = await query<{ id: string; kind: string; payload: unknown }>(
      `select id, kind, payload from ${t("live_rtc_signals")} where room = $1 and side = $2 and id > $3 order by id asc limit 100`,
      [room, other, after],
    );
    return Response.json({ signals: rows });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message.slice(0, 160) : "DB error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const url = new URL(request.url);
  const room = (url.searchParams.get("room") ?? "").toLowerCase();
  if (!ROOM_RE.test(room)) return Response.json({ error: "room must be 6 lowercase letters/digits." }, { status: 400 });
  try {
    await ensureSchema();
    await query(`delete from ${t("live_rtc_signals")} where room = $1`, [room]);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message.slice(0, 160) : "DB error" }, { status: 500 });
  }
}
