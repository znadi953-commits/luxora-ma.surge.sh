import type { Asset, SiteFacts } from "./types";

/* La lecture — agent 1.
 *
 * Ce que fait ce fichier, et rien d'autre : il demande la page au serveur qui la sert, comme le ferait
 * un navigateur sans cookies, et il lit la réponse. Il ne se connecte à aucun compte, il ne devine
 * aucun mot de passe, il ne modifie rien. Six requêtes GET au maximum : la page, robots.txt,
 * sitemap.xml, security.txt, et deux fichiers qu'un serveur mal configuré expose parfois (.env,
 * .git/HEAD). Toutes en lecture, toutes avec un délai, toutes sans suite.
 *
 * Le garde en haut de ce fichier existe pour une raison précise : cette fonction prend une URL tapée
 * par un visiteur et la va chercher depuis nos serveurs. Sans lui, elle pourrait servir à lire le
 * réseau interne de Vercel. Donc : http et https seulement, pas d'hôte local, pas d'IP privée, pas
 * de port exotique.
 */

const LIMIT_MS = 8_500;
const MAX_BYTES = 900_000;

export class BadUrl extends Error {}

/** http(s) public seulement — pas de localhost, pas de 10.x, pas de 169.254.169.254. */
export function assertPublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    throw new BadUrl("URL illisible");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new BadUrl("http ou https seulement");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new BadUrl("hôte local refusé");
  }
  if (host.startsWith("[") || host.includes(":")) throw new BadUrl("IPv6 littéral refusé");
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    const priv =
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224;
    if (priv) throw new BadUrl("adresse privée refusée");
  }
  if (!host.includes(".")) throw new BadUrl("nom d'hôte incomplet");
  if (url.port && !["80", "443", "8080", "3000"].includes(url.port)) throw new BadUrl("port refusé");
  return url;
}

function hostOf(value: string, base: string): string {
  try {
    return new URL(value, base).host.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function count(text: string, re: RegExp): number {
  return (text.match(re) ?? []).length;
}

function pick(text: string, re: RegExp): string {
  const found = text.match(re);
  return found ? found[1].replace(/\s+/g, " ").trim() : "";
}

/* Une sonde, deux statuts.
 *
 * `status` est la première réponse, redirections NON suivies : c'est le seul chiffre qui dit si un
 * fichier privé est vraiment servi. Un site dont la moindre URL inconnue redirige vers /login répond
 * 307, pas 200 — et ce n'est pas une exposition, c'est une porte fermée.
 *
 * `final` suit une redirection, une seule : robots.txt et sitemap.xml déménagent souvent d'un cran,
 * et on ne veut pas crier au manque pour un 301 bien propre.
 */
async function probe(base: string, path: string, note: string): Promise<{ path: string; status: number; final: number; note: string }> {
  const root = base.replace(/\/$/, "");
  const headers = { "user-agent": "Zin-diagnostic/1.0 (+lecture seule, 1 requete)", accept: "text/plain,text/html,*/*" };
  try {
    const first = await fetch(root + path, { redirect: "manual", cache: "no-store", headers, signal: AbortSignal.timeout(5_000) });
    if (first.status >= 300 && first.status < 400) {
      const location = first.headers.get("location");
      if (location) {
        const next = await fetch(new URL(location, root + path).toString(), {
          redirect: "manual",
          cache: "no-store",
          headers,
          signal: AbortSignal.timeout(5_000),
        });
        return { path, status: first.status, final: next.status, note };
      }
    }
    return { path, status: first.status, final: first.status, note };
  } catch {
    return { path, status: 0, final: 0, note };
  }
}

export async function readSite(rawUrl: string): Promise<SiteFacts> {
  const url = assertPublicUrl(rawUrl);
  const started = performance.now();

  const response = await fetch(url.toString(), {
    redirect: "follow",
    cache: "no-store",
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; Zin-diagnostic/1.0; lecture seule)",
      accept: "text/html,application/xhtml+xml,*/*;q=0.8",
      "accept-language": "fr,en;q=0.7",
    },
    signal: AbortSignal.timeout(LIMIT_MS),
  });

  const ms = Math.round(performance.now() - started);
  const buffer = await response.arrayBuffer();
  const bytes = buffer.byteLength;
  const html = new TextDecoder("utf-8", { fatal: false }).decode(buffer.slice(0, MAX_BYTES));
  const finalUrl = response.url || url.toString();
  const base = finalUrl;
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const head = html.slice(0, html.search(/<\/head>/i) > 0 ? html.search(/<\/head>/i) : 20_000);
  const body = html;

  /* ── images ─────────────────────────────────────────────────────────── */
  const imgTags = body.match(/<img\b[^>]*>/gi) ?? [];
  const images = {
    total: imgTags.length,
    noAlt: imgTags.filter((tag) => !/\balt\s*=/i.test(tag)).length,
    lazy: imgTags.filter((tag) => /\bloading\s*=\s*["']?lazy/i.test(tag)).length,
    hosts: [...new Set(imgTags.map((tag) => hostOf(pick(tag, /\bsrc\s*=\s*["']([^"']+)/i), base)).filter(Boolean))].slice(0, 6),
  };

  /* ── vidéos ─────────────────────────────────────────────────────────── */
  const videoTags = body.match(/<video\b[^>]*>/gi) ?? [];
  const iframeTags = body.match(/<iframe\b[^>]*>/gi) ?? [];
  const embedTags = iframeTags.filter((tag) => /youtube|vimeo|dailymotion|wistia|loom/i.test(tag));
  const videos = {
    tags: videoTags.length,
    embeds: embedTags.length,
    tracks: count(body, /<track\b/gi),
    hosts: [
      ...new Set(
        [...videoTags, ...embedTags].map((tag) => hostOf(pick(tag, /\bsrc\s*=\s*["']([^"']+)/i), base)).filter(Boolean),
      ),
    ].slice(0, 6),
  };

  /* ── scripts et styles ──────────────────────────────────────────────── */
  const scriptTags = body.match(/<script\b[^>]*>/gi) ?? [];
  const external = scriptTags.filter((tag) => /\bsrc\s*=/i.test(tag));
  const scripts = {
    total: scriptTags.length,
    thirdParty: external.filter((tag) => hostOf(pick(tag, /\bsrc\s*=\s*["']([^"']+)/i), base) !== hostOf(base, base)).length,
    noSri: external.filter((tag) => !/\bintegrity\s*=/i.test(tag)).length,
    inline: scriptTags.length - external.length,
    hosts: [...new Set(external.map((tag) => hostOf(pick(tag, /\bsrc\s*=\s*["']([^"']+)/i), base)).filter(Boolean))].slice(0, 8),
  };

  const styleTags = body.match(/<link\b[^>]*rel\s*=\s*["']?stylesheet[^>]*>/gi) ?? [];
  const styles = {
    total: styleTags.length,
    hosts: [...new Set(styleTags.map((tag) => hostOf(pick(tag, /\bhref\s*=\s*["']([^"']+)/i), base)).filter(Boolean))].slice(0, 6),
  };

  /* ── formulaires et liens ───────────────────────────────────────────── */
  const formTags = body.match(/<form\b[^>]*>/gi) ?? [];
  const forms = {
    total: formTags.length,
    insecure: formTags.filter((tag) => /action\s*=\s*["']http:\/\//i.test(tag)).length,
    mailto: formTags.filter((tag) => /action\s*=\s*["']mailto:/i.test(tag)).length,
  };

  const anchorTags = body.match(/<a\b[^>]*>/gi) ?? [];
  const blank = anchorTags.filter((tag) => /target\s*=\s*["']?_blank/i.test(tag));
  const links = {
    internal: anchorTags.filter((tag) => {
      const href = pick(tag, /\bhref\s*=\s*["']([^"']+)/i);
      return href && !/^(https?:)?\/\//i.test(href) && !href.startsWith("#") && !href.startsWith("mailto:");
    }).length,
    external: anchorTags.filter((tag) => {
      const href = pick(tag, /\bhref\s*=\s*["']([^"']+)/i);
      return /^https?:\/\//i.test(href) && hostOf(href, base) !== hostOf(base, base);
    }).length,
    blank: blank.length,
    blankUnsafe: blank.filter((tag) => !/rel\s*=\s*["'][^"']*(noopener|noreferrer)/i.test(tag)).length,
  };

  /* ── contenu mixte : une ressource http dans une page https ─────────── */
  const isHttps = finalUrl.startsWith("https:");
  const mixed = isHttps ? count(body, /(?:src|href)\s*=\s*["']http:\/\//gi) : 0;

  const text = body
    .replace(/<(script|style)\b.*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ");
  const emails = [...new Set(text.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) ?? [])].length;

  const title = pick(head, /<title[^>]*>([\s\S]*?)<\/title>/i) || pick(body, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1 = (body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi) ?? []).map((tag) =>
    tag.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
  );

  const security = {
    csp: "content-security-policy" in headers,
    hsts: "strict-transport-security" in headers,
    frame: "x-frame-options" in headers || /frame-ancestors/i.test(headers["content-security-policy"] ?? ""),
    nosniff: (headers["x-content-type-options"] ?? "").toLowerCase().includes("nosniff"),
    referrer: "referrer-policy" in headers,
    permissions: "permissions-policy" in headers,
    coop: "cross-origin-opener-policy" in headers || "cross-origin-resource-policy" in headers,
  };

  /* ── les cinq sondes : des fichiers publics, lus une fois ───────────── */
  const origin = new URL(finalUrl).origin;
  const probes = await Promise.all([
    probe(origin, "/robots.txt", "règles de lecture pour les robots"),
    probe(origin, "/sitemap.xml", "plan du site pour les moteurs"),
    probe(origin, "/.well-known/security.txt", "où vous joindre en cas de faille"),
    probe(origin, "/.env", "variables d'environnement (ne doit jamais répondre 200)"),
    probe(origin, "/.git/HEAD", "dépôt git exposé (ne doit jamais répondre 200)"),
  ]);

  const statusOf = (path: string) => probes.find((entry) => entry.path === path)?.final ?? 0;
  const directOf = (path: string) => probes.find((entry) => entry.path === path)?.status ?? 0;

  const assets: Asset[] = [
    ...images.hosts.slice(0, 3).map((host) => ({ kind: "image" as const, label: `${images.total} image${images.total > 1 ? "s" : ""}`, host })),
    ...(videos.tags + videos.embeds > 0
      ? [{ kind: "video" as const, label: `${videos.tags + videos.embeds} vidéo${videos.tags + videos.embeds > 1 ? "s" : ""}`, host: videos.hosts[0] }]
      : []),
    ...scripts.hosts.slice(0, 3).map((host) => ({ kind: "script" as const, label: "script", host })),
    ...(styles.total > 0 ? [{ kind: "style" as const, label: `${styles.total} feuille${styles.total > 1 ? "s" : ""}`, host: styles.hosts[0] }] : []),
    ...(forms.total > 0 ? [{ kind: "form" as const, label: `${forms.total} formulaire${forms.total > 1 ? "s" : ""}` }] : []),
  ];

  const notes: string[] = [];
  if (bytes >= MAX_BYTES) notes.push("page tronquée à 900 Ko pour l'analyse");
  if (directOf("/.env") === 200) notes.push("/.env répond 200 directement");
  if (directOf("/.git/HEAD") === 200) notes.push("/.git/HEAD répond 200 directement");

  return {
    requestedUrl: url.toString(),
    finalUrl,
    status: response.status,
    ok: response.ok,
    ms,
    bytes,
    https: isHttps,
    server: headers["server"] ?? "",
    poweredBy: headers["x-powered-by"] ?? "",
    title,
    description: pick(head, /<meta[^>]+name\s*=\s*["']description["'][^>]+content\s*=\s*["']([^"']*)/i) ||
      pick(head, /<meta[^>]+content\s*=\s*["']([^"']*)["'][^>]+name\s*=\s*["']description["']/i),
    lang: pick(body, /<html[^>]+lang\s*=\s*["']([^"']+)/i),
    canonical: pick(head, /<link[^>]+rel\s*=\s*["']canonical["'][^>]+href\s*=\s*["']([^"']+)/i),
    viewport: /<meta[^>]+name\s*=\s*["']viewport["']/i.test(head),
    h1,
    headings: {
      h1: count(body, /<h1\b/gi),
      h2: count(body, /<h2\b/gi),
      h3: count(body, /<h3\b/gi),
    },
    images,
    videos,
    scripts,
    styles,
    forms,
    links,
    headers,
    security,
    mixed,
    emails,
    probes,
    robots: statusOf("/robots.txt"),
    sitemap: statusOf("/sitemap.xml"),
    assets,
    notes,
  };
}
