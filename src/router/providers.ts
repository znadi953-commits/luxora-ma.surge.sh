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
  | "ovh"
  | "llm7"
  | "ollama"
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
  /** A keyless provider that still wants some credential in the header (LLM7 reads it, does not check it). */
  placeholderKey?: string;
  /** Tested and cannot take pictures (or only over a public URL, not the inline data URLs we send). */
  cantSee?: boolean;
  /** Environment variables that may already hold a key (first non-empty wins). */
  envKeys: string[];
  tier: ProviderTier;
  /** Where to create a key. */
  keyUrl?: string;
  /** One line for the dashboard. */
  note: string;
  /** Default model candidates, best first; the first one the provider lists wins. */
  preferred: string[];
  /** Models tested on the free plan and known to answer well. When the provider still lists
      some of them, the pickers and Auto offer only these (models that are paid-only, retired,
      broken or too weak are left out). Empty or missing: every listed chat model is offered. */
  verified?: string[];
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
    note: "Works with no key (GPT-OSS). Answers one request at a time per server, so it closes the Auto chain as the last backup.",
    preferred: ["openai"],
    verified: ["openai"],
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
    note: "Free tier with a Google AI Studio key — Flash answers about 20 times a day per model, Flash-Lite more; Pro, Omni and image models need billing, so they are not offered.",
    /* Tested 2026-10-24 on the free tier. Left out: the 2.5 family (“no longer available
       to new users”), Pro / 4-argon / Omni (no free quota), 3.7 / 3.8 / flash-latest (503
       “high demand” or no answer within 45 s), Gemma (internal errors, thinking text). */
    preferred: ["gemini-3.5-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"],
    verified: ["gemini-3.5-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"],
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
    /* allam-2-7b answers, but with nonsense in Darija — left out */
    verified: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
    keep: (id) => !NOT_CHAT.test(id) && !/playai|orpheus|prompt-guard|safeguard/i.test(id),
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
    note: "Free key; only free models tested to answer well are offered (Nemotron Ultra, Laguna, Flint, dots). 50 requests a day, 20 a minute; a busy model hands over to another tested free one.",
    /* Tested 2026-10-24. Left out: openrouter/free (it can pick a safety classifier that
       answers “User Safety: safe”), Nemotron Lightning and North Mini Code (wrong
       answers), LFM 2.6B (too small), the safety and harness-only models, and the ones that
       were down or busy at their only host (Nemotron Super 120B, Nano Omni, Xing, Laguna XS). */
    preferred: [
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "poolside/laguna-s-2.1:free",
      "recursive/flint-v1.0:free",
      "dots-studio/dots-3-note-preview:free",
    ],
    verified: [
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "poolside/laguna-s-2.1:free",
      "recursive/flint-v1.0:free",
      "dots-studio/dots-3-note-preview:free",
    ],
    /* Inkling's free tier answers only inside OpenRouter's listed coding apps (403 "agentic harnesses") */
    keep: (id) => id.endsWith(":free") && !NOT_CHAT.test(id) && !/safety|inkling/i.test(id),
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
    id: "ovh",
    name: "OVHcloud AI Endpoints",
    baseUrl: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
    envKeys: ["OVH_AI_ENDPOINTS_ACCESS_TOKEN", "OVH_AI_TOKEN"],
    tier: "keyless",
    keyUrl: "https://endpoints.ai.cloud.ovh.net",
    authHint:
      "OVHcloud refused the token. Create a new one at endpoints.ai.cloud.ovh.net (Public Cloud → AI Endpoints → API tokens), or remove it — the models answer with no token at all, just with a smaller allowance.",
    cantSee: true,
    note: "Answers with no key at all (found through awesome-freellm-apis): Llama 3.3 70B and Mistral Small, both tested here, and Qwen3.5 which writes its answer in the reasoning field (the router now reads that too). The anonymous allowance is small — about 2 requests a minute — so it sits late in the Auto chain, just before Pollinations; a free OVH token lifts the limit.",
    preferred: ["Meta-Llama-3_3-70B-Instruct", "Mistral-Small-3.2-24B-Instruct-2506", "Qwen3.5-397B-A17B"],
    /* Tested 2026-10-25 with no key. Left out: gpt-oss-120b and Qwen3.8-27B (no tool call within
       20–36 s), Qwen2.5-VL (refuses our inline images), the embeddings, the TTS voices,
       Whisper, Stable Diffusion and the safety guards. */
    verified: ["Meta-Llama-3_3-70B-Instruct", "Mistral-Small-3.2-24B-Instruct-2506", "Qwen3.5-397B-A17B"],
    keep: (id) => !NOT_CHAT.test(id) && !/embedding|^bge-|whisper|nvr-tts|stable-diffusion|guard|-vl-/i.test(id),
    fallbackModels: ["Meta-Llama-3_3-70B-Instruct", "Mistral-Small-3.2-24B-Instruct-2506"],
  },
  {
    id: "llm7",
    name: "LLM7.io",
    baseUrl: "https://api.llm7.io/v1",
    envKeys: ["LLM7_TOKEN", "LLM7_API_KEY"],
    tier: "keyless",
    keyUrl: "https://token.llm7.io",
    authHint:
      "LLM7.io refused the token. Get a free one at token.llm7.io, or remove it — the models answer with a placeholder alone, just with a smaller daily allowance.",
    placeholderKey: "unused",
    cantSee: true,
    note: "No key needed (found through awesome-freellm-apis; any placeholder is enough). GPT-OSS 20B and Nemotron 3 Nano 30B are the two tested to answer here — the rest of its 67 names are mirrors of other providers' paid models. Each model has a small daily allowance, and a free token from token.llm7.io raises it.",
    preferred: ["gpt-oss:20b", "nemotron-3-nano:30b"],
    /* Tested 2026-10-25: gpt-oss:20b answers fast and streams; nemotron-3-nano:30b also makes
       tool calls. Left out: minimax-m2.7 (leaks its raw analysis, 23 s), the Claude/GPT/Gemini
       mirror names and the image, video and whisper entries. */
    verified: ["gpt-oss:20b", "nemotron-3-nano:30b"],
    keep: (id) => !NOT_CHAT.test(id) && !/image|kling|seedance|whisper|voxtral|anthropic\/|claude|gpt-5|gpt-6|gemini|grok/i.test(id),
    fallbackModels: ["gpt-oss:20b", "nemotron-3-nano:30b"],
  },
  {
    id: "ollama",
    name: "Ollama (your own machine)",
    /* Where the server runs: OLLAMA_BASE_URL, or the dashboard field, or the default port. Ollama
       serves the same OpenAI dialect on /v1, so nothing else here had to change. */
    baseUrl: "",
    envKeys: ["OLLAMA_BASE_URL", "OLLAMA_HOST"],
    tier: "keyless",
    note: "Ollama (MIT, github.com/ollama/ollama) runs the models on hardware you already own — no key, no bill, and the text never leaves your machine. Set OLLAMA_BASE_URL (for example http://127.0.0.1:11434/v1) and every model you have pulled appears here; `ollama pull gpt-oss:20b` is a good first one. A deployed site cannot reach your localhost, so this provider is for self-hosting and for the local console.",
    preferred: ["gpt-oss:20b", "qwen3", "llama3.2", "deepseek-r1", "gemma3", "phi4", "mistral"],
    keep: (id) => !NOT_CHAT.test(id) && !/embed|bge|minilm/i.test(id),
    fallbackModels: ["gpt-oss:20b", "qwen3", "llama3.2"],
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
  /* keyless, no account at all: both are late because their anonymous allowances are small */
  "ovh",
  "llm7",
  "pollinations",
  /* self-hosted: free and private, but only reachable when it runs on the same machine or a
     tunnel — last, because a deployed site usually cannot open it at all */
  "ollama",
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
