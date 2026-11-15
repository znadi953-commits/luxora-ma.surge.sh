/* YouTube, in the agent.

   The client the user pasted is a thin wrapper over TranscriptAPI.com's v2 endpoints. Two things had
   to be true before it could live inside Zin: it must not break when no key is configured (this
   site runs on free tools — a tool that answers "no API key" five times is not a tool), and the
   parts that can be read without anyone's key must actually be read.

   So the module has two layers:

   - **Keyless, always on.** oEmbed gives the real title, channel, channel URL and thumbnail of any
     video from its URL or ID; returnyoutubedislike (a public, keyless service) adds views, likes and
     dislikes; a channel handle resolves to its page title. Nothing here needs an account.
   - **Provider, when a key exists.** With TRANSCRIPT_API_KEY (free 100 credits, no card) every
     endpoint of that client is reachable: transcript in text or timed cues, rich metadata, search
     with filters, channel info / latest / videos / search / playlists / posts / sections, and
     playlist contents.

   YouTube itself blocked the anonymous routes for captions and search on 2026-10-25 from a
   datacenter IP (checked: `api/timedtext` answers 200 with 0 bytes, the innertube player answers
   UNPLAYABLE, the piped/invidious mirrors answer 401/403/502, tactiq answers 401). That is why the
   transcript path is provider-only and says so instead of pretending. */

import { getIntegrationKey } from "@/db/settings";

const BASE = "https://transcriptapi.com/api/v2/youtube";
const UA = "Mozilla/5.0 (compatible; ZinAgent/1.0; +https://luxora-studio-blush.vercel.app)";

export type VideoInfo = {
  id: string;
  url: string;
  title: string;
  author: string;
  authorUrl: string;
  thumbnail: string;
  embed: string;
  views: number | null;
  likes: number | null;
  dislikes: number | null;
  rating: number | null;
  source: string;
};

/** Any YouTube URL, short link, embed or bare id → the 11-character id. */
export function videoId(input: string): string | null {
  const raw = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const patterns = [
    /(?:youtube\.com|youtube-nocookie\.com)\/(?:watch|embed|shorts|live|v)\/(?:[^?]*[?&]v=)?([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /[?&]v=([A-Za-z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const hit = pattern.exec(raw);
    if (hit) return hit[1];
  }
  return null;
}

export function playlistId(input: string): string | null {
  const raw = input.trim();
  const hit = /[?&]list=([A-Za-z0-9_-]{10,})/.exec(raw);
  if (hit) return hit[1];
  return /^(?:PL|UU|LL|FL|OL|RD)[A-Za-z0-9_-]{10,}$/.test(raw) ? raw : null;
}

async function fetchText(url: string, init: RequestInit = {}, ms = 15_000): Promise<{ status: number; text: string }> {
  const response = await fetch(url, {
    ...init,
    headers: { "User-Agent": UA, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(ms),
    cache: "no-store",
  }).catch(() => null);
  if (!response) return { status: 0, text: "" };
  return { status: response.status, text: await response.text().catch(() => "") };
}

async function fetchJson<T>(url: string, init: RequestInit = {}, ms = 15_000): Promise<{ status: number; data: T | null }> {
  const { status, text } = await fetchText(url, init, ms);
  if (!text.trim()) return { status, data: null };
  try {
    return { status, data: JSON.parse(text) as T };
  } catch {
    return { status, data: null };
  }
}

type OEmbed = { title?: string; author_name?: string; author_url?: string; thumbnail_url?: string; type?: string };
type Votes = { viewCount?: number; likes?: number; dislikes?: number; rating?: number };

/** Title, channel, thumbnail and public counters — no key, no account. */
export async function info(input: string): Promise<VideoInfo | { error: string }> {
  const id = videoId(input);
  if (!id) return { error: "That is not a YouTube video link or id." };
  const url = `https://www.youtube.com/watch?v=${id}`;
  const [embed, votes] = await Promise.all([
    fetchJson<OEmbed>(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`),
    fetchJson<Votes>(`https://returnyoutubedislikeapi.com/votes?videoId=${id}`),
  ]);
  if (!embed.data?.title) {
    return { error: "YouTube did not answer for that id (deleted, private, or region-blocked)." };
  }
  return {
    id,
    url,
    title: embed.data.title,
    author: embed.data.author_name ?? "",
    authorUrl: embed.data.author_url ?? "",
    thumbnail: embed.data.thumbnail_url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    embed: `https://www.youtube.com/embed/${id}`,
    views: typeof votes.data?.viewCount === "number" ? votes.data.viewCount : null,
    likes: typeof votes.data?.likes === "number" ? votes.data.likes : null,
    dislikes: typeof votes.data?.dislikes === "number" ? votes.data.dislikes : null,
    rating: typeof votes.data?.rating === "number" ? Math.round(votes.data.rating * 100) / 100 : null,
    source: "oEmbed + returnyoutubedislike (keyless)",
  };
}

export type ChannelInfo = { handle: string; title: string; url: string; description: string; channelId: string };

/** The channel behind a handle or URL: its title and id, read from the public page. */
export async function channelInfo(input: string): Promise<ChannelInfo | { error: string }> {
  const raw = input.trim();
  const handleMatch = /@([A-Za-z0-9_.-]{2,40})/.exec(raw);
  const handle = handleMatch ? handleMatch[1] : raw.replace(/^.*youtube\.com\//, "").replace(/[/?].*$/, "");
  if (!handle) return { error: "Give a channel handle (@name) or a channel URL." };
  const url = `https://www.youtube.com/@${handle.replace(/^@/, "")}`;
  const page = await fetchText(url, { headers: { "Accept-Language": "en" } }, 18_000);
  if (page.status !== 200) return { error: `YouTube answered ${page.status} for that channel.` };
  const title = /<meta property="og:title" content="([^"]*)"/.exec(page.text)?.[1] ?? handle;
  const description = (/<meta property="og:description" content="([^"]*)"/.exec(page.text)?.[1] ?? "").slice(0, 400);
  const channelId = /"channelId":"(UC[A-Za-z0-9_-]{20,})"/.exec(page.text)?.[1] ?? "";
  return { handle, title: decodeHtml(title), url, description: decodeHtml(description), channelId };
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}


export type VideoHit = { id: string; title: string; channel: string; views: string; url: string };

/** Keyless search: YouTube's own results page, read the way a browser reads it. */
export async function searchVideos(query: string, limit = 6): Promise<VideoHit[]> {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%253D%253D`;
  const page = await fetchText(
    url,
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
        /* without the consent cookie YouTube answers a wall instead of results */
        Cookie: "CONSENT=YES+1",
      },
    },
    18_000,
  );
  if (page.status !== 200) return [];

  const blocks = page.text.split('"videoRenderer":{').slice(1);
  const hits: VideoHit[] = [];
  const seen = new Set<string>();
  for (const block of blocks) {
    const id = /"videoId":"([A-Za-z0-9_-]{11})"/.exec(block)?.[1];
    if (!id || seen.has(id)) continue;
    const title =
      /"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/.exec(block)?.[1] ??
      /"title":\{"simpleText":"((?:[^"\\]|\\.)*)"/.exec(block)?.[1] ??
      "";
    if (!title) continue;
    seen.add(id);
    hits.push({
      id,
      title: unescapeJson(title).slice(0, 140),
      channel: unescapeJson(/"(?:ownerText|longBylineText)":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/.exec(block)?.[1] ?? "").slice(0, 60),
      views: /"viewCountText":\{"simpleText":"([^"]*)"/.exec(block)?.[1] ?? "",
      url: `https://www.youtube.com/watch?v=${id}`,
    });
    if (hits.length >= limit) break;
  }
  return hits;
}

function unescapeJson(value: string): string {
  try {
    return JSON.parse(`"${value.replace(/"/g, '\\"')}"`) as string;
  } catch {
    return value.replace(/\\(.)/g, "$1");
  }
}

/* ------------------------------ the provider ------------------------------ */

export async function transcriptKey(): Promise<string> {
  const env = process.env.TRANSCRIPT_API_KEY?.trim();
  if (env) return env;
  return (await getIntegrationKey("transcriptapi").catch(() => "")) || "";
}

export function providerReady(key: string): boolean {
  return key.length > 8;
}

type ApiResult = { status: number; data: unknown; error?: string };

async function api(path: string, params: Record<string, string | number | boolean | undefined> = {}): Promise<ApiResult> {
  const key = await transcriptKey();
  if (!providerReady(key)) return { status: 0, data: null, error: "no-key" };
  const query = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`)
    .join("&");
  const response = await fetchJson<Record<string, unknown>>(`${BASE}${path}${query ? `?${query}` : ""}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
  });
  if (response.status === 200 && response.data) return { status: 200, data: response.data };
  return { status: response.status, data: response.data, error: describeStatus(response.status) };
}

function describeStatus(status: number): string {
  if (status === 401 || status === 403) return "the TranscriptAPI key was refused (wrong or revoked)";
  if (status === 402) return "the TranscriptAPI credits are finished (100 free, then a paid plan)";
  if (status === 404) return "that video has no transcript in that language";
  if (status === 429) return "TranscriptAPI is rate-limiting this key — wait a minute";
  if (status === 0) return "TranscriptAPI did not answer";
  return `TranscriptAPI answered ${status}`;
}

export type Transcript = {
  ok: true;
  id: string;
  title: string;
  language: string;
  text: string;
  words: number;
  cues: { start: number; text: string }[];
  provider: string;
};

/** The transcript itself: provider-only, because every anonymous route is closed (see the top). */
export async function transcript(input: string, language?: string): Promise<Transcript | { error: string; needsKey?: boolean }> {
  const id = videoId(input);
  if (!id) return { error: "That is not a YouTube video link or id." };
  const key = await transcriptKey();
  if (!providerReady(key)) {
    return {
      error:
        "The transcript needs a TranscriptAPI key: the free tier is 100 credits with no card (transcriptapi.com). YouTube's own caption and search routes refuse anonymous datacenter requests — checked — so there is no keyless path. Everything else about the video (title, channel, views, likes, rating) works without it.",
      needsKey: true,
    };
  }
  const link = `https://www.youtube.com/watch?v=${id}`;
  const result = await api("/transcript", { video_url: link, format: "json", include_timestamp: true, send_metadata: true, language });
  if (result.status !== 200 || !result.data) return { error: result.error ?? "no transcript" };
  const payload = result.data as {
    transcript?: { text?: string; start?: number; duration?: number }[] | string;
    text?: string;
    metadata?: { title?: string };
    language?: string;
  };
  const cues = Array.isArray(payload.transcript)
    ? payload.transcript.map((cue) => ({ start: Number(cue.start ?? 0), text: String(cue.text ?? "").trim() })).filter((cue) => cue.text)
    : [];
  const text = (typeof payload.transcript === "string" ? payload.transcript : cues.map((cue) => cue.text).join(" ")) || String(payload.text ?? "");
  if (!text.trim()) return { error: "TranscriptAPI returned an empty transcript for that video." };
  return {
    ok: true,
    id,
    title: payload.metadata?.title ?? id,
    language: payload.language ?? language ?? "auto",
    text: text.replace(/\s+/g, " ").trim(),
    words: text.split(/\s+/).filter(Boolean).length,
    cues: cues.slice(0, 400),
    provider: "TranscriptAPI.com",
  };
}

/** Every other endpoint of the client, kept in one place so the tool stays thin. */
export async function providerCall(
  action: "metadata" | "search" | "channel-info" | "channel-latest" | "channel-videos" | "channel-playlists" | "channel-posts" | "playlist-videos",
  args: Record<string, string | number | boolean | undefined>,
): Promise<ApiResult> {
  switch (action) {
    case "metadata":
      return api("/video/metadata", { video_url: args.video_url, include: args.include });
    case "search":
      return api("/search", { q: args.q, type: args.type ?? "video", limit: args.limit ?? 10, sort: args.sort, upload_date: args.upload_date, duration: args.duration, features: args.features });
    case "channel-info":
      return api("/channel/info", { channel: args.channel });
    case "channel-latest":
      return api("/channel/latest", { channel: args.channel });
    case "channel-videos":
      return api("/channel/videos", { channel: args.channel, tab: args.tab ?? "videos", sort: args.sort });
    case "channel-playlists":
      return api("/channel/playlists", { channel: args.channel });
    case "channel-posts":
      return api("/channel/posts", { channel: args.channel });
    case "playlist-videos":
      return api("/playlist/videos", { playlist: args.playlist });
  }
}
