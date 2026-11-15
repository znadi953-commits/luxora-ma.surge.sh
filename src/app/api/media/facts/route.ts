import { NextResponse } from "next/server";

import { describeFacts, mediaFacts } from "@/generation/free/verify";

/* POST /api/media/facts { url }
 *
 * "What is this file, really?" — the same reader the free models are held to (verify.ts), offered on
 * a file that already exists. Size, length, frames, whether it starts playing before it is
 * downloaded, whether a source stamped it. Keyless and account-free on purpose: the question is
 * about a file, and a person deciding whether a free tool is any good should be able to ask it
 * before signing up for anything.
 *
 * Only files this site made or hosts can be read: an open fetch-any-URL endpoint is an SSRF hole
 * (it would happily read a metadata service from inside the deployment), so the host is checked
 * against our own. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BYTES = 12 * 1024 * 1024;

function allowed(request: Request, url: URL): boolean {
  const origin = new URL(request.url).origin;
  if (url.origin === origin) return true;
  /* the storage this site writes free media to */
  return url.protocol === "https:" && (url.hostname.endsWith(".blob.vercel-storage.com") || url.hostname.endsWith(".public.blob.vercel-storage.com"));
}

export async function POST(request: Request) {
  let body: { url?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Send JSON: {"url": "https://…"}' }, { status: 400 });
  }
  const raw = (body.url ?? "").trim();
  if (!raw) return NextResponse.json({ error: "Give a file URL — one of the samples, or a file this site made." }, { status: 400 });

  let url: URL;
  try {
    url = new URL(raw, request.url);
  } catch {
    return NextResponse.json({ error: "That is not a URL." }, { status: 400 });
  }
  if (!allowed(request, url)) {
    return NextResponse.json({ error: "Only files on this site, or ones it made, can be read here." }, { status: 400 });
  }

  try {
    const answer = await fetch(url, { cache: "no-store" });
    if (!answer.ok) return NextResponse.json({ error: `That file answered ${answer.status}.` }, { status: 404 });
    const declared = Number(answer.headers.get("content-length") ?? 0);
    if (declared > MAX_BYTES) return NextResponse.json({ error: "That file is too big to read here (12 MB)." }, { status: 413 });
    const bytes = Buffer.from(await answer.arrayBuffer());
    if (bytes.length > MAX_BYTES) return NextResponse.json({ error: "That file is too big to read here (12 MB)." }, { status: 413 });
    const facts = mediaFacts(bytes);
    return NextResponse.json({ url: url.pathname + url.search, facts, describe: describeFacts(facts), ok: facts.problems.length === 0, problems: facts.problems });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "That file could not be read." }, { status: 502 });
  }
}
