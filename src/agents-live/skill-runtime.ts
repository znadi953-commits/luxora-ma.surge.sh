/* Zin Live — logique partagée لskills الحقيقية (Notion Brain + Deploy Radar).
   كيخدمو بيها live-skills API routes (مع requireAdmin) وorchestrator ديال Le Grand Chef
   (مع gates ديالو). كل نتيجة كترجع object بسيط — الأخطاء كترجع { error } بدل ما ترمي. */

export type ToolResult = { ok: true; data: unknown } | { ok: true; data: unknown; note?: string } | { ok: false; error: string };

const NOTION_VERSION = "2022-06-28";
import { securityRadar } from "./security-radar";

const VERCEL_API = "https://api.vercel.com";

function notionHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, "Notion-Version": NOTION_VERSION, "Content-Type": "application/json" };
}

function notionTitle(page: Record<string, unknown>): string {
  const props = (page.properties ?? {}) as Record<string, { type?: string; title?: { plain_text?: string }[] }>;
  for (const key of Object.keys(props)) {
    const prop = props[key];
    if (prop?.type === "title" && prop.title) return prop.title.map((t) => t.plain_text ?? "").join("") || "(بدون عنوان)";
  }
  return "(بدون عنوان)";
}

/* ══ Notion Brain ═══════════════════════════════════════════════════════ */

export async function notionSearch(query: string): Promise<ToolResult> {
  const token = process.env.NOTION_TOKEN ?? "";
  if (!token) return { ok: false, error: "NOTION_TOKEN ما كايناش فالتخزين — زيدو (bot «Zin»)." };
  try {
    const res = await fetch("https://api.notion.com/v1/search", {
      method: "POST", headers: notionHeaders(token),
      body: JSON.stringify({ query: query.slice(0, 200), page_size: 8, filter: { property: "object", value: "page" } }),
    });
    const json = (await res.json().catch(() => ({}))) as { results?: Record<string, unknown>[]; message?: string };
    if (!res.ok) return { ok: false, error: json.message ?? `Notion ردّ بخطأ ${res.status}` };
    const results = (json.results ?? []).map((page) => ({ id: String(page.id ?? ""), title: notionTitle(page), url: String(page.url ?? ""), edited: String(page.last_edited_time ?? "") }));
    return { ok: true, data: { results, count: results.length } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function notionCreatePage(title: string, content: string, parentPageId?: string): Promise<ToolResult> {
  const token = process.env.NOTION_TOKEN ?? "";
  if (!token) return { ok: false, error: "NOTION_TOKEN ما كايناش فالتخزين — زيدو (bot «Zin»)." };
  const parent = (parentPageId ?? process.env.NOTION_PARENT_PAGE_ID ?? "").replace(/\//g, "").trim();
  if (!parent) return { ok: false, error: "NOTION_PARENT_PAGE_ID ما كايناش — ضروري id ديال صفحة الأب باش نزيد الصفحة (أو شارك صفحة مع bot «Zin» وعطيني id ديالها)." };
  const heading = title.trim().slice(0, 200);
  if (!heading) return { ok: false, error: "عنوان الصفحة فارغ." };
  const children = content.split("\n").filter(Boolean).slice(0, 60).map((line) => ({
    object: "block", type: "paragraph",
    paragraph: { rich_text: [{ type: "text", text: { content: line.slice(0, 1900) } }] },
  }));
  try {
    const res = await fetch("https://api.notion.com/v1/pages", {
      method: "POST", headers: notionHeaders(token),
      body: JSON.stringify({ parent: { page_id: parent }, properties: { title: { title: [{ type: "text", text: { content: heading } }] } }, children }),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; url?: string; message?: string };
    if (!res.ok) return { ok: false, error: json.message ?? `Notion ردّ بخطأ ${res.status}` };
    return { ok: true, data: { id: json.id ?? "", url: json.url ?? "", title: heading } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/* ══ Deploy Radar ═══════════════════════════════════════════════════════ */

async function vercel(path: string, token: string, init?: RequestInit): Promise<Response> {
  return fetch(`${VERCEL_API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
}

async function resolveProject(token: string, name: string): Promise<{ id: string; name: string } | null> {
  const res = await vercel("/v9/projects/" + encodeURIComponent(name), token);
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as { id?: string; name?: string };
  return json.id ? { id: json.id, name: json.name ?? name } : null;
}

export async function vercelDeployments(projectName = "luxora-studio", limit = 6): Promise<ToolResult> {
  const token = process.env.VERCEL_TOKEN ?? "";
  if (!token) return { ok: false, error: "VERCEL_TOKEN ما كايناش فالتخزين — زيدو (vcp_…)." };
  try {
    const project = await resolveProject(token, projectName);
    if (!project) return { ok: false, error: `ما لقيتش المشروع «${projectName}» فحساب Vercel ديالك.` };
    const res = await vercel(`/v6/deployments?projectId=${encodeURIComponent(project.id)}&target=production&limit=${Math.min(Math.max(limit, 1), 10)}`, token);
    const json = (await res.json().catch(() => ({}))) as { deployments?: Record<string, unknown>[]; error?: { message?: string } };
    if (!res.ok) return { ok: false, error: json.error?.message ?? `Vercel ردّ بخطأ ${res.status}` };
    const deployments = (json.deployments ?? []).map((d) => ({
      id: String(d.uid ?? d.id ?? ""),
      url: String(d.url ?? ""),
      state: String(d.readyState ?? d.state ?? ""),
      created: Number(d.created ?? 0),
      message: String((d.meta as Record<string, unknown> | undefined)?.githubCommitMessage ?? "").split("\n")[0],
    }));
    return { ok: true, data: { project: project.name, deployments } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function vercelRedeploy(projectName = "luxora-studio", deploymentId?: string): Promise<ToolResult> {
  const token = process.env.VERCEL_TOKEN ?? "";
  if (!token) return { ok: false, error: "VERCEL_TOKEN ما كايناش فالتخزين — زيدو (vcp_…)." };
  try {
    let id = (deploymentId ?? "").trim();
    if (!id) {
      const latest = await vercelDeployments(projectName, 1);
      if (!latest.ok) return latest;
      id = String((latest.data as { deployments: { id: string }[] }).deployments?.[0]?.id ?? "");
      if (!id) return { ok: false, error: "ما لقيتش حتى deployment الأخير لـprod." };
    }
    const res = await vercel("/v13/deployments", token, {
      method: "POST",
      body: JSON.stringify({ deploymentId: id, forceNew: true, name: projectName }),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; url?: string; readyState?: string; error?: { message?: string } };
    if (!res.ok) return { ok: false, error: json.error?.message ?? `Vercel ردّ بخطأ ${res.status}` };
    return { ok: true, data: { id: json.id ?? "", url: json.url ?? "", state: json.readyState ?? "QUEUED", sourceDeployment: id } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/* ══ dispatch ← orchestration "خطوة الأداة" ═════════════════════════════ */

export type ToolId = "notion_search" | "notion_create_page" | "vercel_deployments" | "vercel_redeploy" | "security_radar";

export async function runTool(tool: ToolId, args: Record<string, unknown>): Promise<ToolResult> {
  switch (tool) {
    case "notion_search":
      return notionSearch(String(args.query ?? ""));
    case "notion_create_page":
      return notionCreatePage(String(args.title ?? "بدون عنوان"), String(args.content ?? ""), typeof args.parentPageId === "string" ? args.parentPageId : undefined);
    case "vercel_deployments":
      return vercelDeployments(typeof args.project === "string" && args.project ? args.project : "luxora-studio", typeof args.limit === "number" ? args.limit : 6);
    case "vercel_redeploy":
      return vercelRedeploy(typeof args.project === "string" && args.project ? args.project : "luxora-studio", typeof args.deploymentId === "string" ? args.deploymentId : undefined);
    case "security_radar":
      return securityRadar();
  }
}
