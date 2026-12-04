import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import { BlobError, BlobNotFoundError, BlobPreconditionFailedError, del, head, put } from "@vercel/blob";

import { blobToken } from "@/generation/free/results";

import { getProvider, keyProblem, OWN_KEY_PREFIX, PROVIDERS, type ProviderId } from "./providers";

/* Router settings saved from the dashboard: provider keys, chosen models, the
   Auto chain and the API keys of the public endpoint. Stored AES-256-GCM
   encrypted — in the connected Vercel Blob store on Vercel (serverless
   functions keep no disk), or in .router/ on a normal server. */

export interface ProviderSettings {
  key?: string;
  model?: string;
  disabled?: boolean;
  /** Custom endpoint only. */
  baseUrl?: string;
}

export interface AutoEntry {
  provider: ProviderId;
  model: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  hash: string;
  createdAt: number;
}

export interface RouterConfig {
  version: 1;
  providers: Partial<Record<ProviderId, ProviderSettings>>;
  /** null = the default chain built from every connected provider. */
  auto: AutoEntry[] | null;
  apiKeys: ApiKeyRecord[];
  updatedAt: number;
}

const EMPTY: RouterConfig = { version: 1, providers: {}, auto: null, apiKeys: [], updatedAt: 0 };
// short, so a key saved on one serverless instance reaches the others quickly
const CACHE_MS = 60_000;
const LOCAL_FILE = path.join(process.cwd(), ".router", "config.bin");

type Stored = { config: RouterConfig; etag?: string; version?: string; prev?: string };
type Cache = Stored & { loadedAt: number };
const globalState = globalThis as typeof globalThis & { __ohfRouterConfig?: Cache };

function secret(): string {
  return (
    process.env.ROUTER_SECRET?.trim() ||
    process.env.APP_PASSWORD?.trim() ||
    blobToken() ||
    "openhiggsfield-router-dev-secret"
  );
}

function cipherKey(): Buffer {
  return createHash("sha256").update(`openhiggsfield-router:${secret()}`).digest();
}

/** Stable, unguessable Blob folder derived from the secret (no listing needed). */
function blobFolder(): string {
  return `router/${createHash("sha256").update(`router-path:${secret()}`).digest("hex").slice(0, 32)}`;
}

function encrypt(config: RouterConfig): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(config), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

function decrypt(data: Buffer): RouterConfig {
  const iv = data.subarray(0, 12);
  const tag = data.subarray(12, 28);
  const decipher = createDecipheriv("aes-256-gcm", cipherKey(), iv);
  decipher.setAuthTag(tag);
  const text = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
  return normalize(JSON.parse(text));
}

function normalize(value: unknown): RouterConfig {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<RouterConfig>;
  return {
    version: 1,
    // providers that were removed (GitHub Models, retired in July 2026) are dropped
    providers:
      raw.providers && typeof raw.providers === "object"
        ? (Object.fromEntries(Object.entries(raw.providers).filter(([id]) => getProvider(id))) as RouterConfig["providers"])
        : {},
    auto: Array.isArray(raw.auto) ? raw.auto.filter((entry) => entry && getProvider(entry.provider) && entry.model) : null,
    apiKeys: Array.isArray(raw.apiKeys) ? raw.apiKeys : [],
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : 0,
  };
}

export function storageKind(): "blob" | "local" {
  return blobToken() || process.env.BLOB_STORE_ID?.trim() ? "blob" : "local";
}

/* Blob layout. Public Blob URLs sit behind a CDN that serves an overwritten
   file for up to a minute, so the settings are never overwritten in place:
   - <folder>/v/<version>.bin  one immutable encrypted copy per save (the two
                               newest are kept, so a reader that just saw the
                               old pointer can still fetch its copy)
   - <folder>/current          a tiny pointer whose content type names the
                               current and previous version. head() reads it
                               from the Blob API (always fresh) and its ETag
                               makes two saves at the same moment safe
                               (ifMatch → re-read and retry). */

function blobAuth(): { token?: string } {
  const token = blobToken();
  return token ? { token } : {};
}

const param = (contentType: string, name: string) => contentType.match(new RegExp(`${name}=([A-Za-z0-9-]+)`))?.[1];

async function readBlob(): Promise<Stored> {
  for (let attempt = 1; ; attempt++) {
    let meta;
    try {
      meta = await head(`${blobFolder()}/current`, blobAuth());
    } catch (error) {
      if (error instanceof BlobNotFoundError) return { config: structuredClone(EMPTY) };
      throw error;
    }
    const version = param(meta.contentType, "ohf-version");
    if (!version) throw new Error("The saved settings pointer has no version");
    const response = await fetch(meta.url.replace(/current$/, `v/${version}.bin`), { cache: "no-store" });
    if (response.ok) {
      const config = decrypt(Buffer.from(await response.arrayBuffer()));
      return { config, etag: meta.etag, version, prev: param(meta.contentType, "ohf-prev") };
    }
    // a save replaced this version between head() and the fetch — look again
    if (response.status !== 404 || attempt >= 3) throw new Error(`Could not read the saved settings (${response.status})`);
  }
}

async function writeBlob(config: RouterConfig, previous: Stored): Promise<Stored> {
  const auth = blobAuth();
  const folder = blobFolder();
  const version = `${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`;
  const copy = await put(`${folder}/v/${version}.bin`, encrypt(config), {
    access: "public",
    ...auth,
    addRandomSuffix: false,
    contentType: "application/octet-stream",
    cacheControlMaxAge: 31_536_000,
  });
  let pointer;
  try {
    pointer = await put(`${folder}/current`, version, {
      access: "public",
      ...auth,
      addRandomSuffix: false,
      contentType: `text/plain; ohf-version=${version}${previous.version ? `; ohf-prev=${previous.version}` : ""}`,
      cacheControlMaxAge: 60,
      // only replace the version this save started from
      ...(previous.etag ? { ifMatch: previous.etag } : {}),
    });
  } catch (error) {
    await del(copy.url, auth).catch(() => undefined);
    throw error;
  }
  if (previous.prev) {
    await del(copy.url.replace(/[^/]+\.bin$/, `${previous.prev}.bin`), auth).catch(() => undefined);
  }
  return { config, etag: pointer.etag, version, prev: previous.version };
}

async function readStored(): Promise<Stored> {
  if (storageKind() === "blob") return readBlob();
  const data = await fs.readFile(LOCAL_FILE).catch(() => null);
  return { config: data ? decrypt(data) : structuredClone(EMPTY) };
}

async function writeStored(config: RouterConfig, previous: Stored): Promise<Stored> {
  if (storageKind() === "blob") return writeBlob(config, previous);
  await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  await fs.writeFile(LOCAL_FILE, encrypt(config), { mode: 0o600 });
  return { config };
}

function remember(stored: Stored) {
  globalState.__ohfRouterConfig = { ...stored, loadedAt: Date.now() };
}

export async function loadConfig(fresh = false): Promise<RouterConfig> {
  const cache = globalState.__ohfRouterConfig;
  if (!fresh && cache && Date.now() - cache.loadedAt < CACHE_MS) return cache.config;
  try {
    const stored = await readStored();
    remember(stored);
    return stored.config;
  } catch (error) {
    console.warn("[router] could not read settings:", error instanceof Error ? error.message : error);
    return cache?.config ?? structuredClone(EMPTY);
  }
}

/** Read the latest settings, apply `mutate`, save. Retries when another save won the race. */
export async function updateConfig(mutate: (config: RouterConfig) => void): Promise<RouterConfig> {
  for (let attempt = 1; ; attempt++) {
    // errors propagate here on purpose: never save over settings that could not be read
    const stored = await readStored();
    const draft = structuredClone(stored.config);
    mutate(draft);
    try {
      const saved = await writeStored({ ...normalize(draft), updatedAt: Date.now() }, stored);
      remember(saved);
      return saved.config;
    } catch (error) {
      const raced =
        error instanceof BlobPreconditionFailedError || (error instanceof BlobError && /already exists/i.test(error.message));
      if (!raced || attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, 80 + Math.random() * 320));
    }
  }
}

/* ─────────────── keys ─────────────── */

export type KeySource = "dashboard" | "env" | "keyless" | null;

export function envKey(id: ProviderId): string {
  const provider = getProvider(id);
  for (const name of provider?.envKeys ?? []) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return "";
}

export function resolveKey(config: RouterConfig, id: ProviderId): { key: string; source: KeySource } {
  const saved = config.providers[id]?.key?.trim();
  /* One of the router's own sk-ohf- keys saved as a provider key is never sent
     anywhere: it cannot work, and it is a credential for this router. */
  if (saved && (id === "custom" || !saved.startsWith(OWN_KEY_PREFIX))) return { key: saved, source: "dashboard" };
  const fromEnv = envKey(id);
  if (fromEnv) return { key: fromEnv, source: "env" };
  if (getProvider(id)?.tier === "keyless") return { key: "", source: "keyless" };
  return { key: "", source: null };
}

/** What is wrong with the key saved in the dashboard, if anything (shown on the provider's card). */
export function savedKeyProblem(config: RouterConfig, id: ProviderId): string | null {
  const saved = config.providers[id]?.key?.trim();
  return saved ? keyProblem(id, saved) : null;
}

export function baseUrlFor(config: RouterConfig, id: ProviderId): string {
  if (id === "custom") return (config.providers.custom?.baseUrl || process.env.CUSTOM_OPENAI_BASE_URL || "").replace(/\/+$/, "");
  if (id === "cloudflare") {
    /* Workers AI puts the account id in the path: dashboard field first, then the env.
       No account id → no URL → the provider simply stays disconnected. */
    const account = (config.providers.cloudflare?.baseUrl?.trim() || process.env.CLOUDFLARE_ACCOUNT_ID || "").replace(/\/+$/, "");
    if (!account) return "";
    return /\/ai\/v1$/i.test(account)
      ? account
      : /^https?:\/\//i.test(account)
        ? `${account}/ai/v1`
        : `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1`;
  }
  if (id === "vllm") {
    const configured = config.providers.vllm?.baseUrl?.trim() ?? "";
    const fromEnv = (process.env.VLLM_BASE_URL ?? process.env.VLLM_HOST ?? "").trim();
    const raw = configured || (fromEnv ? (/^https?:\/\//i.test(fromEnv) ? fromEnv : `http://${fromEnv}`) : "");
    const base = raw.replace(/\/+$/, "");
    if (!base) return "";
    return /\/v1$/i.test(base) ? base : `${base}/v1`;
  }
  if (id === "ollama") {
    /* Ollama is wherever the user runs it: the dashboard field, then OLLAMA_BASE_URL. Ollama also
       accepts OLLAMA_HOST as host:port, so both spellings are understood. Nothing is assumed — with
       no URL set the provider simply stays disconnected instead of pointing at a localhost that a
       serverless function could never reach. */
    const configured = config.providers.ollama?.baseUrl?.trim() ?? "";
    const fromEnv = (process.env.OLLAMA_BASE_URL ?? "").trim();
    const host = (process.env.OLLAMA_HOST ?? "").trim();
    const guess = fromEnv || (host ? (/^https?:\/\//i.test(host) ? host : `http://${host}`) : "");
    const base = (configured || guess).replace(/\/+$/, "");
    if (!base) return "";
    /* someone pasting the plain Ollama address gets the OpenAI path for free */
    return /\/v1$/i.test(base) ? base : `${base}/v1`;
  }
  return getProvider(id)?.baseUrl ?? "";
}

/** Connected = usable right now (has a key or needs none, not disabled, has a base URL). */
export function isConnected(config: RouterConfig, id: ProviderId): boolean {
  if (config.providers[id]?.disabled) return false;
  if (!baseUrlFor(config, id)) return false;
  return resolveKey(config, id).source !== null;
}

export function connectedProviders(config: RouterConfig): ProviderId[] {
  return PROVIDERS.map((provider) => provider.id).filter((id) => isConnected(config, id));
}

export function maskKey(key: string): string {
  if (!key) return "";
  return key.length <= 10 ? "••••" : `${key.slice(0, 4)}…${key.slice(-4)}`;
}

/* ─────────────── endpoint API keys ─────────────── */

export function hashApiKey(key: string): string {
  return createHash("sha256").update(`openhiggsfield-router-key:${key}`).digest("hex");
}

export function newApiKey(): string {
  return `sk-ohf-${randomBytes(24).toString("base64url")}`;
}

export function apiKeyMatches(config: RouterConfig, presented: string): boolean {
  if (!presented) return false;
  const hash = Buffer.from(hashApiKey(presented), "hex");
  return config.apiKeys.some((record) => {
    const stored = Buffer.from(record.hash, "hex");
    return stored.length === hash.length && timingSafeEqual(stored, hash);
  });
}
