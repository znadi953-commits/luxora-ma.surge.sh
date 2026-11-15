import type { Line, ToolRun } from "./types";
import { assertPublicHost, fetchJson, fetchText, metaTag, titleOf, toUrl, toolFloor, ToolError } from "./util";

/* Media info, in the spirit of yt-dlp (Unlicense): what a link actually contains — title, author,
   duration, thumbnail, and the yt-dlp command that would fetch it on your own machine. Zin does
   not download or re-host anyone's video; it reads public metadata (oEmbed) and hands you the
   command. */

type OEmbed = {
  title?: string;
  author_name?: string;
  provider_name?: string;
  thumbnail_url?: string;
  duration?: number;
  type?: string;
  html?: string;
  description?: string;
};

function youtubeId(url: URL): string {
  if (url.hostname.includes("youtu.be")) return url.pathname.slice(1).split("/")[0];
  const v = url.searchParams.get("v");
  if (v) return v;
  const match = url.pathname.match(/\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{6,})/);
  return match ? match[1] : "";
}

function oembedUrl(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const target = encodeURIComponent(url.toString());
  if (host.endsWith("youtube.com") || host === "youtu.be") return `https://www.youtube.com/oembed?url=${target}&format=json`;
  if (host.endsWith("soundcloud.com")) return `https://soundcloud.com/oembed?format=json&url=${target}`;
  if (host.endsWith("vimeo.com")) return `https://vimeo.com/api/oembed.json?url=${target}`;
  if (host.endsWith("tiktok.com")) return `https://www.tiktok.com/oembed?url=${target}`;
  if (host.endsWith("twitter.com") || host === "x.com") return `https://publish.twitter.com/oembed?url=${target}`;
  if (host.endsWith("dailymotion.com") || host === "dai.ly") return `https://www.dailymotion.com/services/oembed?url=${target}`;
  if (host.endsWith("reddit.com") || host === "redd.it") return `https://www.reddit.com/oembed?url=${target}`;
  if (host.endsWith("flickr.com")) return `https://www.flickr.com/services/oembed/?format=json&url=${target}`;
  return null;
}

export async function runMedia(input: string): Promise<ToolRun> {
  const started = Date.now();
  let url: URL;
  try {
    url = toUrl(input);
    await assertPublicHost(url);
  } catch (error) {
    return {
      tool: "media",
      title: "Media info",
      ms: 0,
      lines: [{ k: "title", text: `media ${input}` }, { k: "err", text: error instanceof ToolError ? error.message : String(error) }],
    };
  }

  const endpoint = oembedUrl(url);
  const embed = endpoint ? await fetchJson<OEmbed>(endpoint, { timeout: 9_000 }) : null;

  /* Sites without oEmbed (or when oEmbed refuses) still publish og: tags on the page. */
  let page: { html: string } | null = null;
  if (!embed?.title) {
    page = await fetchText(url.toString(), { timeout: 10_000, maxBytes: 250_000 })
      .then((result) => ({ html: result.body }))
      .catch(() => null);
  }

  const provider = embed?.provider_name || url.hostname.replace(/^www\./, "");
  const title = embed?.title || (page ? titleOf(page.html) : "");
  if (!title && !page) {
    return {
      tool: "media",
      title: "Media info",
      ms: toolFloor(started),
      lines: [
        { k: "title", text: `media ${url.toString()}` },
        { k: "err", text: "That site did not answer, or the link is private. Try the public page link (not a share/redirect link)." },
      ],
    };
  }

  const thumb = embed?.thumbnail_url || (page ? metaTag(page.html, "og:image") || metaTag(page.html, "twitter:image") : "");
  const duration = embed?.duration;
  const description = embed?.description || (page ? metaTag(page.html, "og:description") || metaTag(page.html, "description") : "");
  const videoUrl = page ? metaTag(page.html, "og:video:url") || metaTag(page.html, "og:video") : "";
  const yt = youtubeId(url);

  const lines: Line[] = [
    { k: "title", text: `media ${url.toString()}` },
    { k: "sub", text: `${provider} · metadata only — nothing was downloaded` },
    { k: "sep" },
    { k: "kv", key: "Title", value: title || "—" },
    { k: "kv", key: "Author", value: embed?.author_name || "—" },
    { k: "kv", key: "Kind", value: embed?.type || (videoUrl ? "video" : "page") },
  ];
  if (typeof duration === "number" && duration > 0) {
    lines.push({ k: "kv", key: "Duration", value: `${Math.floor(duration / 60)}:${String(Math.round(duration % 60)).padStart(2, "0")}` });
  }
  if (description) lines.push({ k: "kv", key: "About", value: description.slice(0, 260) });
  if (thumb) {
    lines.push({ k: "image", src: thumb, alt: title || "thumbnail" });
    lines.push({ k: "link", text: "thumbnail", href: thumb });
  }
  if (videoUrl) lines.push({ k: "link", text: "direct stream", href: videoUrl });
  if (yt) {
    lines.push({ k: "sep" });
    lines.push({ k: "text", text: "YouTube" });
    lines.push({ k: "link", text: `thumbnail (max)  https://i.ytimg.com/vi/${yt}/maxresdefault.jpg`, href: `https://i.ytimg.com/vi/${yt}/maxresdefault.jpg` });
    lines.push({ k: "link", text: `watch           https://www.youtube.com/watch?v=${yt}`, href: `https://www.youtube.com/watch?v=${yt}` });
  }

  lines.push({ k: "sep" });
  lines.push({ k: "text", text: "On your own machine (yt-dlp):" });
  lines.push({ k: "ok", text: `pip install -U yt-dlp` });
  lines.push({ k: "ok", text: `yt-dlp -F "${url.toString()}"` });
  lines.push({ k: "ok", text: `yt-dlp -f "bv*+ba/b" "${url.toString()}"` });

  return { tool: "media", title: `Media info — ${provider}`, ms: toolFloor(started), lines };
}
