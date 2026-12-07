/* Site photos, adapted — the owner's rule for the builder lanes:
   « quand le client fournit des photos et dit “adapte-les au site”, ça doit être professionnel ».
   Two token types, resolved SERVER-side before the page reaches the user (and before it is
   published on /p/<id>):
   • {{GEN: detailed English prompt}} — replaced by a real image generated for the subject
     (Gemini → FLUX → keyless, same chain as generate_image), stored on the gallery store.
   • {{USER_PHOTO_1}}..{{USER_PHOTO_4}} — the client's attachments, adapted professionally:
     auto-rotated, fitted inside 2000×2000, converted to WebP q82 (metadata stripped).
   Anything else in the page is left untouched. Unresolvable tokens are removed, never leaked. */

import crypto from "node:crypto";

import sharp from "sharp";

import { freeDimensions, freeHdDimensions } from "@/generation/catalog/free";
import { pictureWithFallbacks } from "@/generation/free/image-chain";
import { storeFreeMedia } from "@/generation/free/results";

const GEN_RE = /{{\s*GEN:\s*([^}]{6,400})}}/gi;
const USER_RE = /{{\s*USER_PHOTO_([1-4])\s*}}/gi;
const MAX_GEN = 4;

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
): Promise<string> {
  /* 1 — generated images, adapted to the subject; 2–4 max per page */
  const genMatches = [...html.matchAll(GEN_RE)].slice(0, MAX_GEN);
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
  for (const [token, url] of genPairs) html = html.split(token).join(url);
  html = html.replace(GEN_RE, () => placeholder("Photo")); /* beyond the cap or unresolved */

  /* 2 — the client's own pictures, adapted */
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
        html = html.split(match[0]).join(await optimizeClientPhoto(buffer, `photo du client #${index + 1}`));
        continue;
      } catch {
        /* fall through to placeholder */
      }
    }
    html = html.split(match[0]).join(placeholder(`Votre photo ${index + 1}`));
  }
  return html;
}
