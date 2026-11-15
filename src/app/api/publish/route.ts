import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { addChannel, addPost, cancelPost, queueView, removeChannel, rotateToken, testPipe } from "@/publish/store";
import { parseWhen, type ChannelKind } from "@/publish/schedule";

/* /api/publish — the page's own door: everything here needs a session.
 *
 * GET  → channels, posts, the account's cron token, the last deliveries.
 * POST → { action: "channel" | "post" | "cancel" | "rotate" | "test", … }
 *
 * The cron does not come through here; it uses /api/publish/due?token=…, which has no session.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const origin = new URL(request.url).origin;
  try {
    return NextResponse.json(await queueView(user.id, origin));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The queue could not be read." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const action = String(body.action ?? "");
  const origin = new URL(request.url).origin;

  try {
    if (action === "channel") {
      const kind = String(body.kind ?? "webhook") as ChannelKind;
      if (!["telegram", "discord", "slack", "webhook"].includes(kind)) {
        return NextResponse.json({ error: "That kind of channel is not supported." }, { status: 400 });
      }
      const url = String(body.url ?? "");
      const chatId = String(body.chatId ?? "");
      if (kind === "telegram" && !chatId.trim()) {
        return NextResponse.json({ error: "Telegram needs the chat id (the @username of the channel or the number starting with -100)." }, { status: 400 });
      }
      const channel = await addChannel(user.id, { kind, label: String(body.label ?? ""), url, chatId });
      return NextResponse.json({ channel, ...(await queueView(user.id, origin)) });
    }

    if (action === "post") {
      const dueAt = parseWhen(String(body.when ?? "now"));
      if (dueAt === null) {
        return NextResponse.json({ error: "I could not read that time. Use now, +30m, +2h, 2026-11-02 09:30." }, { status: 400 });
      }
      await addPost(user.id, {
        channelId: String(body.channelId ?? ""),
        body: String(body.body ?? ""),
        dueAt,
        imageUrl: String(body.imageUrl ?? ""),
      });
      return NextResponse.json({ ok: true, dueAt: new Date(dueAt).toISOString(), ...(await queueView(user.id, origin)) });
    }

    if (action === "cancel") {
      await cancelPost(user.id, String(body.id ?? ""));
      return NextResponse.json({ ok: true, ...(await queueView(user.id, origin)) });
    }

    if (action === "channel-delete") {
      await removeChannel(user.id, String(body.id ?? ""));
      return NextResponse.json({ ok: true, ...(await queueView(user.id, origin)) });
    }

    if (action === "rotate") {
      await rotateToken(user.id);
      /* queueView reads the token back, so the answer carries the new one already */
      return NextResponse.json({ ok: true, ...(await queueView(user.id, origin)) });
    }

    if (action === "test") {
      const { channel, result } = await testPipe(user.id, origin);
      return NextResponse.json({ ok: result.status === "sent", result, channel: channel.id, ...(await queueView(user.id, origin)) });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "That did not work." }, { status: 400 });
  }
}
