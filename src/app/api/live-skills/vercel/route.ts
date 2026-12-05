import { requireAdmin } from "@/auth/guard";
import { vercelDeployments, vercelRedeploy } from "@/agents-live/skill-runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Deploy Radar — مهارة حقيقية. المالك زيد VERCEL_TOKEN (vcp_…) فـ Vercel env؛
   المشروع الافتراضي luxora-studio (بدل بـ body.project). */

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const body = (await request.json().catch(() => ({}))) as { op?: string; project?: string; deploymentId?: string };
  const op = String(body.op ?? "deployments");
  const projectName = String(body.project ?? "luxora-studio");

  if (op === "deployments") {
    const result = await vercelDeployments(projectName, 6);
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    return Response.json(result.data);
  }

  if (op === "redeploy") {
    const result = await vercelRedeploy(projectName, typeof body.deploymentId === "string" ? body.deploymentId : undefined);
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    return Response.json({ ok: true, ...(result.data as Record<string, unknown>) });
  }

  if (op === "projects") {
    const token = process.env.VERCEL_TOKEN ?? "";
    if (!token) return Response.json({ error: "VERCEL_TOKEN ما كايناش — زيدو (vcp_…)." }, { status: 400 });
    const res = await fetch("https://api.vercel.com/v9/projects?limit=100", { headers: { Authorization: `Bearer ${token}` } });
    const json = (await res.json().catch(() => ({}))) as { projects?: { name: string; latestDeployments?: { url?: string; readyState?: string }[] }[] };
    if (!res.ok) return Response.json({ error: `Vercel ردّ بخطأ ${res.status}` }, { status: 502 });
    return Response.json({ projects: (json.projects ?? []).map((p) => ({ name: p.name, latest: p.latestDeployments?.[0]?.url ?? null, state: p.latestDeployments?.[0]?.readyState ?? null })) });
  }

  return Response.json({ error: `عملية غير معروفة: ${op}` }, { status: 400 });
}
