/* Site photos, adapted — the owner's rule for the builder lanes:
   « quand le client fournit des photos et dit “adapte-les au site”, ça doit être professionnel ».
   Two token types, resolved SERVER-side before the page reaches the user (and before it is
   published on /p/<id>):
   • {{GEN: detailed English prompt}} — replaced by a real image generated for the subject
     (Gemini → FLUX → keyless, same chain as generate_image), stored on the gallery store.
   • {{USER_PHOTO_1}}..{{USER_PHOTO_4}} — the client's attachments, adapted professionally:
     auto-rotated, fitted inside 2000×2000, converted to WebP q82 (metadata stripped).
   • Any `data:` URL the model pastes straight into an <img> is optimized and externalized the same way.
   • GENERIC / FAKE photo URLs the model reaches for anyway (picsum.photos, source.unsplash.com,
     statified placeholders…) are hunted down and replaced by an image generated FOR THE SUBJECT
     (from the img alt text, using the remaining GEN budget ≤4), or by an honest SVG placeholder.
   • If the client attached pictures and the final page carries NONE of them, a clean gallery block
     with the adapted pictures is injected before </body> — a client photo must never vanish.
   Anything else in the page is left untouched. Unresolvable tokens are removed, never leaked. */

import crypto from "node:crypto";

import sharp from "sharp";

import { freeDimensions, freeHdDimensions } from "@/generation/catalog/free";
import { pictureWithFallbacks } from "@/generation/free/image-chain";
import { storeFreeMedia } from "@/generation/free/results";

const GEN_RE = /{{\s*GEN:\s*([^}]{6,400})}}/gi;
const USER_RE = /{{\s*USER_PHOTO_([1-4])\s*}}/gi;
const INLINE_IMG_RE = /(<img\b[^>]*?\bsrc=")data:image\/(?:jpeg|jpg|png|webp|gif|avif);base64,[A-Za-z0-9+/=]{100,}(")/gis;
const MAX_GEN = 4;
const MAX_INLINE = 4;
const MAX_USER_IMAGES = 4;

/** Images attached by the visitor ACROSS the conversation, in order of arrival, capped. */
export function conversationImages(messages: { role?: string; images?: string[] }[]): string[] {
  return messages.filter((message) => message.role !== "system").flatMap((message) => message.images ?? []).slice(0, MAX_USER_IMAGES);
}

/* A video attached in Site mode is uploaded direct-to-Blob by the browser; the chat carries its URL
   as a line `Video URL: https://…public.blob.vercel-storage.com/…` inside the user message so the
   builder can embed it (no body-size limits on the wire). Extract them here, in order of arrival. */
export function extractVideoUrls(messages: { role?: string; content?: unknown }[]): string[] {
  const seen: string[] = [];
  for (const message of messages) {
    if (message.role !== "user") continue;
    if (typeof message.content !== "string") continue;
    for (const match of message.content.matchAll(/Video URL:\s*(https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\/[^\s>>>\]]{4,200}\.mp4)/gi)) {
      if (!seen.includes(match[1])) seen.push(match[1]);
    }
  }
  return seen.slice(0, 1);
}

const placeholder = (label: string) =>
  `data:image/svg+xml;utf8,` +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><rect width="800" height="450" fill="#1c2733"/><text x="50%" y="46%" fill="#8fa7b4" font-family="system-ui,sans-serif" font-size="26" text-anchor="middle">${label}</text><text x="50%" y="58%" fill="#ffb84d" font-family="system-ui,sans-serif" font-size="17" text-anchor="middle">image non générée — demandez-moi de la régénérer</text></svg>`,
  );

function dataUrlToBuffer(dataUrl: string): Buffer | null {
  const match = /^data:image\/[a-zA-Z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  try {
    const buffer = Buffer.from(match[1], "base64");
    return buffer.byteLength > 8 * 1024 * 1024 ? null : buffer;
  } catch {
    return null;
  }
}

/** Only URLs this site itself produced (public Vercel Blob) may be fetched server-side — no SSRF surface. */
async function fetchOwnedImage(url: string): Promise<Buffer | null> {
  if (!/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(url)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.byteLength > 8 * 1024 * 1024 ? null : buffer;
  } catch {
    return null;
  }
}

async function optimizeClientPhoto(bytes: Buffer, label: string): Promise<string> {
  const out = await sharp(bytes, { failOn: "none" })
    .rotate()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  return storeFreeMedia(`site_${crypto.randomBytes(9).toString("hex")}.webp`, out, "image/webp", label.slice(0, 160));
}

export async function resolveSitePhotos(
  html: string,
  userImages: string[],
  videoUrls: string[] = [],
): Promise<string> {
  /* 1 — generated images, adapted to the subject; 2–4 max per page */
  let genBudget = MAX_GEN;
  const genMatches = [...html.matchAll(GEN_RE)].slice(0, genBudget);
  const genPairs = await Promise.all(
    genMatches.map(async (match) => {
      const prompt = match[1].trim();
      try {
        const picture = await pictureWithFallbacks({
          prompt,
          keyless: freeDimensions("16:9"),
          hd: freeHdDimensions("16:9"),
          aspectRatio: "16:9",
        });
        const url = await storeFreeMedia(
          `site_${crypto.randomBytes(9).toString("hex")}.${picture.ext}`,
          picture.bytes,
          picture.contentType,
          prompt.slice(0, 160),
          picture.stamp ? { stamp: picture.stamp } : {},
        );
        return [match[0], url] as const;
      } catch (error) {
        console.warn("[site-photos] generation failed:", error instanceof Error ? error.message : error);
        return [match[0], placeholder(`Image : ${prompt.slice(0, 60)}`)] as const;
      }
    }),
  );
  genBudget -= genMatches.length;
  for (const [token, url] of genPairs) html = html.split(token).join(url);
  html = html.replace(GEN_RE, () => placeholder("Photo")); /* beyond the cap or unresolved */

  /* 2 — the client's own pictures, adapted (tokens) */
  const clientPhotoUrls: string[] = [];
  for (const match of [...html.matchAll(USER_RE)]) {
    const index = Number(match[1]) - 1;
    const source = userImages[index];
    const buffer =
      typeof source === "string"
        ? source.startsWith("data:")
          ? dataUrlToBuffer(source)
          : await fetchOwnedImage(source)
        : null;
    if (buffer) {
      try {
        const url = await optimizeClientPhoto(buffer, `photo du client #${index + 1}`);
        clientPhotoUrls.push(url);
        html = html.split(match[0]).join(url);
        continue;
      } catch {
        /* fall through to placeholder */
      }
    }
    html = html.split(match[0]).join(placeholder(`Votre photo ${index + 1}`));
  }

  /* 3 — the client sometimes gets impatient and the model pastes a photo straight into the
     page as a `data:` URL: externalize + optimize those too (max 4). */
  let inlineCount = 0;
  for (const match of [...html.matchAll(INLINE_IMG_RE)]) {
    if (inlineCount >= MAX_INLINE) break;
    const full = match[0];
    const prefix = match[1];
    const suffix = match[2];
    const dataUrl = full.slice(prefix.length, -suffix.length);
    const buffer = dataUrlToBuffer(dataUrl);
    if (!buffer) continue;
    try {
      const url = await optimizeClientPhoto(buffer, "photo intégrée par le modèle");
      clientPhotoUrls.push(url);
      html = html.split(full).join(`${prefix}${url}${suffix}`);
      inlineCount += 1;
    } catch {
      /* leave the inline data URL; it still renders */
    }
  }

  /* 4.5 — markdown emphasis leaking into the HTML fence (renders as raw asterisks) */
  html = html.replace(/(?<![\w*])\*\*([^*\n]{1,120})\*\*(?![\w*])/g, "<strong>$1</strong>");
  /* 4.6 — the model reached for a classic placeholder WhatsApp number (212 + mostly zeros): distrust it */
  html = html.replace(/https:\/\/wa\.me\/212[67]?0{7,10}[^"'\s)]*/g, "#order-form");
  html = html.replace(/\+212\s*[67]\s*00\s*00\s*00\s*00/g, "+212 [à confirmer]");

  /* 4.7 — the video token: the builder embeds the client's uploaded video. */
  const VIDEO_RE = /{{\s*VIDEO_([1-4])\s*}}/gi;
  if (/{{\s*VIDEO_[1-4]\s*}}/i.test(html)) {
    html = html.replace(VIDEO_RE, (_match, index: string) => {
      const url = videoUrls[Number(index) - 1];
      return url ?? "about:blank";
    });
    /* if a <video> now points nowhere, replace the whole tag with an honest placeholder */
    html = html.replace(/<video\b[^>]*\bsrc="about:blank"[^>]*>[\s\S]*?<\/video>/gi,
      '<div style="border:1px dashed #8a8a9a;border-radius:12px;padding:24px;text-align:center;color:#9e9eb3">Vidéo non disponible — rattachez-la dans le chat.</div>');
  }

  /* 5 — FAKE/GENERIC stock the model reached for anyway: replace with images generated
     for the subject (from the alt text), capped by the remaining GEN budget. */
  const SUSPECT_IMG = /<img\b[^>]*>/gis;
  const SUSPECT_HOST = /(picsum\.photos|source\.unsplash\.com|placekitten\.com|placehold\.co|dummyimage\.com|via\.placeholder\.com|loremflickr\.com|lorem-flickr\.com|random\.image|fakeimg\.pl)/i;
  for (const match of [...html.matchAll(SUSPECT_IMG)]) {
    const tag = match[0];
    if (!SUSPECT_HOST.test(tag)) continue;
    const srcAttr = /(?:src|data-src)="([^"]+)"/i.exec(tag);
    if (!srcAttr) continue;
    const oldUrl = srcAttr[1];
    const alt = (/alt="([^"]{1,140})"/i.exec(tag)?.[1] || "product photo for this business").trim();
    const sizeMatch = /(\d{3,4})\s*[/x]\s*(\d{3,4})\D*$/.exec(oldUrl) ?? /(\d{3,4})[/x](\d{3,4})\D*$/.exec(oldUrl);
    const ratio = sizeMatch ? `${sizeMatch[1]}x${sizeMatch[2]}` : "";
    const bucket = ratio
      ? Number(sizeMatch![1]) > Number(sizeMatch![2]) * 1.3
        ? "16:9"
        : Number(sizeMatch![2]) > Number(sizeMatch![1]) * 1.3
          ? "9:16"
          : "4:3"
      : "16:9";
    if (genBudget <= 0) {
      html = html.split(oldUrl).join(placeholder(alt.slice(0, 44)));
      continue;
    }
    genBudget -= 1;
    try {
      const picture = await pictureWithFallbacks({
        prompt: `${alt} — photorealistic, warm natural light, professional editorial photography for a real business website, no text, no watermark`,
        keyless: freeDimensions(bucket),
        hd: freeHdDimensions(bucket),
        aspectRatio: bucket,
      });
      const url = await storeFreeMedia(
        `site_${crypto.randomBytes(9).toString("hex")}.${picture.ext}`,
        picture.bytes,
        picture.contentType,
        alt.slice(0, 160),
        picture.stamp ? { stamp: picture.stamp } : {},
      );
      html = html.split(oldUrl).join(url);
    } catch (error) {
      console.warn("[site-photos] suspect-stock replacement failed:", error instanceof Error ? error.message : error);
      html = html.split(oldUrl).join(placeholder(alt.slice(0, 44)));
    }
  }

  /* 4 — the builder FORGOT the client's pictures (no token, no inline): adapt them anyway,
     in a clean gallery block before </body>. Only for real pages, never in plain answers. */
  if (userImages.length > 0) {
    const alreadyPresent = clientPhotoUrls.some((url) => html.includes(url));
    if (!alreadyPresent) {
      const adapted = await Promise.all(
        userImages.map(async (source, index) => {
          if (typeof source !== "string") return null;
          const buffer = source.startsWith("data:") ? dataUrlToBuffer(source) : await fetchOwnedImage(source);
          if (!buffer) return null;
          try {
            return await optimizeClientPhoto(buffer, `photo du client #${index + 1}`);
          } catch {
            return null;
          }
        }),
      );
      const figures = adapted
        .map((url, index) =>
          url
            ? `<figure style="margin:0;border-radius:14px;overflow:hidden;aspect-ratio:4/3;box-shadow:0 10px 30px rgba(0,0,0,.25)"><img src="${url}" alt="Photo fournie par le client ${index + 1}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"></figure>`
            : null,
        )
        .filter(Boolean);
      if (figures.length) {
        const gallery = `<section class="zin-photos" style="max-width:1140px;margin:0 auto;padding:48px 24px"><h2 style="margin:0 0 16px;font-size:clamp(1.4rem,3vw,2rem)">Photos</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px">${figures.join("")}</div></section>`;
        if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, `${gallery}</body>`);
        else if (/<html[\s>]/i.test(html)) html = html.replace(/<html([\s>])/i, `<html$1>${gallery}`);
        else html += `\n${gallery}`;
      }
    }
  }
  return html;
}
