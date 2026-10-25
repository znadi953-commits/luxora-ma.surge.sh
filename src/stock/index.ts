/* Free footage search — the corpus behind the montage.

   Three archives that need no API key, no card and no account:

   · Internet Archive — the Prelinger library and the open film collections:
     real motion footage, mostly 20th century, public domain. H.264 MP4s that
     play in any browser.
   · Wikimedia Commons — public-domain and CC video and pictures, with the
     licence and the author on every file.
   · NASA — rockets, planets, missions, in MP4 straight from images-api.

   The montage editor can already cut and export clips; this is what gives it
   something to cut. Nothing here is scraped from a competitor: these are the
   archives' own public APIs, called directly, keyless. */

const UA = "ZinStudioBot/1.0 (+https://luxora-studio-blush.vercel.app)";
const TIMEOUT = 7000;

export type StockKind = "video" | "image";
export type StockSource = "archive" | "wikimedia" | "nasa";

export type StockClip = {
  id: string;
  source: StockSource;
  sourceLabel: string;
  kind: StockKind;
  title: string;
  pageUrl: string;
  /** what the browser (and FFmpeg) plays or draws */
  src: string;
  /** a frame to show in the grid */
  thumb: string;
  /** source length in seconds; 0 when the archive does not say */
  seconds: number;
  width: number;
  height: number;
  license: string;
  credit: string;
};

export type StockResult = { clips: StockClip[]; took: number; errors: string[] };

export const SOURCE_LABELS: Record<StockSource, string> = {
  archive: "Internet Archive",
  wikimedia: "Wikimedia Commons",
  nasa: "NASA",
};

const ALL_SOURCES: StockSource[] = ["archive", "wikimedia", "nasa"];

/* ------------------------------------------------------------------ helpers */

function words(q: string): string[] {
  return q
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1)
    .slice(0, 8);
}

async function getJson(url: string, init?: RequestInit & { timeout?: number }): Promise<unknown> {
  const timeout = init?.timeout ?? TIMEOUT;
  const response = await fetch(url, {
    ...init,
    headers: { "user-agent": UA, accept: "application/json", ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
}

/** Which archives the browser can read straight away.

    Wikimedia sends `access-control-allow-origin: *` on its media, so a clip can
    be played and fetched from the page as it is. NASA's host sends no CORS
    header at all, and archive.org sends it on the redirect but not on the CDN
    reply it redirects to — so both go through /api/stock/file, which adds the
    header and passes Range through. Without this the montage could play those
    clips but never read their bytes, and the render would fail. */
export function playable(url: string): string {
  if (!url) return "";
  const https = url.startsWith("http://") ? `https://${url.slice(7)}` : url;
  let host = "";
  try {
    host = new URL(https).hostname.toLowerCase();
  } catch {
    return https;
  }
  const needsProxy =
    host === "images-assets.nasa.gov" ||
    host === "archive.org" ||
    host.endsWith(".archive.org") ||
    host === "upload.wikimedia.org" ||
    host === "commons.wikimedia.org";
  return needsProxy ? `/api/stock/file?u=${encodeURIComponent(https)}` : https;
}

function secondsFrom(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value * 10) / 10;
  const text = String(value ?? "").trim();
  if (!text) return 0;
  if (/^\d+(\.\d+)?$/.test(text)) return Math.round(Number(text) * 10) / 10;
  const parts = text.split(":").map((part) => Number(part));
  if (parts.some((part) => !Number.isFinite(part))) return 0;
  return Math.round(parts.reduce((total, part) => total * 60 + part, 0) * 10) / 10;
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* ------------------------------------------------------------ archive.org */

type ArchiveDoc = { identifier?: string; title?: string; year?: string | number; creator?: string | string[]; licenseurl?: string };

const ARCHIVE_FORMATS = ["h.264", "h.264 IA", "MPEG4", "512Kb MPEG4", "WebM", "Matroska", "Ogg Video", "MPEG2"];
const ARCHIVE_MAX_BYTES = 120 * 1024 * 1024;

async function archiveDocs(query: string, limit: number): Promise<ArchiveDoc[]> {
  const params = new URLSearchParams();
  params.set("q", query);
  params.set("rows", String(Math.min(24, Math.max(8, limit * 4))));
  params.set("page", "1");
  params.set("output", "json");
  for (const field of ["identifier", "title", "year", "creator", "licenseurl", "downloads", "collection"]) params.append("fl[]", field);
  const data = (await getJson(`https://archive.org/advancedsearch.php?${params.toString()}`)) as { response?: { docs?: ArchiveDoc[] } };
  return data.response?.docs ?? [];
}

async function searchArchive(q: string, kind: StockKind, limit: number): Promise<StockClip[]> {
  const tokens = words(q);
  const base = tokens.length ? `(${tokens.join(" AND ")})` : q.replace(/["\\]/g, "");
  /* archive.org's Solr does not expand wildcards in collections queries, so the
     precise form first, then the loose one, before giving up on the search */
  let docs = await archiveDocs(`${base} AND mediatype:movies AND -collection:podcasts`, limit);
  if (!docs.length && tokens.length > 1) docs = await archiveDocs(`(${tokens.join(" OR ")}) AND mediatype:movies`, limit);
  docs = docs
    .filter((doc) => {
      const identifier = String(doc.identifier ?? "");
      if (!identifier) return false;
      if (/^youtube[-_]/i.test(identifier)) return false;
      /* public meetings are public domain but they are not B-roll */
      if (/^(openpublica|cspublicaffairs|tvw)/i.test(identifier)) return false;
      return !/council meeting|planning commission|board meeting|city council/i.test(String(doc.title ?? ""));
    })
    .slice(0, Math.max(limit * 2, 8));

  const results = await Promise.all(
    docs.map(async (doc): Promise<StockClip | null> => {
      try {
        const meta = (await getJson(`https://archive.org/metadata/${encodeURIComponent(doc.identifier as string)}`, { timeout: 6000 })) as {
          files?: { name?: string; format?: string; size?: string; length?: string; width?: string; height?: string }[];
        };
        const files = (meta.files ?? []).filter((file) => file.name && file.format && ARCHIVE_FORMATS.includes(file.format));
        if (!files.length) return null;
        const sized = files
          .map((file) => ({ file, size: Number(file.size ?? 0), length: secondsFrom(file.length) }))
          .sort((a, b) => {
            const shot = (entry: { length: number }) => (entry.length >= 3 && entry.length <= 600 ? 0 : 1);
            if (shot(a) !== shot(b)) return shot(a) - shot(b);
            const byFormat = ARCHIVE_FORMATS.indexOf(a.file.format as string) - ARCHIVE_FORMATS.indexOf(b.file.format as string);
            if (byFormat !== 0) return byFormat;
            return Math.abs(a.size - 18 * 1024 * 1024) - Math.abs(b.size - 18 * 1024 * 1024);
          });
        const affordable = sized.filter((entry) => entry.size > 0 && entry.size <= ARCHIVE_MAX_BYTES);
        /* a one-gigabyte master cannot be a three-second shot: skip the item rather
           than send the browser something it will never finish reading */
        if (!affordable.length) return null;
        const hit = affordable[0];
        const name = hit.file.name as string;
        const identifier = doc.identifier as string;
        return {
          id: `archive:${identifier}:${name}`,
          source: "archive",
          sourceLabel: SOURCE_LABELS.archive,
          kind,
          title: stripHtml(String(doc.title ?? identifier)).slice(0, 140) || identifier,
          pageUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
          src: playable(`https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURI(name).replace(/%2F/g, "/")}`),
          thumb: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
          seconds: secondsFrom(hit.file.length),
          width: Number(hit.file.width ?? 0) || 0,
          height: Number(hit.file.height ?? 0) || 0,
          license: doc.licenseurl ? `Public domain / ${String(doc.licenseurl).replace(/^https?:\/\//, "").slice(0, 60)}` : "Public domain (Internet Archive)",
          credit: Array.isArray(doc.creator) ? doc.creator.join(", ") : stripHtml(String(doc.creator ?? "Internet Archive")),
        };
      } catch {
        return null;
      }
    }),
  );
  return results.filter((clip): clip is StockClip => Boolean(clip));
}

/* -------------------------------------------------------- Wikimedia Commons */

type CommonsPage = {
  title?: string;
  videoinfo?: {
    url?: string;
    thumburl?: string;
    duration?: number;
    width?: number;
    height?: number;
    derivatives?: { src?: string; type?: string; width?: number }[];
    extmetadata?: Record<string, { value?: string }>;
  }[];
};

function commonsBest(page: CommonsPage): { src: string; wide: number } | null {
  const info = page.videoinfo?.[0];
  if (!info) return null;
  const derivatives = info.derivatives ?? [];
  const widest = (list: { src?: string; width?: number }[]) => {
    /* up to 1280 wide — a shot does not need the 4K master, and the master can
       be gigabytes that the browser would have to read before it can cut */
    const sized = list.filter((entry) => entry.src);
    const modest = sized.filter((entry) => (entry.width ?? 0) <= 1280).sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
    if (modest.length) return modest[0];
    return sized.sort((a, b) => (a.width ?? 0) - (b.width ?? 0))[0];
  };
  /* H.264 in an MP4 plays everywhere; VP9 in WebM plays in every browser and
     decodes in FFmpeg; the .mov derivatives are MPEG-4 part 2 and often do not
     play at all, so they are the last resort. */
  const mp4 = widest(derivatives.filter((entry) => /^video\/mp4/i.test(entry.type ?? "")));
  if (mp4?.src) return { src: mp4.src, wide: mp4.width ?? 0 };
  const webm = widest(derivatives.filter((entry) => /webm/i.test(entry.type ?? "")));
  if (webm?.src) return { src: webm.src, wide: webm.width ?? 0 };
  const ogg = widest(derivatives.filter((entry) => /ogg|theora/i.test(entry.type ?? "")));
  if (ogg?.src) return { src: ogg.src, wide: ogg.width ?? 0 };
  const mov = widest(derivatives.filter((entry) => /quicktime/i.test(entry.type ?? "")));
  if (mov?.src) return { src: mov.src, wide: mov.width ?? 0 };
  return info.url ? { src: info.url, wide: info.width ?? 0 } : null;
}

async function commonsQuery(search: string, kind: StockKind, limit: number): Promise<StockClip[]> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: search,
    gsrlimit: String(Math.min(30, Math.max(6, limit * 2))),
    prop: kind === "video" ? "videoinfo" : "imageinfo",
    viurlwidth: "640",
    iiprop: "url|size|extmetadata",
    viprop: "url|size|mime|extmetadata|derivatives",
  });
  const data = (await getJson(`https://commons.wikimedia.org/w/api.php?${params.toString()}`)) as {
    query?: { pages?: (CommonsPage & { imageinfo?: { url?: string; thumburl?: string; width?: number; height?: number; extmetadata?: Record<string, { value?: string }> }[] })[] };
  };
  const pages = data.query?.pages ?? [];
  const clips: StockClip[] = [];
  for (const page of pages) {
    if (kind === "video") {
      const best = commonsBest(page);
      const info = page.videoinfo?.[0];
      if (!best?.src || !info) continue;
      const meta = info.extmetadata ?? {};
      clips.push({
        id: `wikimedia:${page.title ?? best.src}`,
        source: "wikimedia",
        sourceLabel: SOURCE_LABELS.wikimedia,
        kind,
        title: stripHtml(String(page.title ?? "").replace(/^File:/, "")).slice(0, 140),
        pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(page.title ?? ""))}`,
        src: playable(best.src),
        thumb: info.thumburl ? (info.thumburl.startsWith("http://") ? `https://${info.thumburl.slice(7)}` : info.thumburl) : "",
        seconds: secondsFrom(info.duration),
        width: info.width ?? best.wide ?? 0,
        height: info.height ?? 0,
        license: stripHtml(String(meta.LicenseShortName?.value ?? "CC / public domain (see file page)")),
        credit: stripHtml(String(meta.Artist?.value ?? "Wikimedia Commons")).slice(0, 80),
      });
    } else {
      const info = page.imageinfo?.[0];
      if (!info?.url) continue;
      const meta = info.extmetadata ?? {};
      clips.push({
        id: `wikimedia:${page.title ?? info.url}`,
        source: "wikimedia",
        sourceLabel: SOURCE_LABELS.wikimedia,
        kind,
        title: stripHtml(String(page.title ?? "").replace(/^File:/, "")).slice(0, 140),
        pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(page.title ?? ""))}`,
        src: playable(info.thumburl || info.url),
        thumb: playable(info.thumburl || info.url),
        seconds: 0,
        width: info.width ?? 0,
        height: info.height ?? 0,
        license: stripHtml(String(meta.LicenseShortName?.value ?? "CC / public domain (see file page)")),
        credit: stripHtml(String(meta.Artist?.value ?? "Wikimedia Commons")).slice(0, 80),
      });
    }
  }
  return clips;
}

async function searchCommons(q: string, kind: StockKind, limit: number): Promise<StockClip[]> {
  const type = kind === "video" ? "filetype:video" : "filetype:bitmap";
  const tokens = words(q);
  /* Commons' search is an AND over the words, and its holdings are sparse, so a
     precise phrase first and the loose words after keeps both recall and sense. */
  if (tokens.length > 1) {
    const strict = await commonsQuery(`"${tokens.join(" ")}" ${type}`, kind, limit).catch(() => [] as StockClip[]);
    if (strict.length >= 3) return strict;
    const loose = await commonsQuery(`${tokens.join(" ")} ${type}`, kind, limit).catch(() => [] as StockClip[]);
    return [...strict, ...loose.filter((clip) => !strict.some((hit) => hit.id === clip.id))];
  }
  return commonsQuery(`${tokens.join(" ")} ${type}`, kind, limit);
}

/* -------------------------------------------------------------------- NASA */

type NasaItem = {
  data?: { nasa_id?: string; title?: string; description?: string; date_created?: string; center?: string }[];
  links?: { href?: string }[];
};

async function nasaMedia(nasaId: string): Promise<{ src: string; seconds: number } | null> {
  try {
    const data = (await getJson(`https://images-api.nasa.gov/asset/${encodeURIComponent(nasaId)}`, { timeout: 6000 })) as {
      collection?: { items?: { href?: string }[] };
    };
    const hrefs = (data.collection?.items ?? []).map((item) => item.href ?? "").filter(Boolean);
    const pick =
      hrefs.find((href) => /~mobile\.mp4$/i.test(href)) ??
      hrefs.find((href) => /~small\.mp4$/i.test(href)) ??
      hrefs.find((href) => /~orig\.mp4$/i.test(href)) ??
      hrefs.find((href) => /\.mp4$/i.test(href));
    return pick ? { src: playable(pick), seconds: 0 } : null;
  } catch {
    return null;
  }
}

async function searchNasa(q: string, kind: StockKind, limit: number): Promise<StockClip[]> {
  const params = new URLSearchParams({ q, media_type: kind, page_size: String(Math.min(20, Math.max(6, limit * 2))) });
  const data = (await getJson(`https://images-api.nasa.gov/search?${params.toString()}`)) as { collection?: { items?: NasaItem[] } };
  const items = (data.collection?.items ?? []).filter((item) => item.data?.[0]?.nasa_id).slice(0, Math.max(limit, 6));
  const resolved = await Promise.all<(StockClip | null)>(
    items.map(async (item): Promise<StockClip | null> => {
      const info = item.data?.[0] as { nasa_id: string; title?: string; date_created?: string; center?: string };
      const thumb = (item.links?.[0]?.href ?? "").replace(/^http:/, "https:");
      if (kind === "image") {
        return {
          id: `nasa:${info.nasa_id}`,
          source: "nasa" as const,
          sourceLabel: SOURCE_LABELS.nasa,
          kind,
          title: stripHtml(String(info.title ?? info.nasa_id)).slice(0, 140),
          pageUrl: `https://images.nasa.gov/details-${encodeURIComponent(info.nasa_id)}`,
          src: playable(thumb),
          thumb: playable(thumb),
          seconds: 0,
          width: 0,
          height: 0,
          license: "Public domain (NASA)",
          credit: stripHtml(String(info.center ?? "NASA")),
        };
      }
      const media = await nasaMedia(info.nasa_id);
      if (!media) return null;
      return {
        id: `nasa:${info.nasa_id}`,
        source: "nasa" as const,
        sourceLabel: SOURCE_LABELS.nasa,
        kind,
        title: stripHtml(String(info.title ?? info.nasa_id)).slice(0, 140),
        pageUrl: `https://images.nasa.gov/details-${encodeURIComponent(info.nasa_id)}`,
        src: media.src,
        thumb: playable(thumb),
        seconds: media.seconds,
        width: 0,
        height: 0,
        license: "Public domain (NASA)",
        credit: stripHtml(String(info.center ?? "NASA")),
      };
    }),
  );
  return resolved.filter((clip): clip is StockClip => Boolean(clip && relevance(q, clip) > 0));
}

/* ------------------------------------------------------------------ search */

/** How much of the query is actually in the title — keeps "Bab Chorfa, Fès"
    out of a search for a Casablanca market. */
function relevance(query: string, clip: StockClip): number {
  const tokens = words(query);
  if (!tokens.length) return 0.5;
  const title = clip.title.toLowerCase();
  let hits = 0;
  for (const token of tokens) {
    /* whole words only: "on" must not count because "Commission" contains it */
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "u");
    if (pattern.test(title)) hits += 1;
  }
  return hits / tokens.length;
}

function rank(query: string, list: StockClip[]): StockClip[] {
  const scored = list.map((clip) => ({ clip, score: relevance(query, clip) }));
  const onTopic = scored.filter((entry) => entry.score > 0);
  /* if the archive is only loosely on topic, keep it rather than answer nothing */
  const pool = onTopic.length >= 4 ? onTopic : scored;
  return pool
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.001) return b.score - a.score;
      const picture = (clip: StockClip) => (clip.thumb ? 2 : 0) + (clip.kind === "video" ? 1 : 0);
      if (picture(a.clip) !== picture(b.clip)) return picture(b.clip) - picture(a.clip);
      const useful = (clip: StockClip) => (clip.seconds >= 3 && clip.seconds <= 600) || clip.kind === "image" ? 1 : 0;
      if (useful(a.clip) !== useful(b.clip)) return useful(b.clip) - useful(a.clip);
      return b.clip.width * b.clip.height - a.clip.width * a.clip.height;
    })
    .map((entry) => entry.clip);
}

const CACHE = new Map<string, { at: number; value: StockResult }>();
const CACHE_MS = 5 * 60 * 1000;
const CACHE_MAX = 60;

export async function searchStock(options: {
  q: string;
  kind?: StockKind | "all";
  sources?: StockSource[];
  limit?: number;
}): Promise<StockResult> {
  const q = options.q.trim().slice(0, 160);
  const kind = options.kind ?? "video";
  const sources = (options.sources?.length ? options.sources : ALL_SOURCES).filter((source) => ALL_SOURCES.includes(source));
  const limit = Math.min(24, Math.max(1, options.limit ?? 12));
  const key = `${q.toLowerCase()}|${kind}|${sources.join(",")}|${limit}`;
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  if (!q) return { clips: [], took: 0, errors: ["no query"] };

  const started = Date.now();
  const errors: string[] = [];
  /* images live in Commons and NASA; Internet Archive is film */
  const wanted: { source: StockSource; kinds: StockKind[] }[] = sources.map((source) => ({
    source,
    kinds: source === "archive" ? ["video"] : kind === "all" ? ["video", "image"] : [kind],
  }));
  const jobs = wanted.flatMap((entry) =>
    entry.kinds.map(async (one) => {
      try {
        if (entry.source === "archive") return await searchArchive(q, one, limit);
        if (entry.source === "wikimedia") return await searchCommons(q, one, limit);
        return await searchNasa(q, one, limit);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`${SOURCE_LABELS[entry.source]}: ${message}`);
        return [] as StockClip[];
      }
    }),
  );

  const found = await Promise.all(jobs);
  const onTopic = found.map((list) => list.filter((clip) => relevance(q, clip) > 0));
  const enough = onTopic.reduce((total, list) => total + list.length, 0) >= 5;
  const lists = (enough ? onTopic : found).map((list) => rank(q, list));

  /* one archive should not bury the others: take turns, best first */
  const seen = new Set<string>();
  const clips: StockClip[] = [];
  const rounds = Math.max(...lists.map((list) => list.length), 0);
  for (let index = 0; index < rounds; index += 1) {
    for (const list of lists) {
      const clip = list[index];
      if (!clip || !clip.src) continue;
      const fingerprint = `${clip.source}:${clip.title.toLowerCase()}:${Math.round(clip.seconds)}`;
      if (seen.has(fingerprint)) continue;
      seen.add(fingerprint);
      clips.push(clip);
    }
  }

  const value: StockResult = { clips: clips.slice(0, limit + 8), took: Date.now() - started, errors };
  if (CACHE.size > CACHE_MAX) CACHE.clear();
  CACHE.set(key, { at: Date.now(), value });
  return value;
}
