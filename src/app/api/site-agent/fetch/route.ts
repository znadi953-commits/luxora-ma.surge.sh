/* Site Agent — lecture d'un site client.
   Le client colle l'URL de son site : on lit la page publique (HTML seulement,
   1 Mo max, 12 s max), on en extrait titre + texte lisible + liens, et on rend
   le tout au navigateur — rien n'est stocké côté serveur. Les adresses privées
   (localhost, réseaux internes) sont refusées : ce lecteur ne sert qu'à lire
   des sites publics, pas à sonder un réseau. 10 sites par heure et par adresse. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const LIMIT = 10;
const WINDOW = 3_600_000;
const seen = new Map<string, { count: number; reset: number }>();

function allow(address: string): boolean {
  const now = Date.now();
  const cell = seen.get(address);
  if (!cell || now > cell.reset) {
    seen.set(address, { count: 1, reset: now + WINDOW });
    return true;
  }
  cell.count += 1;
  return cell.count <= LIMIT;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

function privateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h === "::1") return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h)) return true;
  const m = h.match(/^172\.(\d+)\./);
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
  return false;
}

function toText(html: string, base: URL): { title: string; text: string } {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const links: string[] = [];
  for (const m of html.matchAll(/<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const u = new URL(m[1], base);
      const label = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (u.origin === base.origin && label && !u.hash.startsWith("#")) links.push(`- ${label} → ${u.pathname}`);
    } catch { /* lien illisible */ }
    if (links.length >= 40) break;
  }
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#3[49];/g, "'")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 2)
    .join("\n");
  const text = `${body.slice(0, 15_000)}${links.length ? `\n\nPages et liens du site :\n${[...new Set(links)].join("\n")}` : ""}`.slice(0, 18_000);
  return { title, text };
}

export async function POST(request: Request) {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!allow(address)) return Response.json({ error: "Trop de sites analysés pour le moment — réessayez plus tard." }, { status: 429, headers: CORS });

  let body: { url?: unknown };
  try {
    body = (await request.json()) as { url?: unknown };
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400, headers: CORS });
  }
  let url: URL;
  try {
    url = new URL(String(body.url ?? "").trim());
  } catch {
    return Response.json({ error: "URL illisible — exemple : https://monsite.com" }, { status: 400, headers: CORS });
  }
  if (!/^https?:$/.test(url.protocol) || privateHost(url.hostname) || !url.hostname.includes(".")) {
    return Response.json({ error: "Seuls les sites publics en http(s) sont acceptés." }, { status: 400, headers: CORS });
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    const res = await fetch(url.toString(), {
      signal: ctrl.signal,
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ZinSiteAgent/1.0)", Accept: "text/html" },
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return Response.json({ error: `Le site répond ${res.status} — vérifiez l'adresse.` }, { status: 502, headers: CORS });
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("html") && !type.includes("text")) {
      return Response.json({ error: "Cette adresse ne renvoie pas une page web lisible." }, { status: 502, headers: CORS });
    }
    const html = (await res.text()).slice(0, 1_000_000);
    const { title, text } = toText(html, url);
    if (text.length < 80) {
      return Response.json({ error: "Page presque vide ou construite entièrement en JavaScript — l'agent n'y voit pas assez de texte. Essayez une page avec du contenu visible." }, { status: 502, headers: CORS });
    }
    return Response.json({ site: { url: url.toString(), title: title || url.hostname, content: text }, chars: text.length }, { headers: CORS });
  } catch {
    return Response.json({ error: "Site injoignable ou trop lent (12 s max) — vérifiez l'adresse et réessayez." }, { status: 502, headers: CORS });
  }
}
