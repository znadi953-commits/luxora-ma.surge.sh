import { unauthorized, userFromRequest } from "@/auth/current";
import { enqueueJob, listJobs, processPendingJobs } from "@/router/jobs";

/* /api/jobs — background workers : déposer une tâche, la traiter, relire. */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  return Response.json({ jobs: await listJobs(user.id) });
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as { kind?: string; payload?: string; run?: boolean };
  if (body.run) {
    const processed = await processPendingJobs(5);
    return Response.json({ processed, jobs: await listJobs(user.id) });
  }
  const job = await enqueueJob(user.id, body.kind ?? "", body.payload ?? "");
  if (!job) return Response.json({ error: "kind inconnu (self-audit|frontier-checks|simulation)" }, { status: 400 });
  return Response.json({ job });
}
