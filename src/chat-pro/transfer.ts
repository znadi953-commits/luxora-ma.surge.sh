import { migrateConversation } from "./tree";
import type { Conversation, Message } from "./types";

/* Moving chats in and out (LibreChat-style):
   - export one chat as Markdown, text or JSON, or every chat as a JSON backup;
   - import our JSON, a ChatGPT export (conversations.json) or a LibreChat
     export — branches included;
   - share a chat as a read-only page with a public link. */

export const EXPORT_APP = "luxora-chat";

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

function speaker(message: Message): string {
  if (message.role === "user") return "You";
  const name = message.assistant || "Assistant";
  return message.meta?.model ? `${name} (${message.meta.model})` : name;
}

function attachmentLine(message: Message): string {
  return message.attachments?.length ? `📎 ${message.attachments.map((item) => item.name).join(", ")}\n\n` : "";
}

export function toMarkdown(title: string, path: Message[]): string {
  const parts = [`# ${title || "Chat"}`, `_Exported ${new Date().toLocaleString()}_`];
  for (const message of path) {
    if (!message.content && !message.attachments?.length) continue;
    parts.push(`### ${speaker(message)}\n\n${attachmentLine(message)}${message.content}`);
    if (message.sources?.length) parts.push(message.sources.map((source) => `${source.n}. [${source.title}](${source.url})`).join("\n"));
  }
  return `${parts.join("\n\n---\n\n")}\n`;
}

export function toText(title: string, path: Message[]): string {
  const parts = [title || "Chat", ""];
  for (const message of path) {
    if (!message.content && !message.attachments?.length) continue;
    parts.push(`${speaker(message)}:\n${attachmentLine(message)}${message.content}\n`);
  }
  return parts.join("\n");
}

export function toBackup(conversations: Conversation[], files: Record<string, string>): string {
  const clean = conversations.map((conversation) => ({
    ...conversation,
    messages: conversation.messages.map((message) => ({ ...message, pending: undefined, status: undefined })),
  }));
  return JSON.stringify({ app: EXPORT_APP, version: 2, exportedAt: new Date().toISOString(), conversations: clean, files }, null, 1);
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function fileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "chat"
  );
}

/* ─────────────── import ─────────────── */

type Imported = { conversations: Conversation[]; files: Record<string, string>; source: string };

function textOfParts(parts: unknown): string {
  if (typeof parts === "string") return parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((part) => {
      if (typeof part === "string") return part;
      const record = part as { text?: unknown; content_type?: string; type?: string };
      if (typeof record?.text === "string") return record.text;
      if (record?.text && typeof (record.text as { value?: unknown }).value === "string") return (record.text as { value: string }).value;
      if (record?.content_type === "image_asset_pointer" || record?.type === "image_url") return "[picture]";
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

type GptNode = {
  id?: string;
  parent?: string | null;
  message?: {
    author?: { role?: string };
    content?: { content_type?: string; parts?: unknown[]; text?: string };
    create_time?: number | null;
    metadata?: { is_visually_hidden_from_conversation?: boolean; model_slug?: string };
  } | null;
};

function fromChatGPT(item: { title?: string; mapping?: Record<string, GptNode>; current_node?: string; update_time?: number; create_time?: number }): Conversation | null {
  const mapping = item.mapping ?? {};
  const kept = new Map<string, Message & { at: number }>();
  let order = 0;
  for (const [key, node] of Object.entries(mapping)) {
    const message = node.message;
    const role = message?.author?.role;
    if (role !== "user" && role !== "assistant") continue;
    if (message?.metadata?.is_visually_hidden_from_conversation) continue;
    const type = message?.content?.content_type ?? "text";
    if (type !== "text" && type !== "multimodal_text") continue;
    const content = (textOfParts(message?.content?.parts) || message?.content?.text || "").trim();
    if (!content) continue;
    kept.set(key, {
      id: key,
      role,
      content,
      at: message?.create_time ?? order++,
      ...(role === "assistant" ? { assistant: "ChatGPT", meta: { fallbacks: [], model: message?.metadata?.model_slug } } : {}),
    });
  }
  if (!kept.size) return null;
  const nearestKept = (id: string | null | undefined): string | null => {
    let current = id ? mapping[id]?.parent : null;
    for (let guard = 0; current && guard < 100_000; guard++) {
      if (kept.has(current)) return current;
      current = mapping[current]?.parent ?? null;
    }
    return null;
  };
  const messages = [...kept.values()]
    .sort((a, b) => a.at - b.at)
    .map(({ at, ...message }) => ({ ...message, createdAt: Math.round(at * 1000), parentId: nearestKept(message.id) }));
  const leaf = item.current_node && kept.has(item.current_node) ? item.current_node : nearestKept(item.current_node) ?? messages[messages.length - 1].id;
  return {
    id: uid(),
    title: (item.title || messages.find((message) => message.role === "user")?.content || "ChatGPT chat").slice(0, 70),
    updatedAt: Math.round((item.update_time ?? item.create_time ?? Date.now() / 1000) * 1000),
    model: "auto",
    messages,
    leafId: leaf,
    v: 2,
  };
}

type LibreMessage = {
  messageId?: string;
  parentMessageId?: string;
  text?: string;
  content?: unknown;
  isCreatedByUser?: boolean;
  sender?: string;
  model?: string;
  createdAt?: string;
  children?: LibreMessage[];
};

function fromLibreChat(item: { title?: string; messages?: LibreMessage[]; updatedAt?: string }): Conversation | null {
  const flat: LibreMessage[] = [];
  const walk = (list: LibreMessage[] | undefined) => {
    for (const message of list ?? []) {
      flat.push(message);
      walk(message.children);
    }
  };
  walk(item.messages);
  const ids = new Set(flat.map((message) => message.messageId).filter(Boolean) as string[]);
  const messages: Message[] = [];
  for (const message of flat) {
    const content = (message.text || textOfParts(message.content)).trim();
    if (!message.messageId || !content) continue;
    const role = message.isCreatedByUser ? "user" : "assistant";
    messages.push({
      id: message.messageId,
      parentId: message.parentMessageId && ids.has(message.parentMessageId) ? message.parentMessageId : null,
      role,
      content,
      createdAt: message.createdAt ? Date.parse(message.createdAt) || undefined : undefined,
      ...(role === "assistant" ? { assistant: message.sender || "LibreChat", meta: { fallbacks: [], model: message.model } } : {}),
    });
  }
  if (!messages.length) return null;
  messages.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  return {
    id: uid(),
    title: (item.title || messages[0].content).slice(0, 70),
    updatedAt: Date.parse(item.updatedAt ?? "") || Date.now(),
    model: "auto",
    messages,
    leafId: messages[messages.length - 1].id,
    v: 2,
  };
}

export function parseImport(raw: unknown): Imported {
  const record = raw as { app?: string; conversations?: unknown; files?: unknown; messages?: unknown; mapping?: unknown };
  if (record?.app === EXPORT_APP && Array.isArray(record.conversations)) {
    const conversations = (record.conversations as Conversation[])
      .filter((item) => item && Array.isArray(item.messages))
      .map((item) => migrateConversation<Message, Conversation>({ ...item, id: uid(), shareUrl: undefined }));
    const files = record.files && typeof record.files === "object" ? (record.files as Record<string, string>) : {};
    return { conversations, files, source: "Luxora" };
  }
  const list = Array.isArray(raw) ? raw : Array.isArray(record?.conversations) ? (record.conversations as unknown[]) : [raw];
  const conversations: Conversation[] = [];
  let source = "";
  for (const item of list) {
    const value = item as { mapping?: unknown; messages?: unknown };
    if (value?.mapping && typeof value.mapping === "object") {
      const parsed = fromChatGPT(item as Parameters<typeof fromChatGPT>[0]);
      if (parsed) conversations.push(parsed);
      source ||= "ChatGPT";
    } else if (Array.isArray(value?.messages)) {
      const parsed = fromLibreChat(item as Parameters<typeof fromLibreChat>[0]);
      if (parsed) conversations.push(parsed);
      source ||= "LibreChat";
    }
  }
  if (!conversations.length) throw new Error("No chats found in this file — use a Luxora backup, ChatGPT's conversations.json or a LibreChat export.");
  return { conversations, files: {}, source };
}

/* ─────────────── share page ─────────────── */

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inlineHtml(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*\n]*)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}

function blocksHtml(text: string): string {
  const out: string[] = [];
  const lines = text.split("\n");
  let index = 0;
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) out.push(`<p>${paragraph.map(inlineHtml).join("<br>")}</p>`);
    paragraph = [];
  };
  while (index < lines.length) {
    const line = lines[index];
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[index + 1] ?? "")) {
      flush();
      const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => inlineHtml(cell.trim()));
      const head = cells(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && /^\s*\|/.test(lines[index])) rows.push(cells(lines[index++]));
      out.push(
        `<table><thead><tr>${head.map((cell) => `<th>${cell}</th>`).join("")}</tr></thead><tbody>${rows
          .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
      );
      continue;
    }
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    const bullet = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      flush();
      out.push("<hr>");
    } else if (heading) {
      flush();
      out.push(`<h3>${inlineHtml(heading[1])}</h3>`);
    } else if (/^\s*>/.test(line)) {
      flush();
      out.push(`<blockquote>${inlineHtml(line.replace(/^\s*>\s?/, ""))}</blockquote>`);
    } else if (bullet) {
      flush();
      const items: string[] = [];
      while (index < lines.length && /^\s*(?:[-*•]|\d+[.)])\s+/.test(lines[index])) items.push(inlineHtml(lines[index++].replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")));
      out.push(`<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`);
      continue;
    } else paragraph.push(line);
    index++;
  }
  flush();
  return out.join("\n");
}

function messageHtml(message: Message): string {
  const parts: string[] = [];
  const fence = /```([\w+-]*)[^\n]*\n([\s\S]*?)(?:```|$)/g;
  let last = 0;
  let index = 0;
  for (const match of message.content.matchAll(fence)) {
    const start = match.index ?? 0;
    parts.push(blocksHtml(message.content.slice(last, start)));
    const lang = match[1].toLowerCase();
    const code = match[2].replace(/\n$/, "");
    const media = message.media?.[index];
    const site = message.sites?.[index];
    if ((lang === "image" || lang === "video") && media?.url) {
      parts.push(
        lang === "image"
          ? `<img class="media" src="${escapeHtml(media.url)}" alt="">`
          : `<video class="media" src="${escapeHtml(media.url)}" controls playsinline></video>`,
      );
    } else if (lang === "mermaid") parts.push(`<pre class="mermaid">${escapeHtml(code)}</pre>`);
    else if (site) parts.push(`<p class="chip">🌐 <a href="${escapeHtml(site)}" target="_blank" rel="noopener">${escapeHtml(site.replace(/^https?:\/\//, ""))}</a></p>`);
    else if (lang === "html" && /<html|<!doctype/i.test(code)) parts.push(`<p class="chip">🌐 A web page was built here (not published).</p>`);
    else parts.push(`<pre><code>${escapeHtml(code)}</code></pre>`);
    last = start + match[0].length;
    index++;
  }
  parts.push(blocksHtml(message.content.slice(last)));
  return parts.join("\n");
}

export function shareHtml(title: string, path: Message[]): string {
  const items = path
    .filter((message) => message.content || message.attachments?.length)
    .map((message) => {
      const files = message.attachments?.length
        ? `<p class="chip">📎 ${message.attachments.map((item) => escapeHtml(item.name)).join(", ")}</p>`
        : "";
      const sources = message.sources?.length
        ? `<ol class="src">${message.sources.map((source) => `<li><a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">${escapeHtml(source.title)}</a></li>`).join("")}</ol>`
        : "";
      return `<section class="${message.role}"><div class="who">${escapeHtml(speaker(message))}</div>${files}<div class="body">${messageHtml(message)}</div>${sources}</section>`;
    })
    .join("\n");
  const hasMermaid = path.some((message) => /```mermaid/i.test(message.content));
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title || "Chat")}</title>
<meta name="robots" content="noindex">
<style>
*{box-sizing:border-box}body{margin:0;background:#0a0a0b;color:#edefef;font:15px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:780px;margin:0 auto;padding:28px 16px 64px}h1{font-size:22px;margin:0 0 4px}.date{color:#7f8789;font-size:13px;margin:0 0 26px}
section{margin:0 0 22px}.who{font-size:12px;font-weight:600;color:#a8aeaf;margin-bottom:4px}.user .body{background:#1e2124;border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:10px 14px;white-space:pre-wrap}
.user{display:flex;flex-direction:column;align-items:flex-end}.user .body{max-width:88%}
pre{background:#121415;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:12px;overflow:auto;font-size:13px}code{font-family:ui-monospace,Menlo,Consolas,monospace}
p code{background:#1e2124;padding:1px 5px;border-radius:5px}a{color:#d1fe17}table{border-collapse:collapse;width:100%;margin:8px 0;font-size:14px;display:block;overflow-x:auto}
th,td{border:1px solid rgba(255,255,255,.12);padding:6px 10px;text-align:left}th{background:#17191b}blockquote{margin:6px 0;padding:2px 12px;border-left:3px solid #d1fe17;color:#a8aeaf}
.media{max-width:100%;border-radius:12px;display:block;margin:8px 0}.chip{display:inline-block;background:#17191b;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:4px 10px;font-size:13px}
.src{font-size:12.5px;color:#a8aeaf;padding-left:20px}.mermaid{background:#fff;color:#111;border-radius:12px}footer{color:#7f8789;font-size:12px;text-align:center;margin-top:40px}
</style></head><body><main>
<h1>${escapeHtml(title || "Chat")}</h1><p class="date">${escapeHtml(new Date().toLocaleString("fr-FR"))}</p>
${items}
<footer>Shared from Luxora Studio</footer>
</main>${
    hasMermaid
      ? `<script type="module">import m from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";m.initialize({startOnLoad:false,securityLevel:"strict"});m.run({querySelector:".mermaid"});</script>`
      : ""
  }</body></html>`;
}
