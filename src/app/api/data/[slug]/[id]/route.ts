import { NextResponse } from "next/server";

import { deleteRecord, mayRead, mayWrite, projectFor, readRecord, updateRecord } from "@/data/store";

/* One record: read it, replace its data, delete it. Same rules as the collection route. */

export const dynamic = "force-dynamic";

const HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "content-type,x-zin-key",
  "access-control-max-age": "86400",
  "cache-control": "no-store",
};

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: HEADERS });
}

function givenKey(request: Request, url: URL): string | null {
  return request.headers.get("x-zin-key") ?? url.searchParams.get("key");
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: HEADERS });
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const url = new URL(request.url);
  const project = await projectFor(slug);
  if (!project) return json({ error: "No such project." }, 404);
  if (!mayRead(project) && !mayWrite(project, givenKey(request, url))) return json({ error: "This project is read-protected: send x-zin-key." }, 401);
  const record = await readRecord(project.id, id);
  return record ? json({ record }) : json({ error: "No such record." }, 404);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const url = new URL(request.url);
  const project = await projectFor(slug);
  if (!project) return json({ error: "No such project." }, 404);
  if (!mayWrite(project, givenKey(request, url))) return json({ error: "Writing needs the project key (x-zin-key)." }, 401);
  let body: { data?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Send JSON." }, 415);
  }
  const ok = await updateRecord(project.id, id, body.data ?? body);
  return ok ? json({ ok: true }) : json({ error: "Not written: no such record, or the data is not a JSON object under 24 KB." }, 400);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const url = new URL(request.url);
  const project = await projectFor(slug);
  if (!project) return json({ error: "No such project." }, 404);
  if (!mayWrite(project, givenKey(request, url))) return json({ error: "Deleting needs the project key (x-zin-key)." }, 401);
  const ok = await deleteRecord(project.id, id);
  return ok ? json({ ok: true }) : json({ error: "No such record." }, 404);
}
