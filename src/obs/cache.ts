/* A response cache, and the numbers to judge it by.
 *
 * From the AWS generative-AI reference architecture: between the API and the conversation history sits
 * a **cache service**, and the reason it is in the diagram is money. The same question — «شحال
 * كاين فكازا من مطعم», a page read twice in one afternoon — does not need a second network call, a
 * second model call or a second charge.
 *
 * Here it caches the *read-only* tools only: a web search, a page read, a free API answer. Never a
 * tool that writes (a site, a saved tool, a record), never one whose answer depends on the person.
 * A tool opts in by declaring `ttl` seconds, so the decision sits next to the tool that has it.
 *
 * Honest limits, printed on /obs rather than hidden:
 *   the store is in-process, so on a serverless platform a cold instance starts empty. It pays on a
 *   warm instance (a person asking three questions in a row, a dev server) and it is free to keep.
 *   It is not a distributed cache, and this file does not pretend to be one.
 */

import { createHash } from "node:crypto";

type Entry = {
  value: string;
  /** ms since the epoch */
  expires: number;
  hits: number;
  tool: string;
};

const MAX_ENTRIES = 400;
const store = new Map<string, Entry>();

/* counters survive as long as the process does — the same lifetime as the cache itself, which is the
   only honest thing to compare against */
const stats = { hits: 0, misses: 0, sets: 0, evictions: 0, savedMs: 0 };

export type CacheKey = { tool: string; args: Record<string, unknown> };

/* Canonical JSON: keys sorted at every level, arrays kept in order. `JSON.stringify(args, list)` was
   the obvious one-liner and it is wrong twice — the replacer filters out every nested key it does not
   name, and the output keeps the object's own insertion order, so {a,b} and {b,a} hashed differently
   and a nested argument could vanish from the key. Two calls that differ only in the order a model
   wrote its JSON must land on the same entry. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(object[key])}`)
    .join(",")}}`;
}

function keyOf({ tool, args }: CacheKey): string {
  return createHash("sha1").update(`${tool}\u0000${canonical(args)}`).digest("hex");
}

export function cacheGet(input: CacheKey): string | null {
  const key = keyOf(input);
  const entry = store.get(key);
  if (!entry) {
    stats.misses += 1;
    return null;
  }
  if (entry.expires < Date.now()) {
    store.delete(key);
    stats.misses += 1;
    return null;
  }
  entry.hits += 1;
  stats.hits += 1;
  return entry.value;
}

export function cacheSet(input: CacheKey, value: string, ttlSeconds: number): void {
  if (!value || ttlSeconds <= 0) return;
  if (store.size >= MAX_ENTRIES) {
    /* the oldest expiry goes first: a cache that grows without a bound is a memory leak with a nicer
       name */
    let oldestKey = "";
    let oldest = Number.POSITIVE_INFINITY;
    for (const [key, entry] of store) {
      if (entry.expires < oldest) {
        oldest = entry.expires;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      store.delete(oldestKey);
      stats.evictions += 1;
    }
  }
  store.set(keyOf(input), { value, expires: Date.now() + ttlSeconds * 1000, hits: 0, tool: input.tool });
  stats.sets += 1;
}

/** What the cache did, for the /obs panel. */
export function cacheStats(): { entries: number; hits: number; misses: number; sets: number; evictions: number; hitRate: number } {
  const looked = stats.hits + stats.misses;
  return {
    entries: store.size,
    hits: stats.hits,
    misses: stats.misses,
    sets: stats.sets,
    evictions: stats.evictions,
    hitRate: looked ? Math.round((stats.hits / looked) * 100) : 0,
  };
}

/** Tests and the audit use this; nothing in the app does. */
export function cacheReset(): void {
  store.clear();
  stats.hits = 0;
  stats.misses = 0;
  stats.sets = 0;
  stats.evictions = 0;
  stats.savedMs = 0;
}

/** How long a result is worth keeping, by tool. Zero (absent) means "never cache". */
export const CACHE_TTL: Record<string, number> = {
  web_search: 60 * 30,
  read_url: 60 * 60,
  api_call: 60 * 10,
  find_businesses: 60 * 60 * 6,
  business_contacts: 60 * 60 * 6,
  brain_search: 0,
};
