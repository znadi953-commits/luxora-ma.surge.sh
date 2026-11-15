import { unauthorized, userFromRequest } from "@/auth/current";
import { toMarkdown } from "@/understand/markdown";

/* /api/read — a document in, Markdown out. The bytes never leave the request and nothing is
 * stored: the parsers live in src/understand (Office) and src/study/pdf.ts (PDF), and both run on
 * the free plan with no key.
 *
 * Send it as FormData: a `file`, or a `text` field with a `name`. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 8 * 1024 * 1024;

const hits = new Map<string, number[]>();
function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < 10 * 60_000);
  if (recent.length >= 40) return false;
  recent.push(now);
  hits.set(userId, recent);
  return true;
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "40 documents every 10 minutes is enough for now." }, { status: 429 });

  const type = request.headers.get("content-type") ?? "";
  let name = "document";
  let bytes: Uint8Array;
  if (type.includes("multipart/form-data")) {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Send the document as `file` in a FormData." }, { status: 400 });
    if (file.size > MAX_BYTES) return Response.json({ error: "That file is over 8 MB — split it, or send the part you need." }, { status: 413 });
    name = file.name || name;
    bytes = new Uint8Array(await file.arrayBuffer());
  } else {
    const body = (await request.json().catch(() => ({}))) as { text?: unknown; name?: unknown; base64?: unknown };
    const base64 = typeof body.base64 === "string" ? body.base64.replace(/^data:[^;]+;base64,/, "") : "";
    if (base64) {
      bytes = new Uint8Array(Buffer.from(base64, "base64"));
      name = typeof body.name === "string" ? body.name : name;
    } else if (typeof body.text === "string" && body.text.trim()) {
      bytes = new Uint8Array(Buffer.from(body.text, "utf8"));
      name = typeof body.name === "string" ? body.name : "pasted.md";
    } else {
      return Response.json({ error: "Send a file, a base64 file, or text." }, { status: 400 });
    }
    if (bytes.length > MAX_BYTES) return Response.json({ error: "That file is over 8 MB." }, { status: 413 });
  }

  try {
    const read = toMarkdown(name, bytes);
    return Response.json(
      { ...read, name, bytes: bytes.length },
      { headers: { "cache-control": "no-store", "x-read-kind": read.kind } },
    );
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 422 });
  }
}
