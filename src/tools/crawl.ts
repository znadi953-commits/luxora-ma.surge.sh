import type { Line, ToolRun } from "./types";
import {
  absoluteHref,
  assertPublicHost,
  attr,
  fetchText,
  metaTag,
  stripTags,
  titleOf,
  toUrl,
  toolFloor,
  truncate,
  unique,
  ToolError,
} from "./util";

/* Page crawler, in the spirit of scrapy (BSD-3): what a spider sees when it opens one page —
   title, meta, heading outline, the links it would follow, images, contact details, and the
   sitemap. One request (plus the sitemap), nothing recursive, robots-friendly. */

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PHONE = /(?:\+?\d[\d\s().-]{7,}\d)/g;

export async function runCrawl(input: string): Promise<ToolRun> {
  const started = Date.now();
  let url: URL;
  try {
    url = toUrl(input);
    await assertPublicHost(url);
  } catch (error) {
    return {
      tool: "crawl",
      title: "Page crawler",
      ms: 0,
      lines: [{ k: "title", text: `crawl ${input}` }, { k: "err", text: error instanceof ToolError ? error.message : String(error) }],
    };
  }

  let result;
  try {
    result = await fetchText(url.toString(), { timeout: 12_000 });
  } catch (error) {
    return {
      tool: "crawl",
      title: "Page crawler",
      ms: toolFloor(started),
      lines: [
        { k: "title", text: `crawl ${url.toString()}` },
        { k: "err", text: `The page did not answer: ${error instanceof ToolError ? error.message : String(error)}` },
      ],
    };
  }

  const html = result.body;
  const base = new URL(result.url);
  const type = result.headers.get("content-type") ?? "";

  if (!/html|xml|text/i.test(type)) {
    return {
      tool: "crawl",
      title: "Page crawler",
      ms: toolFloor(started),
      lines: [
        { k: "title", text: `crawl ${result.url}` },
        { k: "kv", key: "Status", value: String(result.status) },
        { k: "kv", key: "Type", value: type || "unknown" },
        { k: "warn", text: "That link is not a web page (an image, a video, a PDF…). Try media <url> for media links." },
      ],
    };
  }

  const tagMatches = (name: string) => html.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "gi")) ?? [];
  const headings = ["h1", "h2", "h3"].map((level) => ({
    level,
    items: tagMatches(level).map((tag) => stripTags(tag)).filter(Boolean),
  }));

  const anchors = html.match(/<a\b[^>]*>/gi) ?? [];
  const links = unique(
    anchors
      .map((tag) => absoluteHref(base, attr(tag, "href")))
      .filter((href): href is string => Boolean(href)),
  );
  const internal = links.filter((href) => {
    try {
      return new URL(href).host === base.host;
    } catch {
      return false;
    }
  });
  const external = links.filter((href) => !internal.includes(href));

  const images = unique((html.match(/<img\b[^>]*>/gi) ?? []).map((tag) => attr(tag, "src")).filter(Boolean).map((src) => absoluteHref(base, src) ?? src));
  const scripts = (html.match(/<script\b[^>]*>/gi) ?? []).length;
  const styles = (html.match(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi) ?? []).length;
  const forms = (html.match(/<form\b[^>]*>/gi) ?? []).length;

  const text = stripTags(html.replace(/<head[\s\S]*?<\/head>/gi, " "));
  const words = text ? text.split(/\s+/).filter((word) => /[a-z0-9]/i.test(word)).length : 0;
  const emails = unique((html.match(EMAIL) ?? []).map((mail) => mail.toLowerCase())).filter((mail) => !/\.(png|jpe?g|gif|webp|svg)$/i.test(mail)).slice(0, 12);
  const phones = unique((text.match(PHONE) ?? []).map((phone) => phone.trim()).filter((phone) => phone.replace(/\D/g, "").length >= 8)).slice(0, 8);

  const sitemapHref = html.match(/<link[^>]+rel=["']sitemap["'][^>]+href=["']([^"']+)["']/i)?.[1] ?? "";
  const sitemapUrl = sitemapHref ? (absoluteHref(base, sitemapHref) ?? `${base.origin}/sitemap.xml`) : `${base.origin}/sitemap.xml`;
  const sitemap = await fetchText(sitemapUrl, { timeout: 8_000, maxBytes: 400_000 }).catch(() => null);
  const sitemapCount = sitemap?.ok ? (sitemap.body.match(/<loc>/gi) ?? []).length : 0;

  const lines: Line[] = [
    { k: "title", text: `crawl ${result.url}` },
    { k: "sub", text: `${result.status} · ${(result.bytes / 1024).toFixed(0)} KB · ${result.ms} ms · ${type.split(";")[0] || "unknown"}` },
    { k: "sep" },
    { k: "kv", key: "Title", value: titleOf(html) || "—" },
    { k: "kv", key: "Description", value: truncate(metaTag(html, "description"), 220) || "—" },
    { k: "kv", key: "Language", value: attr(html.match(/<html\b[^>]*>/i)?.[0] ?? "", "lang") || "not declared" },
    { k: "kv", key: "Words", value: words.toLocaleString("en-US") },
  ];
  const canonical = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1];
  if (canonical) lines.push({ k: "kv", key: "Canonical", value: canonical });

  lines.push({ k: "sep" });
  for (const group of headings) {
    lines.push({ k: "text", text: `${group.level.toUpperCase()}: ${group.items.length}` + (group.items.length ? ` — ${group.items.slice(0, 4).map((item) => truncate(item, 70)).join(" · ")}` : "") });
  }

  lines.push({ k: "sep" });
  lines.push({ k: "kv", key: "Links", value: `${links.length} total · ${internal.length} on this site · ${external.length} elsewhere` });
  for (const href of internal.filter((link) => link !== result.url).slice(0, 8)) lines.push({ k: "link", text: truncate(href, 100), href });
  if (external.length) {
    lines.push({ k: "text", text: "Elsewhere:" });
    for (const href of external.slice(0, 8)) lines.push({ k: "link", text: truncate(href, 100), href });
  }

  lines.push({ k: "sep" });
  lines.push({ k: "kv", key: "Images", value: String(images.length) });
  for (const src of images.slice(0, 3)) lines.push({ k: "link", text: truncate(src, 100), href: src });
  lines.push({ k: "kv", key: "Scripts / styles / forms", value: `${scripts} / ${styles} / ${forms}` });

  if (emails.length || phones.length) {
    lines.push({ k: "sep" });
    if (emails.length) lines.push({ k: "kv", key: "E-mails", value: emails.join(", ") });
    if (phones.length) lines.push({ k: "kv", key: "Phones", value: phones.join(", ") });
  }

  lines.push({ k: "sep" });
  lines.push({ k: sitemapCount ? "ok" : "text", text: sitemapCount ? `sitemap.xml lists ${sitemapCount} pages — ${sitemapUrl}` : `no sitemap found at ${sitemapUrl}` });

  return { tool: "crawl", title: `Page crawler — ${base.host}`, ms: toolFloor(started), lines };
}
