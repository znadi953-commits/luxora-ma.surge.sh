import { currentDeviceId } from "@/gallery";
import { remember } from "@/mind/store";
import { requireUser } from "@/auth/guard";

/* Corrections the person makes to the face, kept so the mistake does not come back.
 *
 * "machi haka", "ghalti", "3awd goulha b darija", "ma fhemtch" — when the user says that, the
 * sentence they are correcting is worth more than any prompt: it is the truth about how THIS
 * person wants to be answered. It is stored as a note (the same shelf /context reads and the same
 * one the agent is briefed from), so the next question — in this session or in a month — starts
 * with it.
 *
 * Nothing here is automatic guesswork: the client only posts when it recognises a correction, and
 * the body is the user's own words.
 */

export const dynamic = "force-dynamic";

const MAX_BODY = 600;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { said?: unknown; was?: unknown; fix?: unknown };
  const said = String(body.said ?? "").trim().slice(0, MAX_BODY);
  const was = String(body.was ?? "").trim().slice(0, 300);
  const fix = String(body.fix ?? "").trim().slice(0, 400);
  if (said.length < 6) return Response.json({ saved: 0, why: "nothing to learn from" }, { status: 400 });

  const account = await requireUser(request).catch(() => null);
  const userId = account instanceof Object && "id" in (account ?? {}) ? ((account as { id: string }).id) : "";
  if (!userId) return Response.json({ saved: 0, why: "sign in first" }, { status: 401 });

  const deviceId = await currentDeviceId().catch(() => null);
  const text = [
    `The person corrected the face of Zin. Their words: "${said}"`,
    was ? `What Zin had just said or done: "${was}"` : "",
    fix ? `What they want instead: "${fix}"` : "",
    "Rule for next time: answer this person the way they just asked for — same language and script, same level of detail.",
  ]
    .filter(Boolean)
    .join("\n");

  const result = await remember({
    userId,
    deviceId,
    title: `Correction from the user: ${said.slice(0, 90)}`,
    body: text,
    source: "apex-correction",
    tags: ["correction", "face", "style"],
  });

  return Response.json({ saved: result.saved.length, skipped: result.skipped });
}
