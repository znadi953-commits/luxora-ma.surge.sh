import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { put } from "@vercel/blob";

import { currentDeviceId, kindOfContentType, recordAsset } from "@/gallery";

import type { GenerationStatus } from "../platform";
import { makeFaststart } from "./faststart";
import { describeFacts, mediaFacts, type MediaFacts } from "./verify";
import { FREE_MEDIA_DIR } from "./pollinations";

/* Results of free runs that finish inside the request (serverless hosts such
   as Vercel, and the HD image model everywhere). Nothing is kept in memory:
   the finished media goes to Vercel Blob when a store is connected (or to
   this server's disk otherwise), and the request id itself carries the
   result, so any instance can answer the status poll. Server-only module. */

const OK_PREFIX = "free_ok_";
const ERR_PREFIX = "free_err_";

export type FreeKind = "image" | "video";

/** Long-lived servers queue free runs; serverless hosts run them in the request. */
export function runFreeInRequest(): boolean {
  return process.env.FREE_SYNC === "1" || Boolean(process.env.VERCEL);
}

export function blobToken(): string {
  return (
    process.env.OPEN_HIGGSFIELD_READ_WRITE_TOKEN?.trim() || process.env.BLOB_READ_WRITE_TOKEN?.trim() || ""
  );
}

export type StoreOptions = {
  /** the source stamps its logo on the picture: recorded on the file, never guessed from pixels */
  stamp?: string;
};

/** Stores finished media and returns the URL the gallery will keep. `title` is what the library
    shows instead of the file name: the prompt for a picture, the first words for a voice-over. */
export async function storeFreeMedia(
  name: string,
  bytes: Buffer,
  contentType: string,
  title?: string,
  options: StoreOptions = {},
): Promise<string> {
  /* A file is not a promise. Before anything is stored or shown, the container is read the way a
     player reads it (src/generation/free/verify.ts), and the one cheap fix is fixed: every free
     video model writes its index last, which is how a clip could arrive "made" and still show a
     black rectangle on a phone. Moving the index to the front costs no re-encode and changes no
     pixel — audit_t93 compares decoded frames before and after. */
  let body = bytes;
  let facts: MediaFacts = mediaFacts(bytes);
  if (facts.kind === "video" && !facts.faststart) {
    const fixed = makeFaststart(bytes);
    if (fixed.changed) {
      body = fixed.bytes;
      facts = mediaFacts(body);
      console.info("[free] index moved to the front", { name, moved: fixed.moved, dropped: fixed.dropped });
    }
  }
  if (options.stamp) facts = { ...facts, stamp: options.stamp };
  /* a file with nothing playable in it is an error, not a result: better a sentence than a black box */
  if (facts.problems.length) {
    throw new Error(`the free model returned something that will not play (${facts.problems.join("; ")})`);
  }

  /* the file goes under the device that asked for it: a blob path is the only place where a
     finished file can say whose it is, and the library needs that to stay honest on a site with
     more than one account */
  const deviceId = await currentDeviceId();
  const url = await storeFreeMediaBytes(name, body, contentType, deviceId);
  /* one index entry per finished file, so the library can list it later */
  await recordAsset({
    deviceId,
    kind: kindOfContentType(contentType, name),
    title: (title ?? "").trim().slice(0, 160) || name.replace(/^free_/, "").replace(/\.[a-z0-9]+$/i, ""),
    /* what the file really is, in the same words the gallery shows: size, length, frames, whether
       it starts instantly, and whether the source stamped it */
    meta: { bytes: body.byteLength, contentType, facts, describe: describeFacts(facts), faststart: facts.faststart ?? null },
  });
  return url;
}

async function storeFreeMediaBytes(name: string, bytes: Buffer, contentType: string, deviceId?: string | null): Promise<string> {
  const token = blobToken();
  /* A store connected to a Vercel project gives either a read-write token or
     (newer connections) BLOB_STORE_ID + the function's OIDC token, which the
     SDK picks up by itself when no token is passed. */
  if (token || process.env.BLOB_STORE_ID?.trim()) {
    const blob = await put(`free/${deviceId ? `${deviceId}/` : ""}${name}`, bytes, {
      access: "public",
      ...(token ? { token } : {}),
      contentType,
      addRandomSuffix: false,
      cacheControlMaxAge: 60 * 60 * 24 * 365,
    });
    return blob.url;
  }
  if (process.env.VERCEL) {
    throw new Error("no storage for free results — connect a Vercel Blob store to the project");
  }
  await mkdir(FREE_MEDIA_DIR, { recursive: true });
  await writeFile(path.join(FREE_MEDIA_DIR, name), bytes);
  return `/api/free-media/${name}`;
}

export function isFreeResultId(requestId: string): boolean {
  return requestId.startsWith(OK_PREFIX) || requestId.startsWith(ERR_PREFIX);
}

export function freeResultId(kind: FreeKind, url: string): string {
  return `${OK_PREFIX}${kind === "video" ? "v" : "i"}_${Buffer.from(url, "utf8").toString("base64url")}`;
}

export function isFreeErrorId(requestId: string): boolean {
  return requestId.startsWith(ERR_PREFIX);
}

export function freeErrorId(message: string): string {
  return `${ERR_PREFIX}${Buffer.from(message.slice(0, 300), "utf8").toString("base64url")}`;
}

export function freeResultStatus(requestId: string): GenerationStatus {
  if (requestId.startsWith(ERR_PREFIX)) {
    return { status: "failed", requestId, error: decode(requestId.slice(ERR_PREFIX.length)) || "free run failed" };
  }
  const body = requestId.slice(OK_PREFIX.length);
  const url = decode(body.slice(2));
  if (!url || !isSafeUrl(url)) return { status: "failed", requestId, error: "unknown free result" };
  return body.startsWith("v_")
    ? { status: "completed", requestId, video: { url } }
    : { status: "completed", requestId, images: [{ url }] };
}

function decode(value: string): string {
  try {
    return Buffer.from(value, "base64url").toString("utf8");
  } catch {
    return "";
  }
}

/* The id comes back from the browser: only hand out our own media URLs. */
function isSafeUrl(url: string): boolean {
  if (/^\/api\/free-media\/[A-Za-z0-9_.-]+$/.test(url)) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}
