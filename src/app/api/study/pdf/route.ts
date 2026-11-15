import { unauthorized, userFromRequest } from "@/auth/current";
import { pdfText } from "@/study/pdf";

/* /api/study/pdf — the text inside a PDF, pulled out on the server (src/study/pdf.ts). Nothing is
   stored: the bytes come in, the text goes back, and the vault is built from it afterwards. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WINDOW_MS = 10 * 60_000;
const LIMIT = 20;
const hits = new Map<string, number[]>();

function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5_000) for (const [key, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(key);
  return true;
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "20 documents every 10 minutes is enough for now." }, { status: 429 });
  const body = (await request.json().catch(() => ({}))) as { pdf?: unknown };
  const base64 = typeof body.pdf === "string" ? body.pdf.replace(/^data:application\/pdf;base64,/, "") : "";
  if (base64.length < 100) return Response.json({ error: "Send the PDF as base64 (data:application/pdf;base64,…)." }, { status: 400 });
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > 4 * 1024 * 1024) return Response.json({ error: "That PDF is over 4 MB — split it, or paste the chapter you need." }, { status: 413 });
  const result = pdfText(new Uint8Array(bytes));
  if (!result.ok) return Response.json({ error: result.error }, { status: 422 });
  return Response.json(result);
}
