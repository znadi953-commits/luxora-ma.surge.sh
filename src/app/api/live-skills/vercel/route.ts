import { requireAdmin } from "@/auth/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Deploy Radar — مهارة حقيقية ديال Zin Live. المالك زيد VERCEL_TOKEN (vcp_) فـ Vercel env.
   افتراضي المشروع: luxora-studio (بدل بـ body.project). redeploy = POST /v13/deployments {deploymentId}. */

type Body = { op?: string; project?: string; deploymentId?: string };

async function vercel(path: string, token: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://api.vercel.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
}

async function projectId(token: string, name: string): Promise<{ id: string; name: string } | null> {
  const res = await vercel("/v9/projects?limit=100", token);
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as { projects?: { id: string; name: string }[] };
  return (json.projects ?? []).find((p) => p.name === name) ?? null;
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const token = process.env.VERCEL_TOKEN ?? "";
  if (!token) {
    return Response.json({ error: "VERCEL_TOKEN ما كايناش — زيدو vcp_… فـ Vercel → Settings → Environment Variables، وعاود deploy." }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as Body;
  const op = String(body.op ?? "deployments");
  const projectName = String(body.project ?? "luxora-studio");

  try {
    const project = await projectId(token, projectName);
    if (op === "projects") {
      const res = await vercel("/v9/projects?limit=100", token);
      const json = (await res.json().catch(() => ({}))) as { projects?: { name: string; latestDeployments?: { url?: string; readyState?: string }[] }[] };
      if (!res.ok) return Response.json({ error: `Vercel ردّ بخطأ ${res.status}` }, { status: 502 });
      return Response.json({ projects: (json.projects ?? []).map((p) => ({ name: p.name, latest: p.latestDeployments?.[0]?.url ?? null, state: p.latestDeployments?.[0]?.readyState ?? null })) });
    }

    if (!project) return Response.json({ error: `ما لقيتش المشروع «${projectName}» فحساب Vercel ديالك` }, { status: 404 });

    if (op === "deployments") {
      const res = await vercel(`/v6/deployments?projectId=${encodeURIComponent(project.id)}&target=production&limit=6`, token);
      const json = (await res.json().catch(() => ({}))) as { deployments?: Record<string, unknown>[]; error?: { message?: string } };
      if (!res.ok) return Response.json({ error: json.error?.message ?? `Vercel ردّ بخطأ ${res.status}` }, { status: 502 });
      const deployments = (json.deployments ?? []).map((d) => ({
        id: String(d.uid ?? d.id ?? ""),
        url: String(d.url ?? ""),
        state: String(d.readyState ?? d.state ?? ""),
        created: Number(d.created ?? 0),
        message: String((d.meta as Record<string, unknown> | undefined)?.githubCommitMessage ?? "").split("\n")[0],
      }));
      return Response.json({ project: project.name, deployments });
    }

    if (op === "redeploy") {
      const deploymentId = String(body.deploymentId ?? "").trim();
      if (!deploymentId) return Response.json({ error: "عطيني id ديال الـdeployment" }, { status: 400 });
      const res = await vercel("/v13/deployments", token, {
        method: "POST",
        body: JSON.stringify({ deploymentId, forceNew: true, name: projectName }),
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; url?: string; readyState?: string; error?: { message?: string } };
      if (!res.ok) return Response.json({ error: json.error?.message ?? `Vercel ردّ بخطأ ${res.status}` }, { status: 502 });
      return Response.json({ ok: true, id: json.id ?? "", url: json.url ?? "", state: json.readyState ?? "QUEUED" });
    }

    return Response.json({ error: `عملية غير معروفة: ${op}` }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
