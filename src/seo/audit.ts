/* On-page SEO audit, free and keyless.

   OpenSEO (MIT, © 2026 Ben Senescu) is the reference for what a useful audit asks: is the page
   indexable, can a search engine read a clear title/description/heading, is the content deep
   enough, do the social cards and the sitemap exist, and what does the market actually search
   for. OpenSEO gets search volumes from a paid DataForSEO key; here the keyword half comes from
   two public, keyless feeds (Google's own suggest endpoint and Datamuse), so the audit is real
   on a free plan. No code copied from OpenSEO — the checks are written for Zin. */

export type SeoCheck = {
  id: string;
  label: string;
  ok: boolean;
  weight: number;
  detail: string;
  fix?: string;
};

export type KeywordIdea = { phrase: string; source: "google" | "related" | "question" };

export type SeoAudit = {
  ok: true;
  url: string;
  finalUrl: string;
  status: number;
  ttfbMs: number;
  totalMs: number;
  htmlKb: number;
  title: string;
  description: string;
  score: number;
  grade: string;
  checks: SeoCheck[];
  headings: { level: number; text: string }[];
  words: number;
  /** what a rendering browser showed, when the HTML alone was too thin to judge */
  renderedWords?: number | null;
  images: { total: number; missingAlt: number };
  links: { internal: number; external: number; sample: { href: string; text: string }[] };
  social: { og: Record<string, string>; twitter: Record<string, string>; jsonLd: number };
  files: { robots: boolean; sitemap: boolean; favicon: boolean };
  keywords: KeywordIdea[];
  seed: string;
  text: string;
};

const UA = "Mozilla/5.0 (compatible; ZinSeo/1.0; +https://luxora-studio-blush.vercel.app)";

function decode(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)));
}

function attr(tag: string, name: string): string {
  const match = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return decode((match?.[2] ?? match?.[3] ?? match?.[4] ?? "").trim());
}

function metaTags(html: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, "name") || attr(tag, "property") || attr(tag, "itemprop")).toLowerCase();
    const value = attr(tag, "content");
    if (key && value && !found.has(key)) found.set(key, value);
  }
  return found;
}

function cleanUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase();
    if (!host.includes(".") || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
    if (/^(?:127|10|0)\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) return null;
    if (/^172\.(?:1[6-9]|2\d|3[01])\./.test(host) || host.startsWith("[")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Some pages are drawn in the browser: the HTML a crawler receives is a skeleton. Ask a free,
 *  keyless renderer what a person actually sees, and report both numbers instead of scoring the
 *  skeleton and calling it a content problem. It is a fallback, not a dependency: unreachable
 *  renderer → the audit carries on with what it fetched itself. */
async function renderedWords(url: string): Promise<number | null> {
  try {
    const response = await fetch(`https://r.jina.ai/${url}`, {
      headers: { "User-Agent": UA, "X-Return-Format": "text" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) return null;
    const text = (await response.text()).slice(0, 400_000);
    const count = text.split(/\s+/).filter(Boolean).length;
    return count > 20 ? count : null;
  } catch {
    return null;
  }
}

/** Plain text of the page, for the word count. */
function visibleText(html: string): string {
  return decode(
    html
      .replace(/<(script|style|noscript|svg|template|iframe|head)[\s>][\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** The tab icon: what the page declares, then the two defaults a browser tries. */
async function iconFound(html: string, base: string): Promise<{ ok: boolean; detail: string }> {
  const declared = /<link[^>]+rel=["']?(?:shortcut\s+)?icon["']?[^>]*>/gi.exec(html)?.[0] ?? "";
  const href = /href=["']([^"']+)["']/i.exec(declared)?.[1] ?? "";
  if (href) {
    try {
      const target = new URL(href, base).toString();
      const answer = await head(target);
      return { ok: answer.ok, detail: answer.ok ? `Found (declared: ${href.split("?")[0]}).` : `Declared ${href} but it did not answer.` };
    } catch {
      /* a broken href: fall through to the defaults */
    }
  }
  for (const path of ["/favicon.ico", "/icon.svg", "/icon.png", "/apple-icon.png"]) {
    const answer = await head(new URL(path, base).toString());
    if (answer.ok) return { ok: true, detail: `Found ${path}.` };
  }
  return { ok: false, detail: "Not found — no <link rel=\"icon\"> and no /favicon.ico." };
}

async function head(url: string): Promise<{ ok: boolean; status: number; type: string }> {
  const response = await fetch(url, { method: "GET", headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(7_000) }).catch(() => null);
  if (!response) return { ok: false, status: 0, type: "" };
  const type = response.headers.get("content-type") ?? "";
  /* read a little of the body so the connection is not left hanging on some hosts */
  await response.body?.cancel().catch(() => undefined);
  return { ok: response.ok, status: response.status, type };
}

/** What people search for around a seed phrase: Google's suggestions, Datamuse's related words. */
async function keywordIdeas(seed: string, language: string): Promise<KeywordIdea[]> {
  const phrase = seed.replace(/\s+/g, " ").trim().slice(0, 80);
  if (phrase.length < 3) return [];
  const hl = /^(fr|ar|es|de)$/.test(language) ? language : "en";
  const suggest = async (query: string): Promise<string[]> => {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=${hl}&q=${encodeURIComponent(query)}`;
    const response = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(6_000) }).catch(() => null);
    if (!response?.ok) return [];
    const raw = await response.text().catch(() => "");
    try {
      const parsed = JSON.parse(raw) as [string, string[]];
      return Array.isArray(parsed?.[1]) ? parsed[1] : [];
    } catch {
      return [];
    }
  };
  const related = async (): Promise<string[]> => {
    const url = `https://api.datamuse.com/words?ml=${encodeURIComponent(phrase.split(" ").slice(-1)[0] ?? phrase)}&max=12`;
    const response = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(6_000) }).catch(() => null);
    if (!response?.ok) return [];
    const words = (await response.json().catch(() => [])) as { word?: string }[];
    return words.map((entry) => entry.word ?? "").filter(Boolean);
  };
  const [base, best, cheap, questions, words] = await Promise.all([
    suggest(phrase),
    suggest(`best ${phrase}`),
    suggest(`${phrase} price`),
    suggest(`how ${phrase}`),
    related(),
  ]);
  const seen = new Set<string>();
  const out: KeywordIdea[] = [];
  const push = (text: string, source: KeywordIdea["source"]) => {
    const clean = text.trim().toLowerCase();
    if (clean.length < 3 || seen.has(clean) || clean === phrase.toLowerCase()) return;
    seen.add(clean);
    out.push({ phrase: clean, source });
  };
  for (const item of base) push(item, "google");
  for (const item of [...best, ...cheap]) push(item, "google");
  for (const item of questions) push(item, item.startsWith("how") || /\?$/.test(item) ? "question" : "google");
  for (const item of questions.filter((item) => /^(how|what|why|when|where|which|who|comment|pourquoi|quelle?|est-ce)/i.test(item))) push(item, "question");
  for (const word of words) push(word, "related");
  return out.slice(0, 40);
}

export async function seoAudit(input: { url: string; keywords?: boolean }): Promise<SeoAudit | { ok: false; error: string }> {
  const url = cleanUrl(input.url);
  if (!url) return { ok: false, error: "That is not a public http(s) address." };
  const started = Date.now();
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "Accept-Language": "en,fr;q=0.8,ar;q=0.7" },
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (error) {
    return { ok: false, error: `The page did not answer: ${error instanceof Error ? error.message : String(error)}` };
  }
  const ttfbMs = Date.now() - started;
  const html = (await response.text().catch(() => "")).slice(0, 3_000_000);
  const totalMs = Date.now() - started;
  const finalUrl = response.url || url;
  const base = new URL(finalUrl);
  const host = base.hostname.replace(/^www\./, "");

  if (!/html|xml/i.test(response.headers.get("content-type") ?? "html") || !/<html|<body|<!doctype/i.test(html.slice(0, 4_000))) {
    return { ok: false, error: "That address does not return an HTML page (it may be a file, an API or an image)." };
  }

  const meta = metaTags(html);
  const title = decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const description = (meta.get("description") ?? "").trim();
  const headings: { level: number; text: string }[] = [];
  for (const match of html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const text = decode(match[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (text) headings.push({ level: Number(match[1]), text: text.slice(0, 160) });
  }
  const h1 = headings.filter((heading) => heading.level === 1);
  const h2 = headings.filter((heading) => heading.level === 2);

  const imageTags = html.match(/<img\b[^>]*>/gi) ?? [];
  const missingAlt = imageTags.filter((tag) => !/\balt\s*=/i.test(tag)).length;

  const anchors = [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((match) => ({
    href: attr(match[0], "href"),
    text: decode(match[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 60),
  }));
  const internal = anchors.filter((link) => link.href && !/^(?:https?:)?\/\//i.test(link.href) && !/^(?:mailto:|tel:|javascript:|#)/i.test(link.href));
  const external = anchors.filter((link) => /^https?:\/\//i.test(link.href) && !link.href.includes(host));

  const canonical = attr((/<link\b[^>]*rel\s*=\s*["']?canonical[^>]*>/i.exec(html) ?? [""])[0] ?? "", "href");
  const lang = attr((/<html\b[^>]*>/i.exec(html) ?? [""])[0] ?? "", "lang");
  const robotsMeta = (meta.get("robots") ?? "").toLowerCase();
  const jsonLd = (html.match(/<script[^>]+application\/ld\+json[^>]*>/gi) ?? []).length;
  const words = visibleText(html).split(/\s+/).filter(Boolean).length;
  /* 250 words in the raw HTML is the line between "a page" and "a shell that needs JavaScript" */
  const rendered = words < 250 ? await renderedWords(finalUrl) : null;
  const okStatus = response.ok;
  const noindex = /noindex|none/.test(robotsMeta);

  const og: Record<string, string> = {};
  const twitter: Record<string, string> = {};
  for (const [key, value] of meta) {
    if (key.startsWith("og:")) og[key.slice(3)] = value;
    if (key.startsWith("twitter:")) twitter[key.slice(8)] = value;
  }

  const [robotsFile, sitemapFile, faviconFile] = await Promise.all([
    head(new URL("/robots.txt", base).toString()),
    head(new URL("/sitemap.xml", base).toString()),
    iconFound(html, base.toString()),
  ]);
  const robotsBody = robotsFile.ok ? await fetch(new URL("/robots.txt", base).toString(), { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(6_000) }).then((r) => r.text()).catch(() => "") : "";
  const sitemapInRobots = /sitemap:/i.test(robotsBody);

  const checks: SeoCheck[] = [];
  const add = (check: SeoCheck) => checks.push(check);

  add({ id: "https", label: "Served over HTTPS", ok: finalUrl.startsWith("https://"), weight: 4, detail: finalUrl.startsWith("https://") ? "Encrypted." : "Served over http.", fix: "Put a free certificate in front of the site (Vercel, Cloudflare) and redirect http → https." });
  add({ id: "status", label: "Page answers 200", ok: okStatus, weight: 6, detail: `HTTP ${response.status}.`, fix: okStatus ? undefined : "The page must answer 200 without a login, a redirect chain or a JavaScript wall." });
  add({
    id: "title",
    label: "Title tag 10–65 characters",
    ok: title.length >= 10 && title.length <= 65,
    weight: 6,
    detail: title ? `“${title}” (${title.length} characters).` : "No title.",
    fix: title ? (title.length > 65 ? "Shorten it: the words after ~60 characters are cut in the results." : "Lengthen it with the main keyword and the place.") : "Add a <title> with the main keyword and the brand.",
  });
  add({
    id: "description",
    label: "Meta description 50–165 characters",
    ok: description.length >= 50 && description.length <= 165,
    weight: 6,
    detail: description ? `${description.length} characters.` : "No meta description.",
    fix: description ? (description.length > 165 ? "Trim it to ~155 characters." : "Make it say what the visitor gets and why to click.") : "Write one sentence: what, for whom, and the action.",
  });
  add({ id: "h1", label: "Exactly one H1", ok: h1.length === 1, weight: 4, detail: `${h1.length} H1${h1.length ? `: ${h1.map((heading) => heading.text).join(" · ").slice(0, 140)}` : ""}.`, fix: "One H1 per page, containing the main keyword." });
  add({ id: "h2", label: "Sections have H2 headings", ok: h2.length >= 2, weight: 3, detail: `${h2.length} H2.`, fix: "Break the page into 3–6 sections with descriptive H2s." });
  add({
    id: "content.rendered",
    label: "The content is in the HTML, not only in JavaScript",
    ok: words >= 250 || (rendered ?? 0) >= 250,
    weight: 3,
    detail: rendered
      ? `the HTML carries ${words} words; the rendered page carries ${rendered}. Google renders it, many crawlers and every social preview do not.`
      : `${words} words reach a crawler that does not run JavaScript.`,
    fix: "Server-render the text (Next.js, Astro, or plain HTML), or ship a <noscript> summary of the page's main sections.",
  });
  add({ id: "words", label: "Enough content (300+ words)", ok: (rendered ?? words) >= 300, weight: 4, detail: rendered ? `${rendered} words (rendered; ${words} in the HTML).` : `${words} words.`, fix: "Add the info a buyer needs: what it is, prices, area served, answers to the 5 questions you get every day." });
  add({
    id: "alt",
    label: "Images have alt text",
    ok: imageTags.length === 0 || missingAlt / imageTags.length <= 0.1,
    weight: 4,
    detail: `${imageTags.length} images, ${missingAlt} without alt.`,
    fix: "Describe each image in its alt attribute — for blind visitors and for image search.",
  });
  add({ id: "canonical", label: "Canonical link", ok: Boolean(canonical), weight: 3, detail: canonical ? canonical.slice(0, 120) : "None.", fix: "Add <link rel=\"canonical\"> with the one address you want indexed." });
  add({
    id: "social",
    label: "Open Graph title and image",
    ok: Boolean(og.title && (og.image || twitter.image)),
    weight: 4,
    detail: `og:title ${og.title ? "yes" : "no"} · og:image ${og.image ? "yes" : "no"} · twitter ${Object.keys(twitter).length}`,
    fix: "Add og:title, og:description and a 1200×630 og:image — that is what WhatsApp and Facebook show when the link is shared.",
  });
  add({ id: "lang", label: "<html lang> set", ok: Boolean(lang), weight: 2, detail: lang || "Missing.", fix: "Set lang=\"fr\", \"ar\" or \"en\" so search engines and screen readers know the language." });
  add({ id: "viewport", label: "Mobile viewport", ok: /width\s*=\s*device-width/i.test(meta.get("viewport") ?? ""), weight: 4, detail: meta.get("viewport") ?? "Missing.", fix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">." });
  add({
    id: "indexable",
    label: "Indexable (no noindex)",
    ok: !noindex,
    weight: 5,
    detail: robotsMeta ? `robots: ${robotsMeta}` : "No robots meta (indexable).",
    fix: "Remove noindex from a page you want found in Google.",
  });
  add({ id: "jsonld", label: "Structured data (JSON-LD)", ok: jsonLd > 0, weight: 3, detail: `${jsonLd} JSON-LD block${jsonLd === 1 ? "" : "s"}.`, fix: "Add LocalBusiness / Product / FAQ schema — it is what makes stars, prices and FAQs appear in the results." });
  add({ id: "links", label: "Internal links (5+)", ok: internal.length >= 5, weight: 3, detail: `${internal.length} internal, ${external.length} external.`, fix: "Link your pages to each other with real words, not “click here”." });
  add({ id: "robots", label: "robots.txt", ok: robotsFile.ok, weight: 3, detail: robotsFile.ok ? "Found." : "Not found (or a 404).", fix: "Add /robots.txt that allows your pages and points to the sitemap." });
  add({
    id: "sitemap",
    label: "sitemap.xml",
    ok: sitemapFile.ok || sitemapInRobots,
    weight: 3,
    detail: sitemapFile.ok ? "Found." : sitemapInRobots ? "Listed in robots.txt." : "Not found.",
    fix: "Generate /sitemap.xml with every page and submit it in Google Search Console.",
  });
  /* a declared <link rel="icon"> counts from its base too: Next serves the icon at
     /icon.svg?<hash>, so testing only /favicon.ico had it wrong twice */
  const faviconOk = faviconFile.ok;
  add({
    id: "favicon",
    label: "Favicon",
    ok: faviconOk,
    weight: 2,
    detail: faviconFile.detail,
    fix: "Add a favicon — it shows in the tab and beside the site in search.",
  });
  add({ id: "speed", label: "Fast first byte (<800 ms)", ok: ttfbMs < 800, weight: 3, detail: `${ttfbMs} ms to first byte, ${totalMs} ms for the page, ${Math.round(html.length / 1024)} KB of HTML.`, fix: "Cache the page, shrink images, and drop scripts that are not needed on first paint." });

  const total = checks.reduce((sum, check) => sum + check.weight, 0);
  const earned = checks.reduce((sum, check) => sum + (check.ok ? check.weight : 0), 0);
  const score = Math.round((earned / total) * 100);
  const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "E";

  const seed = (h1[0]?.text || title || host).replace(/\s*[|—–-]\s*[^|—–-]{0,30}$/, "").replace(/[^\p{L}\p{N}\s'’]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const keywords = input.keywords === false ? [] : await keywordIdeas(seed, lang.slice(0, 2).toLowerCase());

  const failed = checks.filter((check) => !check.ok);
  const text = [
    `${finalUrl} — SEO ${score}/100 (${grade}), HTTP ${response.status} in ${ttfbMs} ms.`,
    `Title: ${title || "(none)"}`,
    `Description: ${description || "(none)"}`,
    `Words ${words} · H1 ${h1.length} · H2 ${h2.length} · images ${imageTags.length} (${missingAlt} without alt) · links ${internal.length} internal / ${external.length} external · JSON-LD ${jsonLd}`,
    failed.length ? `To fix, in order:\n${failed.map((check) => `- ${check.label}: ${check.detail}${check.fix ? ` → ${check.fix}` : ""}`).join("\n")}` : "Every check passed.",
    keywords.length ? `What people search around "${seed}": ${keywords.slice(0, 18).map((idea) => idea.phrase).join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    ok: true,
    url,
    finalUrl,
    status: response.status,
    ttfbMs,
    totalMs,
    htmlKb: Math.round(html.length / 1024),
    title,
    description,
    score,
    grade,
    checks,
    headings: headings.slice(0, 40),
    words,
    renderedWords: rendered,
    images: { total: imageTags.length, missingAlt },
    links: { internal: internal.length, external: external.length, sample: internal.slice(0, 12) },
    social: { og, twitter, jsonLd },
    files: { robots: robotsFile.ok, sitemap: sitemapFile.ok || sitemapInRobots, favicon: faviconOk },
    keywords,
    seed,
    text,
  };
}
