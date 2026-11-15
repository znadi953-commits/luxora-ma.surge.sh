import type { GraphEdge, GraphNode, RepoGraph } from "./graph";

/* Any website, drawn as a map.
 *
 * The repository reader answers "how is this code put together"; this answers the same question
 * about a website: what are its pages, which one leads to which, where do people come from and where
 * do they leave, what is it built with, and which pages are dead ends. A stranger's site, or your
 * own, in about ten seconds — no account, no key, nothing stored.
 *
 * Rules it keeps, because it is fetching a stranger's server:
 *   · only http/https, never an address inside the network it runs on (see `refuse`)
 *   · the home page first, then at most eleven more, all on the same host, five at a time
 *   · every request has a timeout and a size cap, and a browser-like User-Agent so a site that
 *     blocks anonymous scrapers answers honestly instead of hanging
 */

const MAX_PAGES = 12;
const PAGE_TIMEOUT = 12_000;
const MAX_HTML = 900_000;
const UA = "Mozilla/5.0 (compatible; ZinMap/1.0; +https://luxora-studio-blush.vercel.app)";

export type SiteInfo = {
  url: string;
  origin: string;
  title: string;
  description: string;
  lang: string;
  tech: string[];
  words: number;
  images: number;
  forms: number;
  headings: { level: number; text: string }[];
  pages: { path: string; title: string; status: number; words: number; inLinks: number; outLinks: number; ms: number }[];
  external: { host: string; links: number }[];
  sitemap: boolean;
  robots: boolean;
  missing: string[];
};

export type SiteGraph = RepoGraph & { mode: "site"; site: SiteInfo };

/** `example.com`, `https://example.com/page` → a URL, or null. */
export function parseSiteInput(input: string): URL | null {
  const text = input.trim().slice(0, 300);
  if (!text) return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  if (!url.hostname.includes(".")) return null;
  return url;
}

/** Addresses this server must never be tricked into calling. */
export function refuse(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (["localhost", "localhost.localdomain", "metadata", "metadata.google.internal"].includes(host)) return "That address is this machine, not a website.";
  if (/\.(local|internal|lan|home|arpa)$/.test(host)) return "That address is inside a private network.";
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(":")) {
    const parts = host.split(".").map(Number);
    const privateV4 =
      parts.length === 4 &&
      (parts[0] === 10 ||
        parts[0] === 127 ||
        (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
        (parts[0] === 192 && parts[1] === 168) ||
        (parts[0] === 169 && parts[1] === 254) ||
        parts[0] === 0);
    const privateV6 = host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80");
    if (privateV4 || privateV6) return "That address is inside a private network.";
  }
  return null;
}

const SKIP_EXT = /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp|pdf|zip|gz|tgz|css|js|json|xml|txt|mp4|mp3|webm|woff2?|ttf|otf|eot|rss|atom)$/i;

function entity(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

export type PageRead = {
  url: string;
  path: string;
  status: number;
  ms: number;
  title: string;
  description: string;
  lang: string;
  words: number;
  images: number;
  forms: number;
  headings: { level: number; text: string }[];
  links: string[];
  external: string[];
  tech: string[];
  html: string;
};

export function readPage(url: URL, status: number, ms: number, html: string): PageRead {
  const head = html.slice(0, html.search(/<\/head>/i) > 0 ? html.search(/<\/head>/i) : 20_000);
  const title = entity(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "");
  const description = entity(
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(head)?.[1] ??
      /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i.exec(head)?.[1] ??
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i.exec(head)?.[1] ??
      "",
  );
  const lang = (/<html[^>]+lang=["']([a-zA-Z-]{2,12})["']/i.exec(head)?.[1] ?? "").toLowerCase();

  const headings: { level: number; text: string }[] = [];
  for (const match of html.matchAll(/<h([1-3])[^>]*>([\s\S]{0,300}?)<\/h\1>/gi)) {
    const text = entity(match[2].replace(/<[^>]+>/g, " "));
    if (text && text.length < 140) headings.push({ level: Number(match[1]), text });
    if (headings.length >= 24) break;
  }

  const links: string[] = [];
  const external: string[] = [];
  for (const match of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["']/gi)) {
    const href = match[1].trim();
    if (!href || /^(mailto:|tel:|javascript:|data:)/i.test(href)) continue;
    let resolved: URL;
    try {
      resolved = new URL(href, url);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(resolved.protocol)) continue;
    if (resolved.host === url.host) {
      if (SKIP_EXT.test(resolved.pathname)) continue;
      const clean = `${resolved.pathname.replace(/\/$/, "") || "/"}`;
      if (!links.includes(clean)) links.push(clean);
    } else if (!external.includes(resolved.host)) {
      external.push(resolved.host);
    }
  }

  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const text = entity(body.replace(/<[^>]+>/g, " "));

  const tech: string[] = [];
  const hint = (name: string, test: RegExp) => {
    if (test.test(html)) tech.push(name);
  };
  hint("Next.js", /\/_next\/static|__NEXT_DATA__/);
  hint("React", /data-reactroot|react-dom|__REACT_DEVTOOLS/);
  hint("Vue", /data-v-[0-9a-f]{6,}|__NUXT__/);
  hint("Nuxt", /__NUXT__|\/_nuxt\//);
  hint("Svelte", /svelte-[a-z0-9]{6,}|__sveltekit/);
  hint("Astro", /astro-island|astro-route-announcer/);
  hint("WordPress", /wp-content|wp-includes/);
  hint("Shopify", /cdn\.shopify\.com|shopify\.theme/);
  hint("Wix", /static\.parastorage\.com/);
  hint("Squarespace", /squarespace\.com|static1\.squarespace/);
  hint("Tailwind CSS", /tailwind|--tw-/);
  hint("Google Analytics", /gtag\(|googletagmanager\.com/);
  hint("Cloudflare", /cdnjs\.cloudflare\.com|cloudflare\.com\/cdn-cgi/);
  hint("jQuery", /jquery(\.min)?\.js/);
  hint("Bootstrap", /bootstrap(\.min)?\.(css|js)/);

  return {
    url: url.toString(),
    path: url.pathname.replace(/\/$/, "") || "/",
    status,
    ms,
    title: title || url.hostname,
    description,
    lang,
    words: text.split(/\s+/).filter(Boolean).length,
    images: (html.match(/<img\s/gi) ?? []).length,
    forms: (html.match(/<form[\s>]/gi) ?? []).length,
    headings,
    links,
    external,
    tech,
    html,
  };
}

async function fetchPage(url: URL): Promise<PageRead | { error: string; path: string; status: number }> {
  const started = Date.now();
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(PAGE_TIMEOUT),
      headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" },
      cache: "no-store",
    });
    const type = response.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml/i.test(type)) {
      return { error: "not an HTML page", path: url.pathname || "/", status: response.status };
    }
    const html = (await response.text()).slice(0, MAX_HTML);
    return readPage(url, response.status, Date.now() - started, html);
  } catch (problem) {
    return {
      error: problem instanceof Error && problem.name === "TimeoutError" ? "no answer within 12 s" : "the site did not answer",
      path: url.pathname.replace(/\/$/, "") || "/",
      status: 0,
    };
  }
}

/** The pages worth crawling first: the home, the nav, and the four pages every business has. */
function priorityOrder(links: string[]): string[] {
  const wanted = /(^\/$|\/(about|services|pricing|price|contact|products?|projets?|work|blog|menu|shop|team|nous|contactez|tarifs)(\/|$))/i;
  return [...links].sort((a, b) => {
    const aScore = (wanted.test(a) ? 0 : 10) + a.split("/").length;
    const bScore = (wanted.test(b) ? 0 : 10) + b.split("/").length;
    return aScore - bScore || a.length - b.length;
  });
}

export async function crawlSite(input: string): Promise<SiteGraph> {
  const start = parseSiteInput(input);
  if (!start) throw new Error("That does not look like a website address. Try example.com or https://example.com.");
  const blocked = refuse(start);
  if (blocked) throw new Error(blocked);

  const home = await fetchPage(start);
  if ("error" in home) throw new Error(`That site did not answer (${home.error}).`);

  /* same host only, and never the same page twice */
  const origin = start.origin;
  const seen = new Set<string>([home.path]);
  const queue = priorityOrder(home.links).filter((path) => !seen.has(path));
  const pages: PageRead[] = [home];

  const workers = Array.from({ length: 5 }, async () => {
    for (;;) {
      const path = queue.shift();
      if (!path || pages.length >= MAX_PAGES) return;
      if (seen.has(path)) continue;
      seen.add(path);
      const next = await fetchPage(new URL(path, origin));
      if (!("error" in next)) pages.push(next);
    }
  });
  await Promise.all(workers);
  /* five workers can each step over the cap by one; trim once, and every count below is truthful */
  if (pages.length > MAX_PAGES) pages.length = MAX_PAGES;

  /* ── the map ───────────────────────────────────────────────────────────────
     One node per page, edges where a page links to another page we actually read.
     External hosts become the "packages" of a website: the things it depends on. */
  const known = new Set(pages.map((page) => page.path));
  const inLinks = new Map<string, number>();
  const outLinks = new Map<string, number>();
  const edges: GraphEdge[] = [];
  const externalCount = new Map<string, number>();

  for (const page of pages) {
    let out = 0;
    for (const link of page.links) {
      if (!known.has(link) || link === page.path) continue;
      const key = `${page.path}->${link}`;
      if (edges.some((edge) => `${edge.from}->${edge.to}` === key)) continue;
      edges.push({ from: page.path, to: link, kind: "import" });
      out += 1;
      inLinks.set(link, (inLinks.get(link) ?? 0) + 1);
    }
    outLinks.set(page.path, out);
    for (const host of page.external) externalCount.set(host, (externalCount.get(host) ?? 0) + 1);
  }

  const nodes: GraphNode[] = pages.map((page) => ({
    id: page.path,
    label: page.path === "/" ? "home" : page.path.split("/").filter(Boolean).slice(-1)[0]?.slice(0, 22) || page.path,
    kind: "file",
    lang: "html",
    loc: page.words,
    symbols: page.forms,
    folder: page.path.split("/").filter(Boolean)[0] ?? "/",
    weight: 1 + (inLinks.get(page.path) ?? 0) * 3 + Math.min(12, Math.floor(page.words / 120)),
  }));

  for (const [host, links] of [...externalCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14)) {
    nodes.push({ id: `ext:${host}`, label: host.replace(/^www\./, "").slice(0, 22), kind: "package", folder: "external", weight: links });
    const from = pages.find((page) => page.external.includes(host));
    if (from) edges.push({ from: from.path, to: `ext:${host}`, kind: "uses" });
  }

  const site: SiteInfo = {
    url: start.toString(),
    origin,
    title: home.title,
    description: home.description,
    lang: home.lang,
    tech: [...new Set(pages.flatMap((page) => page.tech))],
    words: home.words,
    images: home.images,
    forms: pages.reduce((total, page) => total + page.forms, 0),
    headings: home.headings.slice(0, 12),
    pages: pages.map((page) => ({
      path: page.path,
      title: page.title,
      status: page.status,
      words: page.words,
      inLinks: inLinks.get(page.path) ?? 0,
      outLinks: outLinks.get(page.path) ?? 0,
      ms: page.ms,
    })),
    external: [...externalCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([host, links]) => ({ host, links })),
    sitemap: false,
    robots: false,
    missing: [],
  };

  /* the two files a site is supposed to have, and usually does not */
  const [sitemap, robots] = await Promise.all([
    fetch(new URL("/sitemap.xml", origin), { method: "HEAD", signal: AbortSignal.timeout(6000), headers: { "user-agent": UA } }).then((response) => response.ok).catch(() => false),
    fetch(new URL("/robots.txt", origin), { method: "HEAD", signal: AbortSignal.timeout(6000), headers: { "user-agent": UA } }).then((response) => response.ok).catch(() => false),
  ]);
  site.sitemap = sitemap;
  site.robots = robots;
  site.missing = [
    sitemap ? "" : "no /sitemap.xml",
    robots ? "" : "no /robots.txt",
    home.description ? "" : "no meta description on the home page",
    home.headings.some((heading) => heading.level === 1) ? "" : "no <h1> on the home page",
    /* only a claim we can back: no page we read links to anything that looks like a way to reach them */
    pages.some((page) => [page.path, ...page.links].some((path) => /(contact|support|aide|kontakt|nous|help)/i.test(path)))
      ? ""
      : "no contact or support page anywhere in the pages read",
  ].filter(Boolean);

  const readingOrder = priorityOrder(pages.map((page) => page.path)).slice(0, 8);

  return {
    mode: "site",
    repo: `${start.hostname}`,
    owner: start.hostname,
    name: start.pathname.replace(/\//g, "") || "home",
    branch: "live",
    nodes,
    edges,
    stats: {
      files: pages.length,
      folders: new Set(nodes.map((node) => node.folder)).size,
      lines: pages.reduce((total, page) => total + page.words, 0),
      symbols: pages.reduce((total, page) => total + page.forms, 0),
      edges: edges.length,
      packages: externalCount.size,
      languages: [{ lang: "html", files: pages.length }],
    },
    hotspots: pages
      .map((page) => ({
        path: page.path,
        loc: page.words,
        symbols: page.forms,
        importedBy: inLinks.get(page.path) ?? 0,
        imports: outLinks.get(page.path) ?? 0,
      }))
      .sort((a, b) => b.importedBy - a.importedBy || b.loc - a.loc)
      .slice(0, 8),
    orphans: pages.filter((page) => page.path !== "/" && !(inLinks.get(page.path) ?? 0)).map((page) => page.path),
    hubs: [...inLinks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([path, importedBy]) => ({ path, importedBy })),
    packages: [...externalCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, uses]) => ({ name, uses })),
    cycles: [],
    entryPoints: ["/"],
    folders: [...new Set(pages.map((page) => page.path.split("/").filter(Boolean)[0] ?? "/"))].map((folder) => ({
      path: folder,
      files: pages.filter((page) => (page.path.split("/").filter(Boolean)[0] ?? "/") === folder).length,
      lines: pages.filter((page) => (page.path.split("/").filter(Boolean)[0] ?? "/") === folder).reduce((total, page) => total + page.words, 0),
    })),
    readingOrder,
    site,
  };
}

/** What the agent reads when asked to walk somebody through a site. */
export function siteText(graph: SiteGraph): string {
  const site = graph.site;
  return [
    `${site.origin} — “${site.title}”${site.lang ? ` (${site.lang})` : ""}`,
    site.description ? `meta description: ${site.description}` : "meta description: none",
    `${graph.stats.files} pages read · ${graph.stats.edges} links between them · ${graph.stats.packages} external hosts · ${graph.stats.lines.toLocaleString("en-US")} words`,
    site.tech.length ? `built with: ${site.tech.join(", ")}` : "built with: nothing it admits to",
    `home page headings: ${site.headings.map((heading) => `h${heading.level} ${heading.text}`).join(" · ")}`,
    `most linked to: ${graph.hubs.map((hub) => `${hub.path} ← ${hub.importedBy}`).join(" · ") || "nothing links anywhere"}`,
    `pages: ${site.pages.map((page) => `${page.path} (${page.words} words, ${page.inLinks} in, ${page.outLinks} out)`).join(" · ")}`,
    `external: ${site.external.map((entry) => `${entry.host}×${entry.links}`).join(", ") || "none"}`,
    graph.orphans.length ? `pages nothing links to: ${graph.orphans.join(", ")}` : "no orphan pages found",
    site.missing.length ? `missing or weak: ${site.missing.join("; ")}` : "sitemap, robots, description and h1 all present",
    `look at these in this order: ${graph.readingOrder.join(" → ")}`,
  ].join("\n");
}
