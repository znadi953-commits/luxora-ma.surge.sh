import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { get, put } from "@vercel/blob";

import { FREE_MEDIA_DIR } from "@/generation/free/pollinations";
import { blobToken } from "@/generation/free/results";

/* Pages built in the chat and published with a link: stored in the Vercel Blob
   store (or .free-media/sites on a normal server) and served by /p/<id>.
   Blob itself only offers HTML as a download, hence the route.

   Served from SITES_ORIGIN — a second domain of the same deployment — so a
   published page never runs on the studio's origin: it cannot read the
   studio's storage, and it keeps its own localStorage, so its apps remember
   their data. Without SITES_ORIGIN the page is served sandboxed instead. */

const ID = /^[a-z0-9]{12}$/;
const MAX_BYTES = 2_000_000;

function useBlob(): boolean {
  return Boolean(blobToken() || process.env.BLOB_STORE_ID?.trim());
}

function blobAuth(): { token?: string } {
  const token = blobToken();
  return token ? { token } : {};
}

const localFile = (id: string) => path.join(FREE_MEDIA_DIR, "sites", `${id}.html`);

/** Origin published pages are served from, when one is configured. */
export function sitesOrigin(): string | null {
  const raw = process.env.SITES_ORIGIN?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function isSiteId(id: string): boolean {
  return ID.test(id);
}

export async function publishSite(html: string): Promise<string> {
  const bytes = Buffer.from(html, "utf8");
  if (!bytes.length) throw new Error("Nothing to publish");
  if (bytes.length > MAX_BYTES) throw new Error("This page is too big to publish (2 MB max)");
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const id = [...randomBytes(12)].map((byte) => alphabet[byte % alphabet.length]).join("");
  if (useBlob()) {
    await put(`sites/${id}.html`, bytes, {
      access: "public",
      ...blobAuth(),
      addRandomSuffix: false,
      contentType: "text/html; charset=utf-8",
      cacheControlMaxAge: 31_536_000,
    });
  } else {
    if (process.env.VERCEL) throw new Error("Connect a Vercel Blob store to the project to publish pages");
    await mkdir(path.dirname(localFile(id)), { recursive: true });
    await writeFile(localFile(id), bytes);
  }
  return id;
}

export async function readSite(id: string): Promise<string | null> {
  if (!isSiteId(id)) return null;
  if (useBlob()) {
    const result = await get(`sites/${id}.html`, { access: "public", ...blobAuth() }).catch(() => null);
    if (!result || result.statusCode !== 200) return null;
    return new Response(result.stream).text();
  }
  return readFile(localFile(id), "utf8").catch(() => null);
}

export { withStorageShim } from "./storage-shim";
