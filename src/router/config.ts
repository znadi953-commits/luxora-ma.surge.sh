import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

import { head, put } from "@vercel/blob";

import { blobToken } from "@/generation/free/results";

import { getProvider, PROVIDERS, type ProviderId } from "./providers";

/* Router settings saved from the dashboard: provider keys, chosen models, the
   Auto chain and the API keys of the public endpoint. Stored as one
   AES-256-GCM encrypted file — in the connected Vercel Blob store on Vercel
   (serverless functions keep no disk), or in .router/ on a normal server. */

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

type Cache = { config: RouterConfig; loadedAt: number; url?: string };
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

/** Stable, unguessable Blob pathname derived from the secret (no listing needed). */
function blobPath(): string {
  return `router/${createHash("sha256").update(`router-path:${secret()}`).digest("hex").slice(0, 32)}.bin`;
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
    providers: raw.providers && typeof raw.providers === "object" ? raw.providers : {},
    auto: Array.isArray(raw.auto) ? raw.auto.filter((entry) => entry && getProvider(entry.provider) && entry.model) : null,
    apiKeys: Array.isArray(raw.apiKeys) ? raw.apiKeys : [],
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : 0,
  };
}

export function storageKind(): "blob" | "local" {
  return blobToken() || process.env.BLOB_STORE_ID?.trim() ? "blob" : "local";
}

async function readStored(cache?: Cache): Promise<{ config: RouterConfig; url?: string }> {
  try {
    if (storageKind() === "blob") {
      const token = blobToken();
      let url = cache?.url;
      if (!url) {
        const meta = await head(blobPath(), token ? { token } : undefined).catch(() => null);
        if (!meta) return { config: structuredClone(EMPTY) };
        url = meta.url;
      }
      const response = await fetch(`${url}?v=${Date.now()}`, { cache: "no-store" });
      if (response.status === 404) return { config: structuredClone(EMPTY), url };
      if (!response.ok) throw new Error(`blob read ${response.status}`);
      return { config: decrypt(Buffer.from(await response.arrayBuffer())), url };
    }
    const data = await fs.readFile(LOCAL_FILE).catch(() => null);
    return { config: data ? decrypt(data) : structuredClone(EMPTY) };
  } catch (error) {
    console.warn("[router] could not read settings — starting empty:", error instanceof Error ? error.message : error);
    return { config: structuredClone(EMPTY), url: cache?.url };
  }
}

export async function loadConfig(fresh = false): Promise<RouterConfig> {
  const cache = globalState.__ohfRouterConfig;
  if (!fresh && cache && Date.now() - cache.loadedAt < CACHE_MS) return cache.config;
  const { config, url } = await readStored(cache);
  globalState.__ohfRouterConfig = { config, loadedAt: Date.now(), url: url ?? cache?.url };
  return config;
}

export async function saveConfig(config: RouterConfig): Promise<RouterConfig> {
  const next = { ...normalize(config), updatedAt: Date.now() };
  const data = encrypt(next);
  let url = globalState.__ohfRouterConfig?.url;
  if (storageKind() === "blob") {
    const token = blobToken();
    const blob = await put(blobPath(), data, {
      access: "public",
      ...(token ? { token } : {}),
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/octet-stream",
      cacheControlMaxAge: 60,
    });
    url = blob.url;
  } else {
    await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
    await fs.writeFile(LOCAL_FILE, data, { mode: 0o600 });
  }
  globalState.__ohfRouterConfig = { config: next, loadedAt: Date.now(), url };
  return next;
}

export async function updateConfig(mutate: (config: RouterConfig) => void): Promise<RouterConfig> {
  const config = structuredClone(await loadConfig(true));
  mutate(config);
  return saveConfig(config);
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
  if (saved) return { key: saved, source: "dashboard" };
  const fromEnv = envKey(id);
  if (fromEnv) return { key: fromEnv, source: "env" };
  if (getProvider(id)?.tier === "keyless") return { key: "", source: "keyless" };
  return { key: "", source: null };
}

export function baseUrlFor(config: RouterConfig, id: ProviderId): string {
  if (id === "custom") return (config.providers.custom?.baseUrl || process.env.CUSTOM_OPENAI_BASE_URL || "").replace(/\/+$/, "");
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
