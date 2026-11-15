import { NextResponse } from "next/server";

/* The one place the studio talks to a social network.
 *
 * A workflow node calls this with the words and the user's own token. Three rules, kept here so no
 * node can break them:
 *
 *   1. No token, no request. The route composes the exact call it *would* make and sends nothing —
 *      so a flow can be built, shown and tested before a client ever hands over a key, and the run
 *      log says "not sent" instead of pretending.
 *   2. The token is used and dropped. It is not logged, not stored, not echoed back.
 *   3. The provider's answer is the answer. A 401 is printed as a 401 with Meta's or Telegram's own
 *      message, never softened into "published".
 *
 * The endpoints are the public ones (Graph API v21, Telegram Bot API, X v2). No scraping, no
 * third-party relays.
 */

export const runtime = "nodejs";

/* A published post is an action, so the door is metered: 30 calls a minute per address, counted in
   the process. It is not a secret guard — it is the difference between a workflow and a flood. */
const hits = new Map<string, { at: number; n: number }>();
const WINDOW = 60_000;
const LIMIT = 30;

function overLimit(key: string): boolean {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now - entry.at > WINDOW) {
    hits.set(key, { at: now, n: 1 });
    return false;
  }
  entry.n += 1;
  return entry.n > LIMIT;
}

type Body = {
  provider?: string;
  text?: string;
  target?: string;
  token?: string;
  imageUrl?: string;
};

type Reply = {
  sent: boolean;
  detail: string;
  text: string;
  request?: { method: string; url: string; body?: Record<string, unknown> };
};

const LIMITS: Record<string, { chars: number; needsTarget: boolean; needsImage?: boolean; label: string }> = {
  telegram: { chars: 4096, needsTarget: true, label: "Telegram" },
  x: { chars: 280, needsTarget: false, label: "X" },
  facebook: { chars: 63_206, needsTarget: true, label: "Facebook" },
  instagram: { chars: 2200, needsTarget: true, needsImage: true, label: "Instagram" },
};

function scrub(value: string, token: string): string {
  if (!token) return value;
  return value.split(token).join("•••");
}

async function call(
  url: string,
  init: RequestInit,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
    const raw = await response.text();
    let data: Record<string, unknown> | null = null;
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data, text: raw.slice(0, 800) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, status: 0, data: null, text: message === "The operation was aborted." ? "timed out after 15 s" : message };
  } finally {
    clearTimeout(timer);
  }
}

function errorOf(result: { status: number; data: Record<string, unknown> | null; text: string }): string {
  const data = result.data ?? {};
  const meta = (data.error as { message?: string } | undefined)?.message;
  const telegram = typeof data.description === "string" ? data.description : undefined;
  const x = (data.detail as string | undefined) ?? (data.title as string | undefined);
  const reason = meta ?? telegram ?? x ?? result.text ?? "no detail";
  return `${result.status || "network"} — ${reason}`;
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  if (overLimit(ip)) {
    return NextResponse.json({ sent: false, detail: "too many calls — 30 a minute per address", text: "✗ not sent: 30 calls a minute is the ceiling" }, { status: 429 });
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }

  const provider = (body.provider ?? "").trim();
  const limit = LIMITS[provider];
  if (!limit) {
    return NextResponse.json({ error: `Unknown network "${provider}" — facebook, telegram, x or instagram.` }, { status: 400 });
  }

  const text = (body.text ?? "").trim();
  const target = (body.target ?? "").trim();
  const token = (body.token ?? "").trim();
  const imageUrl = (body.imageUrl ?? "").trim();

  /* the composition check comes first: an over-long post is a mistake, not a network error */
  const problems: string[] = [];
  if (!text) problems.push("the message is empty");
  if (text.length > limit.chars) problems.push(`${text.length} characters — ${limit.label} stops at ${limit.chars}`);
  if (limit.needsTarget && !target) problems.push(`a target is required (${provider === "telegram" ? "chat id, e.g. @mychannel or 123456789" : "account id"})`);
  if (limit.needsImage && !imageUrl) problems.push("Instagram needs a public image URL");
  if (problems.length) {
    return NextResponse.json(
      {
        sent: false,
        detail: problems.join(" · "),
        text: `✗ not composed\n${problems.map((problem) => `· ${problem}`).join("\n")}`,
      } satisfies Reply,
      { status: 400 },
    );
  }

  const header = `${limit.label} · ${text.length}/${limit.chars} characters`;

  /* no token: say exactly what would be sent, and send nothing */
  if (!token) {
    const preview =
      provider === "telegram"
        ? { method: "POST", url: `https://api.telegram.org/bot<token>/sendMessage`, body: { chat_id: target, text } }
        : provider === "x"
          ? { method: "POST", url: "https://api.x.com/2/tweets", body: { text } }
          : provider === "facebook"
            ? { method: "POST", url: `https://graph.facebook.com/v21.0/${target}/feed`, body: { message: text } }
            : { method: "POST", url: `https://graph.facebook.com/v21.0/${target}/media`, body: { image_url: imageUrl, caption: text } };
    return NextResponse.json({
      sent: false,
      detail: "no token — nothing left this machine",
      text: `${header}\nnot sent: no token. The node keeps the exact request, ready for the day you paste one.\n\n${preview.method} ${preview.url}\n${JSON.stringify(preview.body, null, 2)}`,
      request: preview,
    } satisfies Reply);
  }

  /* ── Telegram ─────────────────────────────────────────────────────── */
  if (provider === "telegram") {
    const result = await call(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: target, text, disable_web_page_preview: false }),
    });
    const messageId = (result.data?.result as { message_id?: number } | undefined)?.message_id;
    const sent = result.ok && result.data?.ok === true;
    return NextResponse.json({
      sent,
      detail: sent ? `message ${messageId} delivered to ${target}` : errorOf(result),
      text: `${header}\n${sent ? `✓ sent to ${target} — message ${messageId}` : `✗ not sent: ${errorOf(result)}`}\n\n${text}`,
    } satisfies Reply);
  }

  /* ── X ────────────────────────────────────────────────────────────── */
  if (provider === "x") {
    const result = await call("https://api.x.com/2/tweets", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ text }),
    });
    const id = (result.data?.data as { id?: string } | undefined)?.id;
    return NextResponse.json({
      sent: result.ok && Boolean(id),
      detail: result.ok && id ? `post ${id} published` : errorOf(result),
      text: `${header}\n${result.ok && id ? `✓ published — https://x.com/i/web/status/${id}` : `✗ not sent: ${errorOf(result)}`}\n\n${text}`,
    } satisfies Reply);
  }

  /* ── Facebook (page feed) ─────────────────────────────────────────── */
  if (provider === "facebook") {
    const result = await call(`https://graph.facebook.com/v21.0/${encodeURIComponent(target)}/feed`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: text, access_token: token }),
    });
    const id = (result.data as { id?: string } | null)?.id;
    return NextResponse.json({
      sent: result.ok && Boolean(id),
      detail: result.ok && id ? `post ${id} published on ${target}` : errorOf(result),
      text: `${header}\n${result.ok && id ? `✓ published — post ${id}` : `✗ not sent: ${errorOf(result)}`}\n\n${text}`,
    } satisfies Reply);
  }

  /* ── Instagram (container, then publish) ──────────────────────────── */
  const container = await call(`https://graph.facebook.com/v21.0/${encodeURIComponent(target)}/media`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image_url: imageUrl, caption: text, access_token: token }),
  });
  const creationId = (container.data as { id?: string } | null)?.id;
  if (!container.ok || !creationId) {
    return NextResponse.json({
      sent: false,
      detail: `container refused — ${errorOf(container)}`,
      text: `${header}\n✗ the media container was refused: ${errorOf(container)}\n\n${text}`,
    } satisfies Reply);
  }
  const published = await call(`https://graph.facebook.com/v21.0/${encodeURIComponent(target)}/media_publish`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ creation_id: creationId, access_token: token }),
  });
  const mediaId = (published.data as { id?: string } | null)?.id;
  return NextResponse.json({
    sent: published.ok && Boolean(mediaId),
    detail: published.ok && mediaId ? `media ${mediaId} published` : `container ${creationId} ready, publish refused — ${errorOf(published)}`,
    text: `${header}\n${published.ok && mediaId ? `✓ published — media ${mediaId}\n🖼️ ${imageUrl}` : `✗ not sent: publish refused — ${errorOf(published)}`}\n\n${scrub(text, token)}`,
  } satisfies Reply);
}
