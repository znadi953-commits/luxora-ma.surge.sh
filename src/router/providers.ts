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
  | "github"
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
    note: "Free key, very fast open models (GPT-OSS, Llama, Kimi, Qwen) with per-minute limits.",
    preferred: ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "moonshotai/kimi-k2-instruct", "qwen/qwen3-32b"],
    keep: (id) => !NOT_CHAT.test(id) && !/playai|orpheus|prompt-guard/i.test(id),
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    envKeys: ["OPENROUTER_API_KEY"],
    tier: "free",
    keyUrl: "https://openrouter.ai/keys",
    note: "Free key; only the “:free” models are listed (Nemotron, Gemma 4, Inkling…), ~50 requests a day.",
    preferred: [
      "nvidia/nemotron-3-super-120b-a12b:free",
      "google/gemma-4-31b-it:free",
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "thinkingmachines/inkling:free",
      "deepseek/deepseek-chat-v3.1:free",
      "openai/gpt-oss-120b:free",
    ],
    keep: (id) => id.endsWith(":free"),
  },
  {
    id: "cerebras",
    name: "Cerebras",
    baseUrl: "https://api.cerebras.ai/v1",
    envKeys: ["CEREBRAS_API_KEY"],
    tier: "free",
    keyUrl: "https://cloud.cerebras.ai",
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
    id: "github",
    name: "GitHub Models",
    baseUrl: "https://models.github.ai/inference",
    modelsUrl: "https://models.github.ai/catalog/models",
    envKeys: ["GITHUB_MODELS_TOKEN"],
    tier: "free",
    keyUrl: "https://github.com/settings/personal-access-tokens/new",
    note: "Free with a GitHub token that has the “Models: read” permission (GPT-4.1, Llama, DeepSeek…), daily limits.",
    preferred: ["openai/gpt-4.1-mini", "openai/gpt-4.1", "deepseek/deepseek-v3-0324", "meta/llama-3.3-70b-instruct"],
    keep: (id) => !NOT_CHAT.test(id),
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
  "github",
  "custom",
  "deepseek",
  "together",
  "openai",
  "anthropic",
  "xai",
  "pollinations",
];
