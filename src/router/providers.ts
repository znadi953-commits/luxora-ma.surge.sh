/* AI Router — provider registry.

   A small, serverless take on OmniRoute (github.com/cheaper-inference/OmniRoute,
   MIT): one place to plug in many AI providers, one "Auto" model that falls
   through them when one is rate limited, and an OpenAI-compatible endpoint.
   Every provider below speaks the OpenAI chat-completions dialect, so one
   adapter covers them all; the entries only carry where to call, which
   environment variable may already hold a key, and which models to prefer. */

export type ProviderId =
  | "pollinations"
  | "gemini"
  | "groq"
  | "openrouter"
  | "cerebras"
  | "mistral"
  | "nvidia"
  | "sambanova"
  | "together"
  | "deepseek"
  | "openai"
  | "anthropic"
  | "xai"
  | "custom";

export type ProviderTier = "keyless" | "free" | "paid";

export interface ProviderDef {
  id: ProviderId;
  name: string;
  /** OpenAI-compatible base URL (no trailing slash). Custom takes it from the dashboard. */
  baseUrl: string;
  /** Full chat URL when it is not `${baseUrl}/chat/completions`. */
  chatUrl?: string;
  /** Full model-list URL when it is not `${baseUrl}/models`. */
  modelsUrl?: string;
  /** Environment variables that may already hold a key (first non-empty wins). */
  envKeys: string[];
  tier: ProviderTier;
  /** Where to create a key. */
  keyUrl?: string;
  /** One line for the dashboard. */
  note: string;
  /** Default model candidates, best first; the first one the provider lists wins. */
  preferred: string[];
  /** Keeps chat models when the provider lists everything it serves. */
  keep?: (id: string) => boolean;
  /** Used when the model list cannot be fetched. */
  fallbackModels?: string[];
  /** Models that work but that the provider's /models listing leaves out. */
  alwaysModels?: string[];
  /** Shown when the account has no credit (HTTP 402 and the like). */
  billingHint?: string;
  /** How this provider's keys begin — shown in the key box, and used to catch keys pasted in the wrong card. */
  keyPrefixes?: string[];
  /** Refuse keys that do not start with one of keyPrefixes (formats that have been stable for years). */
  strictPrefix?: boolean;
  /** Shown when the provider refuses the key (HTTP 401/403). */
  authHint?: string;
  /** Shown when a request is too big for the free plan (HTTP 413, tokens-per-minute limits). */
  limitHint?: string;
  /** Extra headers for the model list (Anthropic wants its own). */
  modelHeaders?: (key: string) => Record<string, string>;
}

const NOT_CHAT = /(embed|rerank|moderation|whisper|transcri|tts|speech|audio|realtime|image|imagen|vision-only|guard|ocr|dall-e|sora|veo|robotics|computer-use|nano-banana|live|search-preview|babbage|davinci)/i;

export const PROVIDERS: ProviderDef[] = [
  {
    id: "pollinations",
    name: "Pollinations",
    baseUrl: "https://text.pollinations.ai",
    chatUrl: "https://text.pollinations.ai/openai",
    modelsUrl: "https://text.pollinations.ai/models",
    envKeys: ["POLLINATIONS_TOKEN"],
    tier: "keyless",
    keyUrl: "https://auth.pollinations.ai",
    note: "Works with no key (GPT-OSS). Slow-ish and rate limited per server, so it closes the Auto chain.",
    preferred: ["openai", "openai-fast"],
    fallbackModels: ["openai"],
    alwaysModels: ["openai"],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    envKeys: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
    tier: "free",
    keyUrl: "https://aistudio.google.com/apikey",
    keyPrefixes: ["AIza", "AQ."],
    authHint: "Google refused the key — create a new one at aistudio.google.com/apikey.",
    note: "Free tier with a Google AI Studio key — Flash and Flash-Lite answer for free; Pro models need billing.",
    preferred: ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-2.5-flash"],
    keep: (id) => /gemini/i.test(id) && !NOT_CHAT.test(id),
    fallbackModels: ["gemini-3.5-flash", "gemini-3.5-flash-lite"],
  },
  {
    id: "groq",
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    envKeys: ["GROQ_API_KEY"],
    tier: "free",
    keyUrl: "https://console.groq.com/keys",
    keyPrefixes: ["gsk_"],
    strictPrefix: true,
    authHint: "Groq refused the key — create a new one at console.groq.com/keys (it starts with gsk_).",
    limitHint:
      "Groq's free plan allows only a few thousand tokens a minute per model, so very long pages or chats do not fit — wait a minute, start a new chat, or let Auto use another provider.",
    note: "Free key, very fast open models (GPT-OSS, Qwen) with per-minute limits — best for short answers.",
    preferred: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"],
    keep: (id) => !NOT_CHAT.test(id) && !/playai|orpheus|prompt-guard/i.test(id),
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    envKeys: ["OPENROUTER_API_KEY"],
    tier: "free",
    keyUrl: "https://openrouter.ai/keys",
    keyPrefixes: ["sk-or-"],
    strictPrefix: true,
    authHint:
      "OpenRouter refused the key. Create one at openrouter.ai/keys — it starts with sk-or-v1-. (The sk-ohf- keys made on this page are for other apps; they do not work as provider keys.)",
    note: "Free key; only free models that are up right now are listed (Nemotron, Laguna, Gemma 4…). 50 requests a day, 20 a minute; a busy model is swapped for another free one.",
    preferred: [
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "poolside/laguna-s-2.1:free",
      "google/gemma-4-31b-it:free",
      "nvidia/nemotron-3.5-super-vl:free",
      "nvidia/nemotron-3-super-120b-a12b:free",
      // OpenRouter's own router: any free model that can answer
      "openrouter/free",
    ],
    /* Inkling's free tier answers only inside OpenRouter's listed coding apps (403 "agentic harnesses") */
    keep: (id) =>
      (id === "openrouter/free" || id.endsWith(":free")) && !NOT_CHAT.test(id) && !/safety|inkling/i.test(id),
  },
  {
    id: "cerebras",
    name: "Cerebras",
    baseUrl: "https://api.cerebras.ai/v1",
    envKeys: ["CEREBRAS_API_KEY"],
    tier: "free",
    keyUrl: "https://cloud.cerebras.ai",
    keyPrefixes: ["csk-"],
    strictPrefix: true,
    note: "Free key with a generous daily token allowance; extremely fast.",
    preferred: ["gpt-oss-120b", "qwen-3-235b-a22b-instruct-2507", "llama-3.3-70b", "llama3.1-8b"],
  },
  {
    id: "mistral",
    name: "Mistral",
    baseUrl: "https://api.mistral.ai/v1",
    envKeys: ["MISTRAL_API_KEY"],
    tier: "free",
    keyUrl: "https://console.mistral.ai/api-keys",
    note: "Free “Experiment” plan key (phone verification); good at French.",
    preferred: ["mistral-medium-latest", "mistral-small-latest", "magistral-small-latest", "open-mistral-nemo"],
    keep: (id) => !NOT_CHAT.test(id),
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    envKeys: ["NVIDIA_API_KEY"],
    tier: "free",
    keyUrl: "https://build.nvidia.com/settings/api-keys",
    keyPrefixes: ["nvapi-"],
    strictPrefix: true,
    authHint:
      "NVIDIA answers “403 Authorization failed” when the key lacks the “Public API Endpoints” permission (very common for new accounts). Create a new key at build.nvidia.com/settings/api-keys with “Public API Endpoints” ticked, from an account with a verified phone number. If every model still says 403, NVIDIA must enable it for your account (ask on forums.developer.nvidia.com).",
    note: "Free developer key; big open models — DeepSeek V4.1 Flash, Kimi K2.6, GLM 5.3, Nemotron — at ~40 requests a minute.",
    preferred: [
      "deepseek-ai/deepseek-v4.1-flash",
      "moonshotai/kimi-k2.6",
      "z-ai/glm-5.3",
      "nvidia/nemotron-3-ultra-550b-a55b",
      "minimaxai/minimax-m3.1-flash",
      "openai/gpt-oss-20b",
    ],
    keep: (id) => !NOT_CHAT.test(id) && !/nemoretriever|nv-embed|parakeet|canary|fastpitch|kosmos|vila|neva|deplot|paligemma|clip/i.test(id),
  },
  {
    id: "sambanova",
    name: "SambaNova",
    baseUrl: "https://api.sambanova.ai/v1",
    envKeys: ["SAMBANOVA_API_KEY"],
    tier: "free",
    keyUrl: "https://cloud.sambanova.ai/apis",
    note: "Free key with rate limits; DeepSeek V3.2, gpt-oss and Llama at high speed.",
    preferred: ["DeepSeek-V3.2", "DeepSeek-V3.1", "gpt-oss-120b", "Meta-Llama-3.3-70B-Instruct", "MiniMax-M3.1-Flash"],
    keep: (id) => !NOT_CHAT.test(id),
  },
  {
    id: "together",
    name: "Together AI",
    baseUrl: "https://api.together.xyz/v1",
    envKeys: ["TOGETHER_API_KEY"],
    tier: "paid",
    keyUrl: "https://api.together.ai/settings/api-keys",
    note: "Pay-as-you-go; a few “-Free” models when available.",
    preferred: ["meta-llama/Llama-3.3-70B-Instruct-Turbo-Free", "deepseek-ai/DeepSeek-V3", "meta-llama/Llama-3.3-70B-Instruct-Turbo"],
    keep: (id) => !NOT_CHAT.test(id) && !/flux|stable-diffusion|schnell/i.test(id),
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    envKeys: ["DEEPSEEK_API_KEY"],
    tier: "paid",
    keyUrl: "https://platform.deepseek.com/api_keys",
    keyPrefixes: ["sk-"],
    note: "Paid: prepaid balance (top up from $2). With an empty balance it answers “402 Insufficient Balance”. DeepSeek for free: NVIDIA NIM or SambaNova.",
    preferred: ["deepseek-flash", "deepseek-chat", "deepseek-pro", "deepseek-reasoner"],
    fallbackModels: ["deepseek-flash", "deepseek-chat"],
    billingHint:
      "Your DeepSeek balance is empty — the DeepSeek API is prepaid. Top up (from $2) at platform.deepseek.com, or use DeepSeek for free with an NVIDIA NIM key (deepseek-v4.1-flash) or a SambaNova key (DeepSeek-V3.2).",
  },
  {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    envKeys: ["OPENAI_API_KEY"],
    tier: "paid",
    keyUrl: "https://platform.openai.com/api-keys",
    keyPrefixes: ["sk-"],
    note: "Pay-as-you-go GPT models.",
    preferred: ["gpt-5-mini", "gpt-4.1-mini", "gpt-4o-mini"],
    keep: (id) => /^(gpt|o\d|chatgpt)/i.test(id) && !NOT_CHAT.test(id),
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    baseUrl: "https://api.anthropic.com/v1",
    envKeys: ["ANTHROPIC_API_KEY"],
    tier: "paid",
    keyUrl: "https://console.anthropic.com/settings/keys",
    keyPrefixes: ["sk-ant-"],
    strictPrefix: true,
    note: "Pay-as-you-go Claude through Anthropic's OpenAI-compatible endpoint.",
    preferred: ["claude-sonnet-4-5", "claude-haiku-4-5"],
    modelHeaders: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
  },
  {
    id: "xai",
    name: "xAI Grok",
    baseUrl: "https://api.x.ai/v1",
    envKeys: ["XAI_API_KEY"],
    tier: "paid",
    keyUrl: "https://console.x.ai",
    keyPrefixes: ["xai-"],
    strictPrefix: true,
    note: "Pay-as-you-go Grok models.",
    preferred: ["grok-4-fast", "grok-3-mini"],
    keep: (id) => !NOT_CHAT.test(id),
  },
  {
    id: "custom",
    name: "Custom endpoint",
    baseUrl: "",
    envKeys: ["CUSTOM_OPENAI_API_KEY"],
    tier: "free",
    note: "Any OpenAI-compatible server — for example a full OmniRoute you run yourself (…/v1).",
    preferred: [],
  },
];

export const PROVIDER_IDS = PROVIDERS.map((provider) => provider.id);

export function getProvider(id: string): ProviderDef | undefined {
  return PROVIDERS.find((provider) => provider.id === id);
}

/** Order the default Auto chain tries connected providers in: free and fast first, keyless last. */
export const AUTO_PRIORITY: ProviderId[] = [
  "gemini",
  "groq",
  "cerebras",
  "openrouter",
  "mistral",
  "sambanova",
  "nvidia",
  "custom",
  "deepseek",
  "together",
  "openai",
  "anthropic",
  "xai",
  "pollinations",
];

/* ─────────────── pasted keys ─────────────── */

/** The router's own endpoint keys (see config.ts newApiKey) — never valid at a provider. */
export const OWN_KEY_PREFIX = "sk-ohf-";

/** Cleans what people paste: quotes, "Bearer ", "NAME=" and stray spaces or line breaks. */
export function cleanPastedKey(value: string): string {
  let key = value.trim().replace(/^["'`]+|["'`]+$/g, "");
  key = key.replace(/^[A-Z][A-Z0-9_]*\s*=\s*/, ""); // OPENROUTER_API_KEY=sk-or-…
  key = key.replace(/^bearer\s+/i, "");
  return key.replace(/\s+/g, "").replace(/^["'`]+|["'`]+$/g, "");
}

const article = (name: string) => (/^([AEIOU]|x[A-Z]|NVIDIA)/.test(name) ? "an" : "a");

/** Why a key cannot belong to this provider, or null when it may. */
export function keyProblem(id: ProviderId, key: string): string | null {
  const provider = getProvider(id);
  if (!provider || !key || id === "custom") return null; // a custom server may take any key
  if (key.startsWith(OWN_KEY_PREFIX)) {
    return `This is one of this router's own API keys (sk-ohf-…, for other apps to use your router) — it cannot work for ${provider.name}. Create ${article(provider.name)} ${provider.name} key${provider.keyUrl ? ` at ${provider.keyUrl.replace(/^https?:\/\//, "")}` : ""} and paste that.`;
  }
  /* The longest matching prefix names the key's real owner (sk-or- beats sk-). */
  let best = 0;
  let owners: ProviderDef[] = [];
  for (const candidate of PROVIDERS) {
    for (const prefix of candidate.keyPrefixes ?? []) {
      if (!key.startsWith(prefix) || prefix.length < best) continue;
      if (prefix.length > best) owners = [];
      best = prefix.length;
      if (!owners.includes(candidate)) owners.push(candidate);
    }
  }
  if (owners.length && !owners.includes(provider)) {
    const owner = owners[0];
    return `This looks like ${article(owner.name)} ${owner.name} key — paste it in the ${owner.name} card. ${provider.name} keys${provider.keyPrefixes?.length ? ` start with ${provider.keyPrefixes.join(" or ")}` : " come from its own site"}.`;
  }
  if (provider.strictPrefix && provider.keyPrefixes?.length && !provider.keyPrefixes.some((prefix) => key.startsWith(prefix))) {
    return `That does not look like ${article(provider.name)} ${provider.name} key — they start with ${provider.keyPrefixes.join(" or ")}. Create one${provider.keyUrl ? ` at ${provider.keyUrl.replace(/^https?:\/\//, "")}` : ""}.`;
  }
  return null;
}
