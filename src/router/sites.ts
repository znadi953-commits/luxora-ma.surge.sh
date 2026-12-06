import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { get, put } from "@vercel/blob";

import { FREE_MEDIA_DIR } from "@/generation/free/pollinations";
import { blobToken } from "@/generation/free/results";
import { one, query, t } from "@/db";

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

/* ══ تتبّع المواقع المنشورة (Owner can stop one when its client doesn't pay) ══
   كل صفحة تتنشر كايبقى عندها id بوحدها. التتبع هنا كيتسجل فالداتابيز: شكون نشرها،
   البايتات، والحالة (disabled). التتبع كايتسجل فوقت النشر؛ الصفحات القديمة (قبل هاد
   التحديث) ما عندهاش صفوف — كاتبقى حية وماشي قابلة للإيقاف من هنا. */

export type PublishedSiteRow = {
  id: string;
  userId: string | null;
  email: string | null;
  name: string | null;
  title: string;
  bytes: number;
  disabled: boolean;
  createdAt: string;
};

/** Insert the publish record. Never throws: a tracking failure must not kill the publish itself. */
async function recordPublishedSite(entry: { id: string; userId: string | null; title: string; bytes: number }): Promise<void> {
  try {
    await query(
      `insert into ${t("published_sites")} (id, user_id, title, bytes) values ($1, $2, $3, $4) on conflict (id) do nothing`,
      [entry.id, entry.userId, entry.title.slice(0, 160), entry.bytes],
    );
  } catch (error) {
    console.error(`[sites] could not track published site ${entry.id}:`, error instanceof Error ? error.message : error);
  }
}

export async function listPublishedSites(): Promise<PublishedSiteRow[]> {
  const rows = await query<{
    id: string; user_id: string | null; email: string | null; name: string | null; title: string; bytes: number; disabled: boolean; created_at: string;
  }>(
    `select s.id, s.user_id, u.email, u.name, s.title, s.bytes, s.disabled, s.created_at
       from ${t("published_sites")} s
       left join ${t("users")} u on u.id = s.user_id
      order by s.created_at desc
      limit 200`,
  );
  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    email: row.email,
    name: row.name,
    title: row.title,
    bytes: Number(row.bytes) || 0,
    disabled: Boolean(row.disabled),
    createdAt: row.created_at,
  }));
}

/** True when the site is explicitly stopped. Throws on DB failure — the caller decides (/p fails open). */
export async function siteDisabled(id: string): Promise<boolean> {
  const row = await one<{ disabled: boolean }>(`select disabled from ${t("published_sites")} where id = $1`, [id]);
  return Boolean(row?.disabled);
}

/** Stop/restart a published site. False when it is not tracked (published before tracking existed). */
export async function setSiteDisabled(id: string, disabled: boolean): Promise<boolean> {
  const rows = await query<{ id: string }>(`update ${t("published_sites")} set disabled = $1 where id = $2 returning id`, [disabled, id]);
  return rows.length > 0;
}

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

/** The client-facing title of the page, for the tracker. */
function pageTitle(html: string): string {
  const match = /<title[^>]*>([^<]{0,200})<\/title>/i.exec(html);
  const title = match?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  return title || "موقع بلا عنوان";
}

export async function publishSite(html: string, opts: { userId?: string | null } = {}): Promise<string> {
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
  await recordPublishedSite({ id, userId: opts.userId ?? null, title: pageTitle(html), bytes: bytes.length });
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
