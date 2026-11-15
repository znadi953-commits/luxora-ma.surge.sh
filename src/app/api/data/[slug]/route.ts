import { NextResponse } from "next/server";

import { allowAttempt } from "@/auth/users";
import { insertRecord, listRecords, mayRead, mayWrite, projectFor, readRecord } from "@/data/store";

/* /api/data/<slug> — the public REST face of a Zin Data project. A page built in the chat, on
   another origin, calls this with fetch and needs no session: the project's own rules decide.

     GET    /api/data/<slug>?collection=main&limit=50   → { records: [...] }
     GET    /api/data/<slug>/<record-id>                → { record }
     POST   /api/data/<slug>  { collection?, data }     → { record }   (key)
     PATCH  /api/data/<slug>/<record-id> { data }       → { ok }       (key)
     DELETE /api/data/<slug>/<record-id>                → { ok }       (key)

   CORS is open on purpose: the whole point is a page on someone else's domain calling it. A key
   is what protects the writes, and the mode decides whether reads need it too. */

export const dynamic = "force-dynamic";

const HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "content-type,x-zin-key",
  "access-control-max-age": "86400",
  "cache-control": "no-store",
};

/* Reads are open by design; they are not unlimited. A public endpoint that anyone can hammer is a
   free way to spend someone else's database quota. 120 reads a minute per address.

   On a serverless deployment an in-memory counter only counts the requests that landed on the same
   instance, so it is the cheap first gate and Postgres is the real one: past 40 in a minute on this
   instance, every read is counted in the shared `attempts` row, which every instance sees. */
const WINDOW_MS = 60_000;
const LOCAL_LIMIT = 40;
const LIMIT = 120;
const hits = new Map<string, number[]>();

function address(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

async function tooMany(request: Request): Promise<boolean> {
  const ip = address(request);
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((at) => now - at < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 20_000) for (const [key, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(key);
  if (recent.length > LIMIT) return true;
  if (recent.length <= LOCAL_LIMIT) return false;
  /* the shared counter, once this instance has seen enough to be worth a query */
  return !(await allowAttempt(`data-read:${ip}`, LIMIT, 60));
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: HEADERS });
}

function givenKey(request: Request, url: URL): string | null {
  return request.headers.get("x-zin-key") ?? url.searchParams.get("key");
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: HEADERS });
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (await tooMany(request)) return json({ error: "Slow down: 120 reads a minute." }, 429);
  const url = new URL(request.url);
  const project = await projectFor(slug);
  if (!project) return json({ error: "No such project." }, 404);
  const key = givenKey(request, url);
  if (!mayRead(project) && !mayWrite(project, key)) return json({ error: "This project is read-protected: send x-zin-key." }, 401);

  const recordId = url.searchParams.get("id");
  if (recordId) {
    const record = await readRecord(project.id, recordId);
    return record ? json({ record }) : json({ error: "No such record." }, 404);
  }
  const records = await listRecords(project.id, url.searchParams.get("collection") ?? "main", Number(url.searchParams.get("limit")) || 50);
  return json({ project: project.name, collection: url.searchParams.get("collection") ?? "main", count: records.length, records });
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(request.url);
  const project = await projectFor(slug);
  if (!project) return json({ error: "No such project." }, 404);
  if (!mayWrite(project, givenKey(request, url))) return json({ error: "Writing needs the project key (x-zin-key)." }, 401);
  let body: { collection?: string; data?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Send JSON: Content-Type application/json." }, 415);
  }
  const made = await insertRecord({ projectId: project.id, collection: body.collection, data: body.data ?? body });
  if ("error" in made) return json({ error: made.error }, 400);
  return json({ record: made.record }, 201);
}
