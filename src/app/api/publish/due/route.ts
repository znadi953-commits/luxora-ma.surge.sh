import { NextResponse } from "next/server";

import { claimDue, countDue, deliver, releaseStuck, userForToken } from "@/publish/store";

/* The wake-up call — the one endpoint a cron is allowed to touch.
 *
 *   POST /api/publish/due?token=…        send everything that is due, up to 10, and answer with
 *                                        what happened to each one
 *   GET  /api/publish/due?token=…&dry=1  the same question without sending: how many are due?
 *
 * No session: a cron has none. The token in the URL is the account, it can be rotated from the page
 * in one click, and it only ever reaches that account's rows. A wrong token is a 401 and nothing else.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function run(request: Request, dry: boolean) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const userId = await userForToken(token);
  if (!userId) return NextResponse.json({ error: "Unknown token." }, { status: 401 });

  const released = await releaseStuck(userId);
  if (dry) {
    return NextResponse.json({ ok: true, dry: true, due: await countDue(userId), released });
  }

  const claimed = await claimDue(userId, 10);
  const results = [] as Awaited<ReturnType<typeof deliver>>[];
  for (const post of claimed) results.push(await deliver(post));
  return NextResponse.json({
    ok: true,
    sent: results.filter((row) => row.status === "sent").length,
    failed: results.filter((row) => row.status === "failed").length,
    released,
    results,
  });
}

export async function POST(request: Request) {
  return run(request, false);
}

export async function GET(request: Request) {
  return run(request, new URL(request.url).searchParams.get("dry") === "1");
}
