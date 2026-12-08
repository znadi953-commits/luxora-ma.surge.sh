import { leaderboard } from "@/router/leaderboard";
import { explain, orderByScore, routeMode } from "@/router/policy";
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
  /** pictures sent with the message, as data: URLs — only models that can see get them */
  images?: string[];
}

export interface ChatOptions {
  temperature?: number;
  /** nucleus sampling, sent next to the temperature (src/router/sampling.ts decides both) */
  topP?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  /** exactly the model asked for — no Auto stand-in when it is unknown or was removed (the dashboard's Test button) */
  strict?: boolean;
  /** a long, code-heavy answer (a film, a whole site): try the strongest connected free models
      first, whatever the Auto order says — a film from Flash-Lite is a test card, the same film
      from Flash is a film. The rest of the Auto chain still follows as fallback. */
  strong?: boolean;
  /** hold the answer back until it passes the check (films): a test card is not handed over,
      the next model gets a turn. */
  buffer?: boolean;
  /** code-heavy document generation (a whole site): the Arabic-script demotion of Gemini is NOT
      applied. That demotion exists because the filter cuts conversational Darija mid-sentence; an
      HTML/CSS document is mostly ASCII code with a few Arabic strings, and Gemini demonstrably
      completes it — demoting it here just breaks a working chain. */
  skipArabicDemotion?: boolean;
}

export type RouterEvent =
  /* swappedFrom: OpenRouter answered with a backup free model because this one was busy */
  | { type: "route"; provider: ProviderId; model: string; swappedFrom?: string }
  | { type: "fallback"; provider: ProviderId; model: string; error: string }
  | { type: "delta"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "done"; provider: ProviderId; model: string; ms: number }
  | { type: "error"; error: string }
  /* something the user should know that is not a failure (pictures dropped for a text-only model…) */
  | { type: "notice"; text: string };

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
      headers: { Accept: "application/json", ...(provider.modelHeaders && key ? provider.modelHeaders(key) : authHeaders(key || provider.placeholderKey || "")) },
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
    let models = ids.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).slice(0, 300);
    /* Only the models tested to work on the free plan, in their tested order — unless the
       provider no longer lists any of them (then everything it lists, so it stays usable). */
    if (provider.verified?.length) {
      const tested = provider.verified.filter((model) => models.includes(model));
      if (tested.length) models = tested;
    }
    if (id === "openrouter") {
      const down = await openrouterDown(models);
      const up = models.filter((model) => !down.has(model));
      if (up.length) models = up;
    }
    if (!models.length) throw new Error("The provider listed no chat models");
    modelCache.set(cacheKey, { at: Date.now(), models });
    return { models };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    modelCache.set(cacheKey, { at: Date.now(), models: fallback, error: message });
    return { models: fallback, error: message };
  }
}

/* OpenRouter's free models each run on a single host and come and go (a listed
   one can sit at 0% uptime for days). Its public /endpoints pages say which are
   up right now, so the dead ones are left out of the list and of the defaults. */
async function openrouterDown(models: string[]): Promise<Set<string>> {
  const down = new Set<string>();
  await Promise.all(
    models
      .filter((model) => model.endsWith(":free"))
      .slice(0, 40)
      .map(async (model) => {
        try {
          const response = await fetch(`https://openrouter.ai/api/v1/models/${model}/endpoints`, {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(2_500),
            cache: "no-store",
          });
          if (!response.ok) return;
          const json = (await response.json()) as {
            data?: { endpoints?: { uptime_last_30m?: number | null; uptime_last_1d?: number | null }[] };
          };
          const endpoints = json.data?.endpoints ?? [];
          if (!endpoints.some((endpoint) => (endpoint.uptime_last_30m ?? endpoint.uptime_last_1d ?? 100) >= 20)) down.add(model);
        } catch {
          /* unknown — keep it */
        }
      }),
  );
  return down;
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

/* Free models differ enormously at writing hundreds of lines of canvas code. This is the order
   tried first for films and whole pages (tested 2026-10-25): Gemini Flash, then the big free
   open models, and only then the small/fast ones the ordinary Auto chain prefers. */
const STRONG_FIRST: AutoEntry[] = [
  { provider: "gemini", model: "gemini-3.5-flash" },
  { provider: "gemini", model: "gemini-3-flash-preview" },
  { provider: "groq", model: "qwen/qwen3.8-27b" },
  { provider: "groq", model: "openai/gpt-oss-120b" },
  { provider: "cerebras", model: "gpt-oss-120b" },
  { provider: "openrouter", model: "nvidia/nemotron-3-ultra-550b-a55b:free" },
  { provider: "nvidia", model: "deepseek-ai/deepseek-v4.1-flash" },
  { provider: "ovh", model: "Meta-Llama-3_3-70B-Instruct" },
];

/** The strongest connected free models first, then whatever else Auto had, unchanged. */
export function strongestFirst(config: RouterConfig, targets: AutoEntry[]): AutoEntry[] {
  const front: AutoEntry[] = [];
  for (const entry of STRONG_FIRST) {
    if (!isConnected(config, entry.provider) || !isOffered(config, entry)) continue;
    if (front.some((have) => have.provider === entry.provider && have.model === entry.model)) continue;
    front.push(entry);
  }
  const rest = targets.filter((entry) => !front.some((have) => have.provider === entry.provider && have.model === entry.model));
  return [...front, ...rest];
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

/** The models the pickers offer for a provider right now (its tested ones when it lists them). */
export function offeredModels(config: RouterConfig, id: ProviderId): string[] {
  const provider = getProvider(id);
  if (!provider) return [];
  const cached = cachedList(config, id);
  if (cached && !cached.error) return cached.models;
  return provider.verified?.length ? provider.verified : provider.fallbackModels ?? provider.preferred;
}

/** Whether a provider/model pair is still offered (a model left out after testing is not). */
function isOffered(config: RouterConfig, entry: AutoEntry): boolean {
  const provider = getProvider(entry.provider);
  if (!provider?.verified?.length) return true;
  if (provider.verified.includes(entry.model)) return true;
  const cached = cachedList(config, entry.provider);
  return Boolean(cached && !cached.error && cached.models.includes(entry.model));
}

/* ─────────────── targets ─────────────── */

export function defaultAutoChain(config: RouterConfig): AutoEntry[] {
  const chain: AutoEntry[] = [];
  /* CHAT_GPU_FIRST=1 : the owner's own fixed GPU (Ollama / vLLM / SGLang at a stable URL)
     answers first, and the cloud chain stays as the fallback. Off by default: a deployed
     site that cannot reach the GPU would waste a timeout on every question. */
  const priority: ProviderId[] =
    process.env.CHAT_GPU_FIRST === "1"
      ? ["ollama", ...AUTO_PRIORITY.filter((id) => id !== "ollama")]
      : AUTO_PRIORITY;
  for (const id of priority) {
    if (!isConnected(config, id)) continue;
    const model = defaultModel(config, id);
    if (!model) continue;
    chain.push({ provider: id, model });
    /* Each Gemini model has its own small free daily quota (Flash: about 20 requests), so
       the other tested ones follow — Flash-Lite usually still answers when Flash is used up. */
    if (id === "gemini" && !config.providers.gemini?.model?.trim()) {
      for (const extra of offeredModels(config, "gemini").slice(0, 4)) {
        if (!chain.some((entry) => entry.provider === "gemini" && entry.model === extra)) chain.push({ provider: id, model: extra });
      }
    } else if (id === "gemini" && !/lite/i.test(model)) chain.push({ provider: id, model: "gemini-3.5-flash-lite" });
  }
  return chain;
}

export function autoChain(config: RouterConfig): AutoEntry[] {
  /* CHAT_GPU_FIRST=1 wins over EVERY chain, saved or default: the owner's own GPU
     answers first, the rest of the chain is only the fallback. */
  if (process.env.CHAT_GPU_FIRST === "1" && isConnected(config, "ollama")) {
    const model = defaultModel(config, "ollama");
    if (model) {
      const rest = autoChainBase(config).filter((entry) => entry.provider !== "ollama");
      return [{ provider: "ollama", model }, ...rest];
    }
  }
  return autoChainBase(config);
}

function autoChainBase(config: RouterConfig): AutoEntry[] {
  if (config.auto?.length) {
    const saved = config.auto.filter((entry) => isConnected(config, entry.provider) && isOffered(config, entry));
    if (saved.length) return saved;
  }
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

/** For account-wide limits (OpenRouter's free requests per day): every model of the provider waits. */
function coolProvider(provider: ProviderId, ms: number, reason: string) {
  cooldowns.set(`${provider}/*`, { until: Date.now() + ms, reason });
}


/** Some community models (AI Horde among them) paste their scratch pad before the answer:
 *  "Here's a thinking process:\n1. **Analyze…**" and then the real reply. The person asked a
 *  question; they should not read the working-out. Strip the leading block, keep everything after
 *  the last reasoning marker. */
export function stripThinking(text: string): string {
  const value = text.trim();
  if (!/^(here'?s|sure|okay|certainly)[^\n]{0,40}(thinking|thought|reasoning|analysis)/i.test(value) && !/^\s*\d+\.\s*\*\*(analyze|identify|draft)/i.test(value)) return value;
  const markers = [/\n\s*\*\*final answer\*\*\s*:?\s*/i, /\n\s*final answer\s*:?\s*/i, /\n\s*answer\s*:\s*/i, /\n\s*response\s*:\s*/i];
  for (const marker of markers) {
    const at = value.search(marker);
    if (at > 0) return value.slice(at).replace(marker, "").trim();
  }
  /* no marker: keep the last paragraph, which is where the answer usually is */
  const parts = value.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : value;
}

/** A model that answered with its own reasoning instead of an answer is not usable *for this job*:
 *  park it for a few minutes so the next attempt goes to another model. Exported because the agent
 *  loop is the one caller that can tell the difference between a short answer and a leaked thought. */
export function coolModel(provider: ProviderId, model: string, ms = 6 * 60_000, reason = "answered with its reasoning"): void {
  cool({ provider, model }, ms, reason);
}

export function coolingInfo(entry: AutoEntry): { seconds: number; reason: string } | null {
  const now = Date.now();
  const hits = [cooldowns.get(cooldownKey(entry)), cooldowns.get(`${entry.provider}/*`)].filter(
    (hit): hit is { until: number; reason: string } => Boolean(hit && hit.until > now),
  );
  if (!hits.length) return null;
  const hit = hits.reduce((a, b) => (a.until >= b.until ? a : b));
  return { seconds: Math.ceil((hit.until - now) / 1000), reason: hit.reason };
}

/** "No credit on this account" (DeepSeek 402, OpenAI insufficient_quota, Anthropic credit balance…). */
const BILLING = /insufficient[ _-]?(balance|quota|credits?|funds)|payment required|credit balance is too low|out of credits|exceeded your (monthly )?(spending|credit)/i;

export function isBillingProblem(status: number, body: string): boolean {
  /* A 429 that says when to come back is a rate or daily quota, not an empty
     wallet — LLM7 words its free quota "insufficient_quota", which the billing
     pattern would otherwise catch and then lock the provider out for half an hour. */
  if (status === 429 && /retry after/i.test(body)) return false;
  return status === 402 || BILLING.test(body);
}

function cooldownFor(status: number, headers: Headers | null, body: string): number {
  if (isBillingProblem(status, body)) return 30 * 60_000; // retrying will not add credit
  const header = Number(headers?.get("retry-after"));
  const hinted = Number(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(body)?.[1]); // Google sends this in the body
  /* OpenRouter: when its own limit resets, as a millisecond timestamp (header or error metadata) */
  const reset = Number(headers?.get("x-ratelimit-reset") || /"X-RateLimit-Reset"\s*:\s*"?(\d{12,})/i.exec(body)?.[1]);
  if (status === 429) {
    const seconds = header > 0 ? header : hinted > 0 ? hinted : reset > Date.now() ? (reset - Date.now()) / 1000 : 60;
    /* a daily free quota that is used up (Gemini “PerDay”, OpenRouter free-models-per-day)
       comes back only when it resets — no point retrying it every half hour */
    const daily = /PerDay|per[ _-]?day|free-models-per-day|daily (token )?quota/i.test(body);
    return Math.min(Math.max(seconds, 5) * 1000, daily ? 24 * 3600_000 : 30 * 60_000);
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
  if (provider === "llm7" && status === 429)
    return "LLM7 gives each of its free models a small allowance a day, and this one is used up — it comes back after the wait it names. Auto uses the other free providers meanwhile; a free token from token.llm7.io raises the limit.";
  if (provider === "ovh" && status === 429)
    return "OVHcloud answers without a key but allows about 2 requests a minute, so it is busy — try again in a minute, or add a free OVH token to lift the limit. Auto falls back to the other providers meanwhile.";
  if (provider === "openrouter" && status === 429) {
    if (/free-models-per-day/i.test(body))
      return "That is OpenRouter's daily cap on free requests (50 a day; 1,000 once the account has bought $10 of credit). It resets at 00:00 UTC — meanwhile Auto uses the other providers.";
    if (/free-models-per-min/i.test(body)) return "Free OpenRouter models allow 20 requests a minute — wait a minute and try again.";
    return "Free models are shared by everyone, and this one and the backup free models were all busy at their hosts. Try again in a minute, or pick another free model.";
  }
  if (provider === "openrouter" && /agentic harness/i.test(body))
    return "This free model only answers inside the coding apps OpenRouter lists — pick another free model.";
  if (status === 401 || status === 403) {
    if (/data[-_ ]?policy|DataPolicyError|data contribution/i.test(body))
      return "The provider requires the Data Contribution policy to be accepted explicitly for this tier (the install shows the opt-in link). Accept it and try again — until then no request goes through.";
    return def?.authHint ?? "";
  }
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
    /* OpenRouter says only "Provider returned error" and puts the host's reason in metadata.raw */
    const meta = inner && typeof inner === "object" ? inner.metadata : undefined;
    if (typeof meta?.raw === "string" && meta.raw.trim()) {
      let reason: string = meta.raw;
      try {
        const parsed = JSON.parse(reason);
        const found = parsed?.error?.message ?? parsed?.message ?? parsed?.detail;
        if (typeof found === "string") reason = found;
      } catch {
        /* plain text */
      }
      reason = reason
        .replace(/\s*Please retry shortly,? or add your own key.*$/is, "")
        .replace(/\s*https?:\/\/\S+/g, "")
        .trim();
      if (reason && !message.includes(reason)) message = /^provider returned error\.?$/i.test(message.trim()) ? reason : `${message}: ${reason}`;
    }
    if (typeof meta?.provider_name === "string" && meta.provider_name && !message.includes(meta.provider_name))
      message = `${message.replace(/[.\s]+$/, "")} (${meta.provider_name})`;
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

/* finish: the provider's finish_reason ("stop", "length" when it hit its output limit…) */
type Attempt = { ok: true; model: string; finish?: string | null } | { ok: false; emitted: boolean; error: string };

/* OpenAI-style content parts for the messages that carry pictures. */
function wireMessages(messages: ChatMessage[]) {
  return messages.map(({ role, content, images }) =>
    images?.length
      ? { role, content: [{ type: "text", text: content || " " }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))] }
      : { role, content },
  );
}

/* Which models can look at pictures. Names are the only hint the providers
   give, so this errs on the side of trying: a model that refuses just hands
   over to the next one in the chain. */
const SEES = /(vision|[-_.]vl\b|\bvl[-_]|llava|pixtral|gemma-?[34]|llama-4|llama-3\.2-(11|90)b|qwen[\d.]*-?vl|qwen3\.[5-9]|omni|gpt-4o|gpt-4\.1|gpt-5|\bo[34]\b|claude|grok-(2-vision|4)|kimi-k2\.[5-9]|glm-4\.\dv|mistral-(small|medium)|minimax-(vl|m2))/i;
export function seesImages(provider: ProviderId, model: string): boolean {
  if (getProvider(provider)?.cantSee) return false;
  if (provider === "gemini") return !/tts|transcribe|embed|robotics/i.test(model);
  return SEES.test(model);
}

/* Free models known to see (tested with a screenshot), tried when the chain itself has none
   that can: Groq's Qwen 3.8 (fast) and OpenRouter's free vision models. */
const FREE_EYES: AutoEntry[] = [
  { provider: "groq", model: "qwen/qwen3.8-27b" },
  { provider: "openrouter", model: "nvidia/nemotron-3.5-super-vl:free" },
  { provider: "openrouter", model: "google/gemma-4-31b-it:free" },
];

function withoutImages(messages: ChatMessage[], note: string): ChatMessage[] {
  return messages.map((message) =>
    message.images?.length ? { role: message.role, content: `${message.content}\n\n[${message.images.length} ${note}]`.trim() } : message,
  );
}

/** Every connected free model that can look at pictures: Gemini first (best at turning a
    screenshot into a page), then Groq's Qwen and OpenRouter's vision models. */
function seeingChain(config: RouterConfig, prefer: AutoEntry[] = []): AutoEntry[] {
  const chain: AutoEntry[] = [];
  const add = (entry: AutoEntry) => {
    if (!seesImages(entry.provider, entry.model) || !isConnected(config, entry.provider)) return;
    if (getProvider(entry.provider)?.tier === "paid") return;
    if (chain.some((have) => have.provider === entry.provider && have.model === entry.model)) return;
    chain.push(entry);
  };
  prefer.forEach(add);
  autoChain(config).filter((entry) => entry.provider === "gemini").forEach(add);
  if (isConnected(config, "gemini")) {
    const model = defaultModel(config, "gemini");
    if (model) add({ provider: "gemini", model });
  }
  FREE_EYES.forEach(add);
  autoChain(config).forEach(add);
  return chain;
}

/** For a request with pictures: the targets that can see. Auto keeps its own seeing models and
    adds the known free ones; a chosen model that cannot see hands the message to one that can
    (said in a notice) instead of dropping the pictures. */
function seeingTargets(config: RouterConfig, requested: string, targets: AutoEntry[]): { targets: AutoEntry[]; swapped: boolean } {
  const seeing = targets.filter((entry) => seesImages(entry.provider, entry.model));
  const isAuto = !requested || requested === "auto" || requested === "router/auto";
  if (!isAuto && seeing.length) return { targets: seeing, swapped: false };
  const free = (entry: AutoEntry) => getProvider(entry.provider)?.tier !== "paid";
  const chain = seeingChain(config, seeing.filter(free));
  return { targets: [...chain, ...seeing.filter((entry) => !free(entry))], swapped: !isAuto };
}

/* A free OpenRouter model is often busy at its single host (429 "rate-limited
   upstream"). OpenRouter can try backups itself: the next free model that is up,
   then its own free router. Only free models are listed, so it stays free. */
function openrouterBackups(config: RouterConfig, model: string, needsSight = false): string[] | null {
  if (!model.endsWith(":free")) return null;
  /* Only tested free models: OpenRouter's own free router (openrouter/free) can pick a safety
     classifier that answers “User Safety: safe” instead of the question. With pictures, only
     backups that can see them (a text-only backup would answer "I can't see the image"). */
  const pool = needsSight
    ? FREE_EYES.filter((entry) => entry.provider === "openrouter").map((entry) => entry.model)
    : offeredModels(config, "openrouter");
  const backups = [...new Set(pool)]
    .filter((other) => other !== model && other.endsWith(":free") && !coolingInfo({ provider: "openrouter", model: other }))
    .filter((other) => !needsSight || seesImages("openrouter", other))
    .slice(0, 2);
  return [model, ...backups];
}

const ACCOUNT_LIMIT = /free-models-per-(day|min)/i;

/* muse-stack (Muse Spark 1.2 Contributor, ~256 reasoning tokens before the first visible word):
   a small max_tokens on a reasoning-first model buys an empty answer and a dead chain.
   Zin inherits the lesson: when the model is reasoning-class, the floor is 1024 — callers
   that budget 30 tokens for a classifier ask get a usable answer or a clean fallback, never silence. */
const REASONING_MARK = /think|qwq|reason|agnes|qwen3|nemotron|gpt-oss|magistral|cogito|o3-|o4-|reasoning/i;
function reasoningBudget(model: string, requested?: number): number | undefined {
  if (requested === undefined) return requested;
  if (requested >= 1024) return requested;
  return REASONING_MARK.test(model) ? 1024 : requested;
}

async function* attempt(
  config: RouterConfig,
  target: AutoEntry,
  messages: ChatMessage[],
  options: ChatOptions,
): AsyncGenerator<RouterEvent, Attempt> {
  const provider = getProvider(target.provider)!;
  const base = baseUrlFor(config, target.provider);
  /* keyless providers: no Authorization at all, unless the API insists on some
     credential being present (LLM7) — then a harmless placeholder */
  const { key } = resolveKey(config, target.provider);
  const authKey = key || provider.placeholderKey || "";
  const url = provider.chatUrl ?? `${base}/chat/completions`;
  const backups = target.provider === "openrouter" ? openrouterBackups(config, target.model, messages.some((message) => message.images?.length)) : null;
  /* the model that really answers (OpenRouter's backups or its free router can pick another) */
  let answered = target.model;
  const watchModel = Boolean(backups) || target.model === "openrouter/free";
  function* noteModel(model: unknown): Generator<RouterEvent> {
    if (!watchModel || typeof model !== "string" || !model || model === answered) return;
    answered = model;
    yield { type: "route", provider: target.provider, model, swappedFrom: target.model };
  }

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onAbort, { once: true });
  let timer = setTimeout(() => controller.abort(), FIRST_BYTE_MS);
  const rearm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), IDLE_MS);
  };

  let emitted = false;
  /* reasoning text, kept in case the model sends nothing else (see above) */
  let reasoningAll = "";
  /* the finish_reason of the last choice: every OpenAI-style API sends one at the end */
  let finish: string | null = null;
  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
          ...(provider.chatHeaders && authKey ? provider.chatHeaders(authKey) : authHeaders(authKey)),
          ...(target.provider === "openrouter" ? { "HTTP-Referer": "https://github.com/wide-trace/open-higgsfield", "X-Title": "Zin AI" } : {}),
        },
        body: JSON.stringify({
          ...(backups ? { models: backups } : { model: target.model }),
          messages: wireMessages(messages),
          stream: true,
          ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
          ...(options.topP !== undefined ? { top_p: options.topP } : {}),
          ...(options.maxTokens ? { max_tokens: reasoningBudget(target.model, options.maxTokens) } : {}),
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
      const wait = cooldownFor(response.status, response.headers, body);
      cool(target, wait, billing ? "no credit" : `${response.status}`);
      if (response.status === 429 && ACCOUNT_LIMIT.test(body)) coolProvider(target.provider, wait, "free limit reached");
      const hint = errorHint(target.provider, response.status, body, billing);
      return { ok: false, emitted: false, error: `${response.status} — ${hint ? `${detail.replace(/[.\s]+$/, "")}. ${hint}` : detail}` };
    }
    rearm();

    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("event-stream")) {
      const json = (await response.json().catch(() => null)) as {
        error?: unknown;
        model?: unknown;
        choices?: { message?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown }; finish_reason?: unknown }[];
      } | null;
      if (!json || json.error) return { ok: false, emitted: false, error: shortError(JSON.stringify(json?.error ?? "invalid response")) };
      yield* noteModel(json.model);
      const message = json.choices?.[0]?.message;
      const reasoning = textOf(message?.reasoning_content ?? message?.reasoning);
      const content = textOf(message?.content);
      if (reasoning) yield { type: "reasoning", text: reasoning };
      /* Some models (OVH's Qwen3.5, several "thinking" models) put the whole
         answer in the reasoning field and send no content — take it rather
         than call the answer empty and hand over to another provider. */
      const answer = stripThinking(content || reasoning);
      if (!answer.trim()) return { ok: false, emitted: false, error: "empty answer" };
      yield { type: "delta", text: answer };
      const reason = json.choices?.[0]?.finish_reason;
      return { ok: true, model: answered, finish: typeof reason === "string" ? reason : null };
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
          model?: unknown;
          choices?: { delta?: Record<string, unknown>; message?: Record<string, unknown>; finish_reason?: unknown }[];
        };
        try {
          chunk = JSON.parse(payload);
        } catch {
          continue;
        }
        if (chunk.error) {
          const raw = JSON.stringify(chunk.error);
          const code = Number((chunk.error as { code?: unknown })?.code) || 0;
          const detail = shortError(raw);
          const hint = emitted ? "" : errorHint(target.provider, code, raw, isBillingProblem(code, raw));
          if (!emitted) cool(target, code === 429 ? cooldownFor(429, null, raw) : 30_000, "stream error");
          return { ok: false, emitted, error: hint ? `${code ? `${code} — ` : ""}${detail.replace(/[.\s]+$/, "")}. ${hint}` : detail };
        }
        yield* noteModel(chunk.model);
        if (typeof chunk.choices?.[0]?.finish_reason === "string") finish = chunk.choices[0].finish_reason as string;
        const delta = chunk.choices?.[0]?.delta ?? chunk.choices?.[0]?.message;
        if (!delta) continue;
        const reasoning = textOf(delta.reasoning_content ?? delta.reasoning ?? delta.thinking);
        if (reasoning) {
          reasoningAll += reasoning;
          yield { type: "reasoning", text: reasoning };
        }
        const content = textOf(delta.content);
        if (content) {
          emitted = true;
          yield { type: "delta", text: content };
        }
      }
    }
    if (!emitted) {
      /* nothing in content, but the model did think out loud: that text is the answer */
      if (reasoningAll.trim()) {
        yield { type: "delta", text: reasoningAll };
        return { ok: true, model: answered, finish };
      }
      cool(target, 20_000, "empty answer");
      return { ok: false, emitted: false, error: "empty answer" };
    }
    /* A stream that stops without saying why was cut off — Gemini does that
       when its safety filter blocks an answer halfway (it misfires on some
       Darija and Arabic). Better to say so than to pass half an answer on. */
    if ((finish === null && target.provider !== "custom") || finish === "content_filter") {
      return {
        ok: false,
        emitted: true,
        error:
          target.provider === "gemini"
            ? "Gemini's safety filter cut the answer off (it sometimes misfires on Darija and Arabic) — send it again or pick another model"
            : "the answer was cut off before the end",
      };
    }
    return { ok: true, model: answered, finish };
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

/** Signal qui s'abort quand l'un des deux s'abort (délai de chaîne ou annulation visiteur). */
function anySignal(a?: AbortSignal, b?: AbortSignal): AbortSignal {
  const ctl = new AbortController();
  const off = () => ctl.abort();
  if (a?.aborted || b?.aborted) ctl.abort();
  a?.addEventListener("abort", off, { once: true });
  b?.addEventListener("abort", off, { once: true });
  return ctl.signal;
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
    /* a film or a whole page: the big models first, the small fast ones as fallback */
    if (options.strong) targets = strongestFirst(config, targets);
    /* a model left out after testing (retired, paid-only, broken) that an old setting still asks for */
    if (!options.strict && targets.length === 1 && !isOffered(config, targets[0])) {
      const fallback = autoChain(config);
      if (fallback.length) {
        yield { type: "notice", text: `${targets[0].provider}/${targets[0].model} was removed (it does not work on the free plan) — Auto answered instead.` };
        targets = fallback;
      }
    }
  } catch (error) {
    /* a removed provider (the paid ones) or one without a key: Auto answers rather than failing */
    const fallback = error instanceof RouteError && !options.strict ? autoChain(config) : [];
    if (!fallback.length) {
      yield { type: "error", error: error instanceof Error ? error.message : String(error) };
      return;
    }
    yield { type: "notice", text: `${error instanceof Error ? error.message.replace(/[.\s]+$/, "") : "That model is not available"} — Auto answered instead.` };
    targets = fallback;
  }
  if (!targets.length) {
    yield { type: "error", error: "No provider is connected — add a key in the Router dashboard." };
    return;
  }
  if (messages.some((message) => message.images?.length)) {
    const chosen = targets[0];
    const seeing = seeingTargets(config, requested, targets);
    if (seeing.targets.length) {
      targets = seeing.targets;
      if (seeing.swapped && chosen) {
        yield { type: "notice", text: `${chosen.model} cannot see pictures, so a model that can see them answered this message.` };
      }
    } else {
      messages = withoutImages(messages, "picture(s) attached here — no connected model can see pictures, so they were left out");
      yield { type: "notice", text: "No connected model can see pictures, so they were left out — connect Gemini (free) in the Router to send pictures." };
    }
  }
  /* The model router (src/router/policy.ts): the chain is re-ordered by what the critic measured on
     each model in this account's own runs — proven models first, unexplored ones kept in the middle so
     they can earn a grade, failures last. The hand-tested order breaks every tie. */
  const scores = await leaderboard().catch(() => []);
  /* CHAT_GPU_FIRST=1 : the owner's own GPU is a decision, not a candidate — the measured
     leaderboard may rank the cloud fallbacks behind it, never in front of it. */
  const gpuFirst =
    process.env.CHAT_GPU_FIRST === "1" ? targets.find((entry) => entry.provider === "ollama") : undefined;
  if (scores.length) {
    const mode = routeMode();
    const before = targets.slice(0, 3).map((entry) => entry.model).join(" > ");
    targets = orderByScore(targets, scores, mode);
    const after = targets.slice(0, 3).map((entry) => entry.model).join(" > ");
    /* the decision is written to the server log whatever happens: the operator can check it later */
    console.info(`[router] mode=${mode} before=${before} after=${after}`);
    /* and said out loud when the measurement moved something, so a person can disagree with the
       router. A silent re-order would be the same guessing the router replaced. */
    if (after !== before) {
      const head = targets[0];
      const score = scores.find((row) => row.model.toLowerCase() === head?.model.toLowerCase());
      yield {
        type: "notice",
        text: `router (${mode}): ${head?.model ?? "?"} first — ${explain(score, mode)}`,
      };
    }
  }
  if (gpuFirst) targets = [gpuFirst, ...targets.filter((entry) => entry.provider !== "ollama")];
  /* Cooling targets go last rather than away: when everything is cooling, try anyway. */
  let ordered = [...targets.filter((entry) => !coolingInfo(entry)), ...targets.filter((entry) => coolingInfo(entry))];
  /* Prévention plutôt que réparation : le filtre de sécurité de Gemini se
     déclenche régulièrement à tort sur l'arabe/la darija et coupe la réponse
     en plein milieu. En mode Auto, sur un message en écriture arabe, Gemini
     passe donc en fin de chaîne — un autre modèle répond d'abord, Gemini
     reste disponible en secours. Un modèle Gemini choisi explicitement par
     le visiteur n'est pas déplacé. */
  const lastUserText = [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
  if (!options.skipArabicDemotion && /[؀-ۿ]/.test(lastUserText) && ordered.length > 1 && /auto/i.test(requested || "auto")) {
    const others = ordered.filter((entry) => entry.provider !== "gemini");
    const Geminis = ordered.filter((entry) => entry.provider === "gemini");
    if (others.length && Geminis.length) ordered = [...others, ...Geminis];
  }

  let lastError = "";
  const chainStart = Date.now();
  /* the fullest thin answer, kept in case no model writes a good one */
  let spare: { provider: ProviderId; model: string; held: string[]; ms: number } | null = null;
  for (const target of ordered) {
    if (options.signal?.aborted) return;
    /* Garde-temps de chaîne (mode tampon) : la route meurt à 300 s côté
       plateforme. Enchaîner les modèles sans budget, c'est risquer de tout
       perdre sans rien livrer — après 210 s on s'arrête : le plus long
       brouillon conservé (spare) est livré plutôt qu'un écran vide. */
    if (options.buffer && target !== ordered[0] && Date.now() - chainStart > 210_000) break;
    const started = Date.now();
    yield { type: "route", provider: target.provider, model: target.model };
    const sink = { text: "" };
    /* films: the answer is held back so a thin one can be rejected (see below) */
    const held: string[] = [];
    /* Délai dur (mode tampon) : sans lui, un modèle lent qui stream jusqu'au
       mur des 300 s de la plateforme emporte tout — la fonction meurt avant
       de pouvoir livrer le brouillon conservé. À 250 s de chaîne, on abort :
       attempt() rend la main, le spare part, le visiteur reçoit quelque chose. */
    let deadlineCtl: AbortController | undefined;
    let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
    let attemptOptions = options;
    if (options.buffer) {
      deadlineCtl = new AbortController();
      const left = Math.max(1_000, chainStart + 250_000 - Date.now());
      deadlineTimer = setTimeout(() => deadlineCtl!.abort(), left);
      attemptOptions = { ...options, signal: anySignal(options.signal, deadlineCtl.signal) };
    }
    const result = options.buffer
      ? yield* heldBack(attempt(config, target, messages, attemptOptions), sink, held)
      : yield* collected(attempt(config, target, messages, attemptOptions), sink);
    if (deadlineTimer) clearTimeout(deadlineTimer);
    if (result.ok) {
      /* A long page cut off by the model's output limit is finished by asking the same
         model to go on, stitched into the same answer (up to MAX_CONTINUATIONS times). */
      let finish = result.finish;
      let parts = 1;
      /* a film cut off mid-code is continued even when the provider did not say "length"
         (Groq and some others end the stream with "stop" at their own token cap) */
      /* Un bloc de code jamais refermé, OU un arrêt franc sur la limite de tokens du
         fournisseur (finish=length) — prose ou code — déclenche la continuation.
         Avant, la prose sans fence ouverte était coupée en silence. */
      while (
        ((finish === "length" || openFence(sink.text))) &&
        parts <= MAX_CONTINUATIONS &&
        !options.signal?.aborted
      ) {
        let more: { finish?: string | null } | null = null;
        if (options.buffer) {
          const extra = continuation(config, { provider: target.provider, model: result.model }, messages, sink, options);
          for (;;) {
            const next = await extra.next();
            if (next.done) {
              more = next.value;
              break;
            }
            if (next.value.type === "delta") held.push(next.value.text);
            else yield next.value;
          }
        } else {
          more = yield* continuation(config, { provider: target.provider, model: result.model }, messages, sink, options);
        }
        if (!more) break;
        parts++;
        finish = more.finish;
      }
      /* a finished page whose ``` was never closed (common after a continuation) */
      if (openFence(sink.text) && /<\/html>\s*$/i.test(sink.text)) yield { type: "delta", text: "\n```\n" };
      if (parts > 1) yield { type: "notice", text: `Long answer: the model hit its length limit, so it was continued automatically (${parts} parts joined).` };
      /* A small fast model answers a film with a handful of shapes. Rather than hand that over,
         the next model gets a turn — but only while there is time left for another try. */
      const waiting = ordered.slice(ordered.indexOf(target) + 1).length;
      const thin = options.buffer ? thinDocument(sink.text) : false;
      if (thin && waiting && Date.now() - chainStart < 150_000 && !options.signal?.aborted) {
        const length = held.join("").length;
        if (!spare || length > spare.held.join("").length) spare = { provider: target.provider, model: result.model, held, ms: Date.now() - started };
        yield {
          type: "fallback",
          provider: target.provider,
          model: result.model,
          error: "the answer was too thin to be a film (a few shapes, little drawing) — the next model was asked instead",
        };
        continue;
      }
      /* the last model answered thin too, but an earlier one wrote more: give the fuller one */
      if (thin && spare && spare.held.join("").length > held.join("").length) {
        yield {
          type: "notice",
          text: "The models that are free right now all wrote thin films — this is the fullest answer. Press 💎 Make it richer to ask for more detail.",
        };
        for (const piece of spare.held) yield { type: "delta", text: piece };
        yield { type: "done", provider: spare.provider, model: spare.model, ms: spare.ms };
        return;
      }
      for (const piece of held) yield { type: "delta", text: piece };
      yield { type: "done", provider: target.provider, model: result.model, ms: Date.now() - started };
      return;
    }
    if (options.signal?.aborted) return;
    if (result.emitted) {
      /* En mode tampon (films, et maintenant sites/apps), rien n'a encore été
         montré au visiteur : un modèle coupé en pleine réponse (filtre de
         sécurité Gemini qui se déclenche sur l'arabe/la darija, limite de
         sortie…) ne doit pas laisser un site vide — le modèle suivant prend
         le relais comme pour un échec ordinaire. En flux direct, le texte
         est déjà à l'écran : impossible de le reprendre, on le dit. */
      if (options.buffer) {
        lastError = `${getProvider(target.provider)?.name} (${target.model}): ${result.error}`;
        const heldText = held.join("");
        if (heldText.trim() && (!spare || heldText.length > spare.held.join("").length)) {
          spare = { provider: target.provider, model: target.model, held: [...held], ms: Date.now() - started };
        }
        yield { type: "fallback", provider: target.provider, model: target.model, error: result.error };
        continue;
      }
      /* Reprise automatique (flux direct) : le texte déjà affiché ne peut pas
         être repris, mais il peut être CONTINUÉ. Un autre modèle de la chaîne
         repart exactement des derniers caractères (fonction continuation,
         pensée pour les coupures de longueur) au lieu de laisser le visiteur
         devant une demi-réponse et un message d'erreur — cas typique : le
         filtre de sécurité Gemini qui se déclenche sur la darija/l'arabe.
         Le modèle coupé n'est retenté qu'en dernier recours. */
      const remaining = ordered.slice(ordered.indexOf(target) + 1);
      const candidates = [...remaining.slice(0, 2), target];
      const resumeSink = { text: sink.text };
      yield { type: "fallback", provider: target.provider, model: target.model, error: result.error };
      for (const candidate of candidates) {
        if (options.signal?.aborted) return;
        yield {
          type: "notice",
          text: `${getProvider(target.provider)?.name} was cut off mid-answer — continuing automatically with ${candidate.model} from where it stopped.`,
        };
        const resumed = yield* continuation(
          config,
          { provider: candidate.provider, model: candidate.model },
          messages,
          resumeSink,
          options,
        );
        if (resumed) {
          yield { type: "done", provider: candidate.provider, model: candidate.model, ms: Date.now() - started };
          return;
        }
      }
      yield { type: "error", error: `${getProvider(target.provider)?.name} stopped mid-answer: ${result.error}` };
      return;
    }
    lastError = `${getProvider(target.provider)?.name} (${target.model}): ${result.error}`;
    yield { type: "fallback", provider: target.provider, model: target.model, error: result.error };
  }
  /* no model wrote a full film, but one wrote a thin one: hand over the fullest */
  if (spare) {
    yield {
      type: "notice",
      text: "No model finished in time (the strong ones are busy or out of free quota right now). This is the fullest partial answer — send “continue” and I will finish it.",
    };
    for (const piece of spare.held) yield { type: "delta", text: piece };
    yield { type: "done", provider: spare.provider, model: spare.model, ms: spare.ms };
    return;
  }
  yield {
    type: "error",
    error: ordered.length > 1 ? `Every provider in the chain failed. Last one — ${lastError}` : lastError,
  };
}

/* ─────────────── continuing a cut-off answer ─────────────── */

const MAX_CONTINUATIONS = 3;
const CONTINUE_PROMPT =
  "Your previous answer was cut off by the length limit. Continue it EXACTLY from the last character you wrote: " +
  "do not repeat anything, do not start a new code block, do not add any comment or explanation before it — " +
  "the first characters you write are appended directly after these last ones of your answer:\n";

/** Forwards a provider's events and keeps the answer's text. */
async function* collected(source: AsyncGenerator<RouterEvent, Attempt>, sink: { text: string }): AsyncGenerator<RouterEvent, Attempt> {
  for (;;) {
    const next = await source.next();
    if (next.done) return next.value;
    if (next.value.type === "delta") sink.text += next.value.text;
    yield next.value;
  }
}

/* ─────────────── is a film / page answer worth handing over? ─────────────── */

/** A code block that is only a few shapes is a test card, not a film: measured on the code the
    answer contains (lines of code and drawing functions), the same way the page's own
    “Make it richer” button measures it. */
export function thinDocument(text: string): boolean {
  /* a page that was opened and never closed was cut off mid-code: never hand it over */
  if (/```html/i.test(text) && !/```html[\s\S]*?```/i.test(text)) return true;
  const block = /```html\s*\n([\s\S]*?)```/i.exec(text)?.[1] ?? /```\w*\s*\n([\s\S]*?)```/i.exec(text)?.[1];
  if (!block) return false;
  const lines = block.split("\n").filter((line) => line.trim()).length;
  const functions = new Set(block.match(/function\s+\w+/g) ?? []).size;
  return lines < 250 || functions < 8;
}

/** Like collected(), but keeps the answer's text back for the check (other events pass through). */
async function* heldBack(
  source: AsyncGenerator<RouterEvent, Attempt>,
  sink: { text: string },
  held: string[],
): AsyncGenerator<RouterEvent, Attempt> {
  for (;;) {
    const next = await source.next();
    if (next.done) return next.value;
    if (next.value.type === "delta") {
      sink.text += next.value.text;
      held.push(next.value.text);
      continue;
    }
    yield next.value;
  }
}

/** True when the text has a ``` code block that was opened and never closed. */
function openFence(text: string): boolean {
  return ((text.match(/```/g) ?? []).length & 1) === 1;
}

/** The start of a continuation without what the model repeated or re-opened. */
function cleanHead(previous: string, head: string): string | null {
  let text = head.replace(/^\s*```[\w+-]*[^\n]*\n/, "");
  // it started the whole document over: it cannot be stitched
  if (/^\s*<!doctype html|^\s*<html[\s>]/i.test(text) && previous.length > 2000) return null;
  const tail = previous.slice(-400);
  for (let k = Math.min(tail.length, text.length, 300); k >= 12; k--) {
    if (tail.endsWith(text.slice(0, k))) {
      text = text.slice(k);
      break;
    }
  }
  return text;
}

async function* continuation(
  config: RouterConfig,
  target: AutoEntry,
  messages: ChatMessage[],
  sink: { text: string },
  options: ChatOptions,
): AsyncGenerator<RouterEvent, { finish?: string | null } | null> {
  const asked: ChatMessage[] = [
    ...messages,
    { role: "assistant", content: sink.text },
    { role: "user", content: `${CONTINUE_PROMPT}${sink.text.slice(-300)}` },
  ];
  const source = attempt(config, target, asked, options);
  let head: string | null = "";
  for (;;) {
    const next = await source.next();
    if (next.done) {
      if (head !== null && head) {
        const clean = cleanHead(sink.text, head);
        if (clean === null) return null;
        if (clean) {
          sink.text += clean;
          yield { type: "delta", text: clean };
        }
      }
      return next.value.ok ? { finish: next.value.finish } : null;
    }
    const event = next.value;
    if (event.type !== "delta") continue; // its thinking and routing stay out of the joined answer
    if (head === null) {
      sink.text += event.text;
      yield event;
      continue;
    }
    head += event.text;
    if (head.length < 240) continue;
    const clean = cleanHead(sink.text, head);
    if (clean === null) {
      await source.return({ ok: false, emitted: false, error: "restarted" }); // stops its request
      return null;
    }
    head = null;
    if (clean) {
      sink.text += clean;
      yield { type: "delta", text: clean };
    }
  }
}

export interface Completion {
  provider: ProviderId;
  model: string;
  content: string;
  reasoning: string;
  ms: number;
  fallbacks: { provider: ProviderId; model: string; error: string }[];
  /** the model that was asked for, when OpenRouter answered with a backup */
  swappedFrom?: string;
  /** notes the router wanted the person to read — e.g. a re-order decided by measurement */
  notices?: string[];
}

export async function routeChatComplete(
  requested: string,
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<Completion> {
  let content = "";
  let reasoning = "";
  let swappedFrom: string | undefined;
  const fallbacks: Completion["fallbacks"] = [];
  /* Notices used to be dropped here, which is how the model router's decision became invisible in
     the chat: the ordering happened, the person was never told. They are carried back instead. */
  const notices: string[] = [];
  for await (const event of routeChat(requested, messages, options)) {
    if (event.type === "notice") notices.push(event.text);
    else if (event.type === "route") swappedFrom = event.swappedFrom;
    else if (event.type === "delta") content += event.text;
    else if (event.type === "reasoning") reasoning += event.text;
    else if (event.type === "fallback") {
      fallbacks.push({ provider: event.provider, model: event.model, error: event.error });
      reasoning = "";
    } else if (event.type === "done")
      return {
        provider: event.provider,
        model: event.model,
        content,
        reasoning,
        ms: event.ms,
        fallbacks,
        ...(swappedFrom ? { swappedFrom } : {}),
        ...(notices.length ? { notices } : {}),
      };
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

/** What is left of a free allowance, in words — OpenRouter reports free requests per day. */
export async function providerUsage(config: RouterConfig, id: ProviderId): Promise<string | undefined> {
  if (id !== "openrouter") return undefined;
  const { key } = resolveKey(config, id);
  if (!key) return undefined;
  try {
    const response = await fetch("https://openrouter.ai/api/v1/key", {
      headers: { Accept: "application/json", ...authHeaders(key) },
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    if (!response.ok) return undefined;
    const json = (await response.json()) as { data?: { free_model_daily_requests?: { used?: number; limit?: number } } };
    const daily = json.data?.free_model_daily_requests;
    if (typeof daily?.limit !== "number") return undefined;
    return `Free requests today: ${daily.used ?? 0} of ${daily.limit} used (resets at 00:00 UTC).`;
  } catch {
    return undefined;
  }
}

/** Forget cooldowns (after a key changes, so the provider is retried at once). */
export function clearCooldowns(provider?: ProviderId) {
  for (const key of [...cooldowns.keys()]) if (!provider || key.startsWith(`${provider}/`)) cooldowns.delete(key);
}
