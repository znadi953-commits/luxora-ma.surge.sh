import { requireAdmin } from "@/auth/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Notion Brain — مهارة حقيقية ديال Zin Live. المالك زيد NOTION_TOKEN فـ Vercel env
   (notion.so/my-integrations → Internal integration). اختياري: NOTION_PARENT_PAGE_ID
   (id ديال الصفحة الأب للكتابة). الأخطاء كتيرجع بالدارجة. */

type Body = { op?: string; query?: string; pageId?: string; title?: string; content?: string; parentPageId?: string };

const NOTION_VERSION = "2022-06-28";

function notionHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, "Notion-Version": NOTION_VERSION, "Content-Type": "application/json" };
}

function plainTitle(page: Record<string, unknown>): string {
  const props = (page.properties ?? {}) as Record<string, { type?: string; title?: { plain_text?: string }[] }>;
  for (const key of Object.keys(props)) {
    const prop = props[key];
    if (prop?.type === "title" && prop.title) return prop.title.map((t) => t.plain_text ?? "").join("") || "(بدون عنوان)";
  }
  return "(بدون عنوان)";
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;

  const token = process.env.NOTION_TOKEN ?? "";
  if (!token) {
    return Response.json({ error: "NOTION_TOKEN ما كايناش — زيدو فـ Vercel → Settings → Environment Variables (من notion.so/my-integrations)، وعاود deploy." }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as Body;
  const op = String(body.op ?? "search");

  try {
    if (op === "search") {
      const res = await fetch("https://api.notion.com/v1/search", {
        method: "POST", headers: notionHeaders(token),
        body: JSON.stringify({ query: String(body.query ?? ""), page_size: 8, filter: { property: "object", value: "page" } }),
      });
      const json = (await res.json().catch(() => ({}))) as { results?: Record<string, unknown>[]; message?: string };
      if (!res.ok) return Response.json({ error: json.message ?? `Notion ردّ بخطأ ${res.status}` }, { status: 502 });
      const results = (json.results ?? []).map((page) => ({ id: String(page.id ?? ""), title: plainTitle(page), url: String(page.url ?? ""), edited: String(page.last_edited_time ?? "") }));
      return Response.json({ results });
    }

    if (op === "read") {
      const pageId = String(body.pageId ?? "").replace(/\//g, "").trim();
      if (!pageId) return Response.json({ error: "عطيني id ديال الصفحة" }, { status: 400 });
      const res = await fetch(`https://api.notion.com/v1/blocks/${encodeURIComponent(pageId)}/children?page_size=30`, { headers: notionHeaders(token) });
      const json = (await res.json().catch(() => ({}))) as { results?: { type?: string; [k: string]: unknown }[]; message?: string };
      if (!res.ok) return Response.json({ error: json.message ?? `Notion ردّ بخطأ ${res.status}` }, { status: 502 });
      const lines: string[] = [];
      for (const block of json.results ?? []) {
        const rich = (block[block.type as string] as { rich_text?: { plain_text?: string }[] } | undefined)?.rich_text;
        if (rich?.length) lines.push(rich.map((t) => t.plain_text ?? "").join(""));
      }
      return Response.json({ text: lines.join("\n") || "(صفحة فارغة أو بلا نص مقروء)" });
    }

    if (op === "create") {
      const title = String(body.title ?? "").trim();
      if (!title) return Response.json({ error: "عطيني عنوان الصفحة" }, { status: 400 });
      const parentId = String(body.parentPageId ?? process.env.NOTION_PARENT_PAGE_ID ?? "").replace(/\//g, "").trim();
      if (!parentId) return Response.json({ error: "عطيني id ديال الصفحة الأب (أو زيد NOTION_PARENT_PAGE_ID فـ env)" }, { status: 400 });
      const content = String(body.content ?? "").trim();
      const children = content.split("\n").filter(Boolean).slice(0, 60).map((line) => ({
        object: "block", type: "paragraph",
        paragraph: { rich_text: [{ type: "text", text: { content: line.slice(0, 1900) } }] },
      }));
      const res = await fetch("https://api.notion.com/v1/pages", {
        method: "POST", headers: notionHeaders(token),
        body: JSON.stringify({
          parent: { page_id: parentId },
          properties: { title: { title: [{ type: "text", text: { content: title.slice(0, 200) } }] } },
          children,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { id?: string; url?: string; message?: string };
      if (!res.ok) return Response.json({ error: json.message ?? `Notion ردّ بخطأ ${res.status}` }, { status: 502 });
      return Response.json({ ok: true, id: json.id ?? "", url: json.url ?? "" });
    }

    return Response.json({ error: `عملية غير معروفة: ${op}` }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
