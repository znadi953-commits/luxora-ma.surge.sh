import { createHash } from "node:crypto";

import {
  baseUrlFor,
  connectedProviders,
  isConnected,
  loadConfig,
  resolveKey,
  type AutoEntry,
  type RouterConfig,
} from "./config";
import { AUTO_PRIORITY, getProvider, type ProviderId } from "./providers";

/* The routing core: list a provider's models, turn "auto" / "provider/model"
   into an ordered list of targets, and stream a chat completion through them —
   when a target fails before it has said anything (rate limit, bad key,
   outage, empty answer) the next one takes over, and the failing one cools
   down for a while so the following requests skip it. */

export type ChatRole = "system" | "user" | "assistant";
export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export type RouterEvent =
  | { type: "route"; provider: ProviderId; model: string }
  | { type: "fallback"; provider: ProviderId; model: string; error: string }
  | { type: "delta"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "done"; provider: ProviderId; model: string; ms: number }
  | { type: "error"; error: string };

type GlobalState = typeof globalThis & {
  __ohfRouterModels?: Map<string, { at: number; models: string[]; error?: string }>;
  __ohfRouterCooldown?: Map<string, { until: number; reason: string }>;
};
const state = globalThis as GlobalState;
const modelCache = (state.__ohfRouterModels ??= new Map());
const cooldowns = (state.__ohfRouterCooldown ??= new Map());

const MODELS_TTL = 10 * 60_000;
/** A model list that failed to load is retried after this long, not on every request. */
const MODELS_FAIL_TTL = 2 * 60_000;
const FIRST_BYTE_MS = 45_000;
const IDLE_MS = 60_000;

/* ─────────────── models ─────────────── */

function authHeaders(key: string): Record<string, string> {
  return key ? { Authorization: `Bearer ${key}` } : {};
}

function extractIds(json: unknown): string[] {
  const list = Array.isArray(json) ? json : (json as { data?: unknown[]; models?: unknown[] })?.data ?? (json as { models?: unknown[] })?.models ?? [];
  const ids: string[] = [];
  for (const item of list as unknown[]) {
    if (typeof item === "string") ids.push(item);
    else if (item && typeof item === "object") {
      const record = item as { id?: unknown; name?: unknown };
      const id = typeof record.id === "string" ? record.id : typeof record.name === "string" ? record.name : "";
      if (id) ids.push(id);
    }
  }
  return ids.map((id) => id.replace(/^models\//, ""));
}

function modelCacheKey(config: RouterConfig, id: ProviderId): string | null {
  const base = baseUrlFor(config, id);
  if (!base) return null;
  const { key } = resolveKey(config, id);
  return `${id}|${base}|${createHash("sha256").update(key).digest("hex").slice(0, 10)}`;
}

function cachedList(config: RouterConfig, id: ProviderId) {
  const cacheKey = modelCacheKey(config, id);
  const cached = cacheKey ? modelCache.get(cacheKey) : undefined;
  if (!cached) return undefined;
  const ttl = cached.error ? MODELS_FAIL_TTL : MODELS_TTL;
  return Date.now() - cached.at < ttl ? cached : undefined;
}

export async function listModels(
  config: RouterConfig,
  id: ProviderId,
  options: { fresh?: boolean } = {},
): Promise<{ models: string[]; error?: string }> {
  const provider = getProvider(id);
  if (!provider) return { models: [], error: "Unknown provider" };
  const base = baseUrlFor(config, id);
  const { key } = resolveKey(config, id);
  const fallback = provider.fallbackModels ?? provider.preferred;
  if (!base) return { models: fallback, error: "Set the endpoint URL first" };

  const cacheKey = modelCacheKey(config, id)!;
  const cached = cachedList(config, id);
  if (!options.fresh && cached) return cached.error ? { models: cached.models, error: cached.error } : { models: cached.models };

  try {
    const response = await fetch(provider.modelsUrl ?? `${base}/models`, {
      headers: { Accept: "application/json", ...(provider.modelHeaders && key ? provider.modelHeaders(key) : authHeaders(key)) },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`${response.status} ${shortError(await response.text())}`);
    const ids = [...new Set([...(provider.alwaysModels ?? []), ...extractIds(await response.json())])].filter((model) =>
      provider.keep ? provider.keep(model) : true,
    );
    const rank = (model: string) => {
      const index = provider.preferred.indexOf(model);
      return index === -1 ? provider.preferred.length : index;
    };
    const models = ids.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).slice(0, 300);
    if (!models.length) throw new Error("The provider listed no chat models");
    modelCache.set(cacheKey, { at: Date.now(), models });
    return { models };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    modelCache.set(cacheKey, { at: Date.now(), models: fallback, error: message });
    return { models: fallback, error: message };
  }
}

/** Load (or reuse) the model lists default models are picked from, so a renamed
    model never stays the default. Bounded, so a slow provider cannot hold up a chat. */
export async function warmModels(config: RouterConfig, ids?: ProviderId[], budgetMs = 3_000): Promise<void> {
  const pending = (ids ?? connectedProviders(config)).filter(
    (id) => id !== "custom" && isConnected(config, id) && !config.providers[id]?.model?.trim() && !cachedList(config, id),
  );
  if (!pending.length) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(pending.map((id) => listModels(config, id))),
    new Promise((resolve) => {
      timer = setTimeout(resolve, budgetMs);
    }),
  ]);
  clearTimeout(timer);
}

/** The model a provider answers with when it is picked without one. */
export function defaultModel(config: RouterConfig, id: ProviderId, listed?: string[]): string {
  const chosen = config.providers[id]?.model?.trim();
  if (chosen) return chosen;
  const provider = getProvider(id);
  if (!provider) return "";
  const cached = cachedList(config, id);
  const models = listed?.length ? listed : cached && !cached.error ? cached.models : undefined;
  if (models?.length) return provider.preferred.find((model) => models.includes(model)) ?? models[0];
  return provider.preferred[0] ?? provider.fallbackModels?.[0] ?? "";
}

/* ─────────────── targets ─────────────── */

export function defaultAutoChain(config: RouterConfig): AutoEntry[] {
  const chain: AutoEntry[] = [];
  for (const id of AUTO_PRIORITY) {
    if (!isConnected(config, id)) continue;
    const model = defaultModel(config, id);
    if (!model) continue;
    chain.push({ provider: id, model });
    /* Gemini's free tier rate-limits Flash first; Flash-Lite usually still answers. */
    if (id === "gemini" && !/lite/i.test(model)) chain.push({ provider: id, model: "gemini-3.5-flash-lite" });
  }
  return chain;
}

export function autoChain(config: RouterConfig): AutoEntry[] {
  if (config.auto?.length) return config.auto.filter((entry) => isConnected(config, entry.provider));
  return defaultAutoChain(config);
}

export class RouteError extends Error {}

export function resolveTargets(config: RouterConfig, requested: string): AutoEntry[] {
  const model = (requested || "auto").trim();
  if (model === "auto" || model === "router/auto") return autoChain(config);

  const slash = model.indexOf("/");
  const head = slash === -1 ? model : model.slice(0, slash);
  const provider = getProvider(head);
  if (provider) {
    if (!isConnected(config, provider.id)) throw new RouteError(`${provider.name} is not connected — add its key in the Router dashboard.`);
    const rest = slash === -1 ? "" : model.slice(slash + 1);
    const target = rest || defaultModel(config, provider.id);
    if (!target) throw new RouteError(`Pick a model for ${provider.name} in the Router dashboard.`);
    return [{ provider: provider.id, model: target }];
  }

  /* A bare model id: the first connected provider that is known to serve it. */
  for (const id of connectedProviders(config)) {
    const def = getProvider(id);
    const known = [...(def?.preferred ?? []), ...(def?.fallbackModels ?? [])];
    for (const [key, entry] of modelCache) if (key.startsWith(`${id}|`)) known.push(...entry.models);
    if (known.includes(model)) return [{ provider: id, model }];
  }
  throw new RouteError(`Unknown model “${model}”. Use “auto” or “provider/model”, for example gemini/gemini-3.5-flash.`);
}

/* ─────────────── cooldown ─────────────── */

function cooldownKey(entry: AutoEntry) {
  return `${entry.provider}/${entry.model}`;
}

function cool(entry: AutoEntry, ms: number, reason: string) {
  cooldowns.set(cooldownKey(entry), { until: Date.now() + ms, reason });
}

export function coolingInfo(entry: AutoEntry): { seconds: number; reason: string } | null {
  const hit = cooldowns.get(cooldownKey(entry));
  if (!hit || hit.until <= Date.now()) return null;
  return { seconds: Math.ceil((hit.until - Date.now()) / 1000), reason: hit.reason };
}

/** "No credit on this account" (DeepSeek 402, OpenAI insufficient_quota, Anthropic credit balance…). */
const BILLING = /insufficient[ _-]?(balance|quota|credits?|funds)|payment required|credit balance is too low|out of credits|exceeded your (monthly )?(spending|credit)/i;

export function isBillingProblem(status: number, body: string): boolean {
  return status === 402 || BILLING.test(body);
}

function cooldownFor(status: number, retryAfter: string | null, body: string): number {
  if (isBillingProblem(status, body)) return 30 * 60_000; // retrying will not add credit
  const header = Number(retryAfter);
  const hinted = Number(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(body)?.[1]); // Google sends this in the body
  if (status === 429) {
    const seconds = header > 0 ? header : hinted > 0 ? hinted : 60;
    return Math.min(seconds * 1000, 30 * 60_000);
  }
  if (status === 401 || status === 403) return 10 * 60_000;
  if (status === 404 || status === 400) return 5 * 60_000;
  return 20_000;
}

function billingHint(provider: ProviderId): string {
  return (
    getProvider(provider)?.billingHint ??
    "This account has no credit left — it is a paid API. Add credit, or use a free provider."
  );
}

/** Requests too big for a free plan (Groq's tokens-per-minute cap and the like). */
const TOO_BIG = /tokens per minute|\bTPM\b|request too large|too many tokens|maximum context length|reduce (the length|your message)/i;

/** What to do about a refusal, in plain words — appended to the provider's own message. */
function errorHint(provider: ProviderId, status: number, body: string, billing: boolean): string {
  const def = getProvider(provider);
  if (billing) return billingHint(provider);
  if (status === 401 || status === 403) return def?.authHint ?? "";
  if (status === 413 || TOO_BIG.test(body)) return def?.limitHint ?? "";
  return "";
}

/* ─────────────── streaming ─────────────── */

export function shortError(text: string): string {
  let message = text.trim();
  try {
    const json = JSON.parse(message);
    const first = Array.isArray(json) ? json[0] : json;
    const inner = first?.error ?? first;
    message = typeof inner === "string" ? inner : inner?.message ?? inner?.detail ?? JSON.stringify(inner);
  } catch {
    /* not JSON */
  }
  message = message
    .replace(/\s*\(?\brequest[ _-]?id\s*[:=]\s*[\w-]+\)?/gi, "") // noise for the user
    .replace(/\s+/g, " ")
    .trim();
  return message.length > 220 ? `${message.slice(0, 217)}…` : message || "no details";
}

function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((part) => (typeof part === "string" ? part : (part as { text?: string })?.text ?? "")).join("");
  return "";
}

type Attempt = { ok: true } | { ok: false; emitted: boolean; error: string };

async function* attempt(
  config: RouterConfig,
  target: AutoEntry,
  messages: ChatMessage[],
  options: ChatOptions,
): AsyncGenerator<RouterEvent, Attempt> {
  const provider = getProvider(target.provider)!;
  const base = baseUrlFor(config, target.provider);
  const { key } = resolveKey(config, target.provider);
  const url = provider.chatUrl ?? `${base}/chat/completions`;

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onAbort, { once: true });
  let timer = setTimeout(() => controller.abort(), FIRST_BYTE_MS);
  const rearm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), IDLE_MS);
  };

  let emitted = false;
  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
          ...authHeaders(key),
          ...(target.provider === "openrouter" ? { "HTTP-Referer": "https://github.com/wide-trace/open-higgsfield", "X-Title": "OpenHiggsfield AI Router" } : {}),
        },
        body: JSON.stringify({
          model: target.model,
          messages,
          stream: true,
          ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
          ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
        }),
        signal: controller.signal,
        cache: "no-store",
      });
    } catch (error) {
      if (options.signal?.aborted) return { ok: false, emitted: false, error: "stopped" };
      cool(target, 20_000, "unreachable");
      const message = controller.signal.aborted ? "no answer within 45 s" : error instanceof Error ? error.message : String(error);
      return { ok: false, emitted: false, error: message };
    }

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      const detail = shortError(body);
      const billing = isBillingProblem(response.status, body);
      cool(target, cooldownFor(response.status, response.headers.get("retry-after"), body), billing ? "no credit" : `${response.status}`);
      const hint = errorHint(target.provider, response.status, body, billing);
      return { ok: false, emitted: false, error: `${response.status} — ${hint ? `${detail.replace(/[.\s]+$/, "")}. ${hint}` : detail}` };
    }
    rearm();

    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("event-stream")) {
      const json = (await response.json().catch(() => null)) as {
        error?: unknown;
        choices?: { message?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown } }[];
      } | null;
      if (!json || json.error) return { ok: false, emitted: false, error: shortError(JSON.stringify(json?.error ?? "invalid response")) };
      const message = json.choices?.[0]?.message;
      const reasoning = textOf(message?.reasoning_content ?? message?.reasoning);
      const content = textOf(message?.content);
      if (reasoning) yield { type: "reasoning", text: reasoning };
      if (!content) return { ok: false, emitted: false, error: "empty answer" };
      yield { type: "delta", text: content };
      return { ok: true };
    }

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      rearm();
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        let chunk: {
          error?: unknown;
          choices?: { delta?: Record<string, unknown>; message?: Record<string, unknown> }[];
        };
        try {
          chunk = JSON.parse(payload);
        } catch {
          continue;
        }
        if (chunk.error) {
          const error = shortError(JSON.stringify(chunk.error));
          if (!emitted) cool(target, 30_000, "stream error");
          return { ok: false, emitted, error };
        }
        const delta = chunk.choices?.[0]?.delta ?? chunk.choices?.[0]?.message;
        if (!delta) continue;
        const reasoning = textOf(delta.reasoning_content ?? delta.reasoning ?? delta.thinking);
        if (reasoning) yield { type: "reasoning", text: reasoning };
        const content = textOf(delta.content);
        if (content) {
          emitted = true;
          yield { type: "delta", text: content };
        }
      }
    }
    if (!emitted) {
      cool(target, 20_000, "empty answer");
      return { ok: false, emitted: false, error: "empty answer" };
    }
    return { ok: true };
  } catch (error) {
    if (options.signal?.aborted) return { ok: false, emitted, error: "stopped" };
    const message = controller.signal.aborted ? "the provider went silent" : error instanceof Error ? error.message : String(error);
    if (!emitted) cool(target, 20_000, "stream failed");
    return { ok: false, emitted, error: message };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }
}

export async function* routeChat(
  requested: string,
  messages: ChatMessage[],
  options: ChatOptions = {},
): AsyncGenerator<RouterEvent> {
  const config = await loadConfig();
  await warmModels(config);
  let targets: AutoEntry[];
  try {
    targets = resolveTargets(config, requested);
  } catch (error) {
    yield { type: "error", error: error instanceof Error ? error.message : String(error) };
    return;
  }
  if (!targets.length) {
    yield { type: "error", error: "No provider is connected — add a key in the Router dashboard." };
    return;
  }
  /* Cooling targets go last rather than away: when everything is cooling, try anyway. */
  const ordered = [...targets.filter((entry) => !coolingInfo(entry)), ...targets.filter((entry) => coolingInfo(entry))];

  let lastError = "";
  for (const target of ordered) {
    if (options.signal?.aborted) return;
    const started = Date.now();
    yield { type: "route", provider: target.provider, model: target.model };
    const result = yield* attempt(config, target, messages, options);
    if (result.ok) {
      yield { type: "done", provider: target.provider, model: target.model, ms: Date.now() - started };
      return;
    }
    if (options.signal?.aborted) return;
    if (result.emitted) {
      yield { type: "error", error: `${getProvider(target.provider)?.name} stopped mid-answer: ${result.error}` };
      return;
    }
    lastError = `${getProvider(target.provider)?.name} (${target.model}): ${result.error}`;
    yield { type: "fallback", provider: target.provider, model: target.model, error: result.error };
  }
  yield {
    type: "error",
    error: ordered.length > 1 ? `Every provider in the chain failed. Last one — ${lastError}` : lastError,
  };
}

export interface Completion {
  provider: ProviderId;
  model: string;
  content: string;
  reasoning: string;
  ms: number;
  fallbacks: { provider: ProviderId; model: string; error: string }[];
}

export async function routeChatComplete(
  requested: string,
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<Completion> {
  let content = "";
  let reasoning = "";
  const fallbacks: Completion["fallbacks"] = [];
  for await (const event of routeChat(requested, messages, options)) {
    if (event.type === "delta") content += event.text;
    else if (event.type === "reasoning") reasoning += event.text;
    else if (event.type === "fallback") {
      fallbacks.push({ provider: event.provider, model: event.model, error: event.error });
      reasoning = "";
    } else if (event.type === "done") return { provider: event.provider, model: event.model, content, reasoning, ms: event.ms, fallbacks };
    else if (event.type === "error") throw new RouteError(event.error);
  }
  throw new RouteError("stopped");
}

/** Everything a connected provider can answer with, for pickers and /v1/models. */
export async function connectedModelCatalog(config?: RouterConfig) {
  const current = config ?? (await loadConfig());
  const ids = connectedProviders(current);
  const lists = await Promise.all(ids.map((id) => listModels(current, id)));
  return ids.map((id, index) => ({
    id,
    name: getProvider(id)!.name,
    tier: getProvider(id)!.tier,
    models: lists[index].models,
    defaultModel: defaultModel(current, id, lists[index].models),
    error: lists[index].error,
  }));
}

/** Forget cooldowns (after a key changes, so the provider is retried at once). */
export function clearCooldowns(provider?: ProviderId) {
  for (const key of [...cooldowns.keys()]) if (!provider || key.startsWith(`${provider}/`)) cooldowns.delete(key);
}
