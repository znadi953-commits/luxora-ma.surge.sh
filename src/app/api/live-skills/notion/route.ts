import { requireAdmin } from "@/auth/guard";
import { notionSearch, notionCreatePage } from "@/agents-live/skill-runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Notion Brain — مهارة حقيقية. المالك زيد NOTION_TOKEN (bot «Zin») فـ Vercel env؛
   اختياري NOTION_PARENT_PAGE_ID لصفحة الأب ديال الكتابة. */

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const body = (await request.json().catch(() => ({}))) as { op?: string; query?: string; pageId?: string; title?: string; content?: string; parentPageId?: string };
  const op = String(body.op ?? "search");

  if (op === "search") {
    const result = await notionSearch(String(body.query ?? ""));
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    return Response.json({ results: (result.data as { results: unknown[] }).results });
  }

  if (op === "read") {
    const token = process.env.NOTION_TOKEN ?? "";
    if (!token) return Response.json({ error: "NOTION_TOKEN ما كايناش — زيدو (bot «Zin»)." }, { status: 400 });
    const pageId = String(body.pageId ?? "").replace(/\//g, "").trim();
    if (!pageId) return Response.json({ error: "عطيني id ديال الصفحة" }, { status: 400 });
    try {
      const res = await fetch(`https://api.notion.com/v1/blocks/${encodeURIComponent(pageId)}/children?page_size=30`, {
        headers: { Authorization: `Bearer ${token}`, "Notion-Version": "2022-06-28" },
      });
      const json = (await res.json().catch(() => ({}))) as { results?: { type?: string; [k: string]: unknown }[]; message?: string };
      if (!res.ok) return Response.json({ error: json.message ?? `Notion ردّ بخطأ ${res.status}` }, { status: 502 });
      const lines: string[] = [];
      for (const block of json.results ?? []) {
        const rich = (block[block.type as string] as { rich_text?: { plain_text?: string }[] } | undefined)?.rich_text;
        if (rich?.length) lines.push(rich.map((t) => t.plain_text ?? "").join(""));
      }
      return Response.json({ text: lines.join("\n") || "(صفحة فارغة أو بلا نص مقروء)" });
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
    }
  }

  if (op === "create") {
    const result = await notionCreatePage(
      String(body.title ?? ""),
      String(body.content ?? ""),
      typeof body.parentPageId === "string" ? body.parentPageId : undefined,
    );
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    return Response.json({ ok: true, ...(result.data as Record<string, unknown>) });
  }

  return Response.json({ error: `عملية غير معروفة: ${op}` }, { status: 400 });
}
