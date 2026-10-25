/* Everything the user made, in one list.

   9Drive's idea, without 9Drive: one dashboard over many places where files actually live. Zin's
   files are already scattered by nature — an image in Vercel Blob (or on disk in development), a
   video next to it, a deck that only exists as HTML inside a chat, a vault that only exists as
   Markdown. Each of those paths knew its own URL and nothing knew them all, so "where is the film I
   made last week?" had no answer.

   This is that answer: a small index table the writers write to, keyed by the same device id the
   free media already uses. It holds a pointer, never a copy — the bytes stay where they were made.
   No Google Drive, no S3, no OAuth: the gateway pattern here is the index, not the storage. */

import { cookies } from "next/headers";

import { one, query, t } from "@/db";
import { DEVICE_COOKIE, parseDeviceId } from "@/generation/device";

export type AssetKind = "image" | "video" | "audio" | "deck" | "film" | "site" | "vault" | "draft";

export type Asset = {
  id: string;
  kind: AssetKind;
  title: string;
  url: string;
  meta: Record<string, unknown>;
  createdAt: string;
};

type Row = { id: string; kind: string; title: string; url: string; meta: Record<string, unknown> | string; created_at: string };

const KINDS: AssetKind[] = ["image", "video", "audio", "deck", "film", "site", "vault", "draft"];

function shape(row: Row): Asset {
  let meta: Record<string, unknown> = {};
  if (row.meta && typeof row.meta === "object") meta = row.meta as Record<string, unknown>;
  else if (typeof row.meta === "string") {
    try {
      meta = JSON.parse(row.meta) as Record<string, unknown>;
    } catch {
      meta = {};
    }
  }
  return {
    id: row.id,
    kind: (KINDS.includes(row.kind as AssetKind) ? row.kind : "draft") as AssetKind,
    title: row.title,
    url: row.url,
    meta,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/** The device behind the current request, when there is one. Background work has no cookie jar. */
export async function currentDeviceId(): Promise<string | null> {
  try {
    const jar = await cookies();
    return parseDeviceId(jar.get(DEVICE_COOKIE)?.value);
  } catch {
    return null;
  }
}

export function kindOfContentType(contentType: string, name = ""): AssetKind {
  const type = contentType.toLowerCase();
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  if (type.includes("pdf")) return "draft";
  if (/deck|class/i.test(name)) return "deck";
  return "draft";
}


/* A row must stay small — but trimming the *serialised* JSON cuts a string in half and the parse
   that used to follow threw "Unterminated string in JSON at position 12000", which then failed the
   tool whose result had just been saved (the agent reported it as a failed transcript). Trimming
   the values instead keeps the object valid by construction. */
const META_LIMIT = 12_000;

function shrink(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let budget = META_LIMIT;
  for (const [key, value] of Object.entries(meta)) {
    if (budget <= 0) break;
    let next: unknown = value;
    if (typeof value === "string") next = value.length > budget ? value.slice(0, Math.max(0, budget)) : value;
    else if (Array.isArray(value)) next = value.slice(0, 30).map((item) => (typeof item === "string" ? item.slice(0, 500) : item));
    out[key] = next;
    budget -= JSON.stringify(next).length;
  }
  /* belt and braces: if a nested object was huge, drop the heaviest key until it fits */
  while (JSON.stringify(out).length > META_LIMIT) {
    const keys = Object.keys(out);
    if (!keys.length) break;
    const heaviest = keys.reduce((worst, key) => (JSON.stringify(out[key]).length > JSON.stringify(out[worst]).length ? key : worst), keys[0]);
    if (typeof out[heaviest] === "string") out[heaviest] = (out[heaviest] as string).slice(0, Math.max(0, META_LIMIT / 4));
    else delete out[heaviest];
  }
  return out;
}

/** Adds one row to the library. Never throws: a lost index entry must not break a finished render. */
export async function recordAsset(input: {
  deviceId?: string | null;
  kind: AssetKind;
  title?: string;
  url?: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  await saveAsset(input).catch(() => undefined);
}

async function saveAsset(input: {
  deviceId?: string | null;
  kind: AssetKind;
  title?: string;
  url?: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  const deviceId = (input.deviceId ?? "").trim();
  if (!deviceId || deviceId.length > 80) return;
  const meta = shrink(input.meta ?? {});
  const title = (input.title ?? "").slice(0, 200);
  /* the same deliverable re-sent a moment later is not a second file */
  const twin = await one<{ n: number }>(
    `select count(*)::int as n from ${t("assets")} where device_id = $1 and kind = $2 and title = $3 and created_at > now() - interval '90 seconds'`,
    [deviceId, input.kind, title],
  ).catch(() => null);
  if ((twin?.n ?? 0) > 0) return;
  await query(
    `insert into ${t("assets")} (id, device_id, kind, title, url, meta) values ($1, $2, $3, $4, $5, $6::jsonb)`,
    [`as_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, deviceId, input.kind, title, (input.url ?? "").slice(0, 600), JSON.stringify(meta)],
  ).catch(() => undefined);
}

export async function listAssets(
  deviceId: string,
  options: { kind?: AssetKind | "all"; limit?: number; before?: string } = {},
): Promise<Asset[]> {
  const limit = Math.min(120, Math.max(1, Number(options.limit) || 60));
  const kind = options.kind && options.kind !== "all" && KINDS.includes(options.kind) ? options.kind : null;
  const before = options.before ? new Date(options.before) : null;
  const where = ["device_id = $1"];
  const params: unknown[] = [deviceId];
  if (kind) {
    params.push(kind);
    where.push(`kind = $${params.length}`);
  }
  if (before && !Number.isNaN(before.getTime())) {
    params.push(before.toISOString());
    where.push(`created_at < $${params.length}`);
  }
  params.push(limit);
  const rows = await query<Row>(
    `select id, kind, title, url, meta, created_at from ${t("assets")}
     where ${where.join(" and ")}
     order by created_at desc limit $${params.length}`,
    params,
  ).catch(() => [] as Row[]);
  return rows.map(shape);
}

export type LibraryStats = {
  total: number;
  bytes: number;
  byKind: { kind: AssetKind; n: number }[];
  first: string | null;
  last: string | null;
};

export async function libraryStats(deviceId: string): Promise<LibraryStats> {
  const rows = await query<{ kind: string; n: number; bytes: number | null; first: string | null; last: string | null }>(
    `select kind, count(*)::int as n, coalesce(sum((meta->>'bytes')::bigint), 0)::bigint as bytes,
            min(created_at) as first, max(created_at) as last
     from ${t("assets")} where device_id = $1 group by kind order by n desc`,
    [deviceId],
  ).catch(() => []);
  const total = rows.reduce((sum, row) => sum + Number(row.n ?? 0), 0);
  const bytes = rows.reduce((sum, row) => sum + Number(row.bytes ?? 0), 0);
  const firsts = rows.map((row) => row.first).filter(Boolean) as string[];
  const lasts = rows.map((row) => row.last).filter(Boolean) as string[];
  return {
    total,
    bytes,
    byKind: rows.map((row) => ({ kind: row.kind as AssetKind, n: Number(row.n) })),
    first: firsts.length ? new Date(firsts.sort()[0]).toISOString() : null,
    last: lasts.length ? new Date(lasts.sort().reverse()[0]).toISOString() : null,
  };
}

/** The agent's own brief: what is in the library, as text it can read out or filter. */
export async function libraryText(deviceId: string, kind?: AssetKind | "all", limit = 25): Promise<string> {
  const [assets, stats] = await Promise.all([listAssets(deviceId, { kind, limit }), libraryStats(deviceId)]);
  if (!stats.total) return "The library is empty: nothing has been made on this device yet.";
  const head = `Library: ${stats.total} items (${stats.byKind.map((entry) => `${entry.n} ${entry.kind}`).join(", ")}).`;
  if (!assets.length) return `${head}\nNothing of that kind yet.`;
  return [
    head,
    ...assets.map((asset, index) => {
      const when = asset.createdAt.slice(0, 10);
      return `${index + 1}. [${asset.kind}] ${asset.title || "(untitled)"} · ${when}${asset.url ? ` · ${asset.url}` : ""}`;
    }),
  ].join("\n");
}

export async function countAssets(deviceId: string): Promise<number> {
  const row = await one<{ n: number }>(`select count(*)::int as n from ${t("assets")} where device_id = $1`, [deviceId]).catch(() => null);
  return row?.n ?? 0;
}
