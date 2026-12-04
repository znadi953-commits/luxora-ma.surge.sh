/* AI Router — provider registry.

   A small, serverless take on OmniRoute (github.com/cheaper-inference/OmniRoute,
   MIT): one place to plug in many AI providers, one "Auto" model that falls
   through them when one is rate limited, and an OpenAI-compatible endpoint.
   Every provider below speaks the OpenAI chat-completions dialect, so one
   adapter covers them all; the entries only carry where to call, which
   environment variable may already hold a key, and which models to prefer. */

export type ProviderId =
  | "anthropic"
  | "openai"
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
  | "aihorde"
  | "ollama"
  | "zen"
  | "kilo"
  | "modelscope"
  | "ollama-cloud"
  | "cohere"
  | "zai"
  | "siliconflow"
  | "agnes"
  | "aion"
  | "gonka"
  | "chutes"
  | "xai"
  | "deepseek"
  | "cloudflare"
  | "vllm"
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
  /** Extra headers for chat calls when Bearer is not the provider's dialect (Anthropic: x-api-key). */
  chatHeaders?: (key: string) => Record<string, string>;
}

const NOT_CHAT = /(embed|rerank|moderation|whisper|transcri|tts|speech|audio|realtime|image|imagen|vision-only|guard|ocr|dall-e|sora|veo|robotics|computer-use|nano-banana|live|search-preview|babbage|davinci)/i;

export const PROVIDERS: ProviderDef[] = [
  {
    id: "anthropic",
    name: "Anthropic Claude",
    /* Anthropic's OpenAI-compatible door: /v1/chat/completions and /v1/models,
       authenticated with x-api-key (not Bearer). */
    baseUrl: "https://api.anthropic.com/v1",
    envKeys: ["ANTHROPIC_API_KEY"],
    tier: "paid",
    keyUrl: "https://console.anthropic.com/settings/keys",
    keyPrefixes: ["sk-ant-"],
    strictPrefix: true,
    authHint: "Anthropic refused the key — create a new one at console.anthropic.com/settings/keys (it starts with sk-ant-).",
    billingHint: "The Anthropic account has no credit: add some at console.anthropic.com/settings/billing and the same key starts working.",
    note: "Paid key: Claude direct — Fable 5.2 (1M context), Opus 5.5, Sonnet 5.5 (updates nov. 2026). Not part of Auto — pick it by name (anthropic/claude-fable-5-2).",
    modelHeaders: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
    chatHeaders: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
    preferred: ["claude-fable-5-2", "claude-opus-5-5", "claude-sonnet-5-5", "claude-opus-5", "claude-sonnet-5"],
    keep: (id) => /^claude/i.test(id) && !NOT_CHAT.test(id),
    fallbackModels: ["claude-fable-5-2", "claude-opus-5-5", "claude-sonnet-5-5"],
  },
  {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    envKeys: ["OPENAI_API_KEY"],
    tier: "paid",
    keyUrl: "https://platform.openai.com/api-keys",
    keyPrefixes: ["sk-"],
    strictPrefix: true,
    authHint: "OpenAI refused the key — create a new one at platform.openai.com/api-keys (it starts with sk-).",
    billingHint:
      "The OpenAI account has no credit on it: every paid call answers 429 credit_balance_exhausted. Add credit at platform.openai.com/settings/organization/billing and the same key starts working — nothing else has to change.",
    /* Deliberately NOT in AUTO_PRIORITY: Auto is the free chain, and a chain that spends the
       owner's money without being asked is not a chain anyone should trust. Chosen by name:
       openai/gpt-5.4, openai/gpt-4o … */
    note: "Paid key: GPT-5.x / GPT-4.1 / GPT-4o for text, plus image, Whisper and voices. Not part of Auto — pick it by name (openai/gpt-5.4). The key on this deployment authenticates and lists 128 models, but the account has no credit, so every paid call is a 429.",
    preferred: ["gpt-5.4", "gpt-5.2", "gpt-5.1", "gpt-4.1", "gpt-4o"],
    /* nothing is listed as "verified" on purpose: no call has ever been paid for on this key, so
       there is nothing to verify. The first model that answers after a credit is added wins by
       order, not by folklore. */
    keep: (id) => !NOT_CHAT.test(id),
    fallbackModels: ["gpt-4.1", "gpt-4o-mini"],
  },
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
    envKeys: ["OLLAMA_API_KEY"],
    tier: "keyless",
    note: "Ollama (MIT, github.com/ollama/ollama) — or any OpenAI-compatible server (vLLM, SGLang) — runs the models on hardware you already own: no per-token bill, and the text never leaves your machine. Set OLLAMA_BASE_URL to the server's /v1 address (local: http://127.0.0.1:11434/v1; a fixed GPU server: its stable public URL, never a temporary tunnel) and OLLAMA_API_KEY when the server demands one. Set CHAT_GPU_FIRST=1 to make the chat prefer this own GPU before every cloud provider. A deployed site cannot reach your localhost, so a public deployment needs the GPU at a stable, key-protected URL.",
    preferred: ["gpt-oss:20b", "qwen3", "llama3.2", "deepseek-r1", "gemma3", "phi4", "mistral"],
    keep: (id) => !NOT_CHAT.test(id) && !/embed|bge|minilm/i.test(id),
    fallbackModels: ["gpt-oss:20b", "qwen3", "llama3.2"],
  },
  {
    id: "aihorde",
    name: "AI Horde (volunteers)",
    /* The endpoint surfaced by tashfeenahmed/freellmapi (MIT): a community-powered, OpenAI-
       compatible queue. Anonymous access needs no key at all — the sentinel below is the documented
       one and only lowers your place in the queue. It is LAST in the chain on purpose: a request
       waits for whatever volunteers are online. */
    baseUrl: "https://oai.aihorde.net/v1",
    envKeys: ["AIHORDE_KEY"],
    tier: "keyless",
    placeholderKey: "0000000000",
    cantSee: true,
    keyUrl: "https://aihorde.net/register",
    note:
      "Free and keyless: community volunteers run the models, so an anonymous request just waits longer. Tested 2026-10-27 — Gemma 4 31B answered in 5 s, but it sometimes writes its thinking before the answer and it is slow at busy hours. Kept as the last resort, never the first choice. A free key from aihorde.net raises your priority.",
    preferred: ["google/gemma-4-31b", "aphrodite/TheDrummer/Behemoth-128B-v3-NVFP4"],
    verified: ["google/gemma-4-31b"],
    keep: (id) => !NOT_CHAT.test(id) && !/uncensored|heretic|roleplay|270m|debug|-vl|embed/i.test(id),
    fallbackModels: ["google/gemma-4-31b"],
  },
  /* ── From open-free-llm-api/awesome-freellm-apis (301+ free models, 22 providers,
        refreshed daily). Endpoints re-verified live from here on 2026-11-14: /models
        answered (200, or 401 without a key). Every one needs its own free key — paste
        it in this dashboard or set the env var; the provider joins Auto only then. ── */
  {
    id: "zen",
    name: "OpenCode Zen",
    baseUrl: "https://opencode.ai/zen/v1",
    envKeys: ["ZEN_API_KEY", "OPENCODE_ZEN_API_KEY"],
    tier: "free",
    keyUrl: "https://opencode.ai/auth",
    note: "Free-key gateway (register at opencode.ai/auth). Only its *-free models and big-pickle are offered; without a key the free pool answers “Free usage limit reached” (checked 2026-11-14), so a key is what unlocks it.",
    preferred: ["deepseek-v4.1-flash-free", "glm-5.3-flash-free", "mimo-v2.6-flash-free", "big-pickle"],
    keep: (id) => id.endsWith("-free") || id === "big-pickle",
    fallbackModels: ["deepseek-v4.1-flash-free", "big-pickle"],
  },
  {
    id: "kilo",
    name: "Kilo Code",
    baseUrl: "https://api.kilo.ai/gateway",
    modelsUrl: "https://api.kilo.ai/gateway/models",
    envKeys: ["KILO_API_KEY", "KILOCODE_API_KEY"],
    tier: "free",
    keyUrl: "https://app.kilo.ai/profile",
    note: "Kilo Code's gateway: the :free models (Nemotron Ultra, North Mini Code…) at ~200 requests/hour with a free account key. Paid models stay out — only :free ids are offered.",
    preferred: ["nvidia/nemotron-3-ultra-550b-a55b:free", "cohere/north-mini-code:free"],
    keep: (id) => id.endsWith(":free") && !NOT_CHAT.test(id),
    fallbackModels: ["nvidia/nemotron-3-ultra-550b-a55b:free"],
  },
  {
    id: "modelscope",
    name: "ModelScope",
    baseUrl: "https://api-inference.modelscope.cn/v1",
    envKeys: ["MODELSCOPE_API_KEY", "MODELSCOPE_TOKEN"],
    tier: "free",
    keyUrl: "https://modelscope.cn/my/myaccesstoken",
    note: "Alibaba's ModelScope inference API (free token after registration): DeepSeek V4 Flash, MiniMax M1, LongCat and 30+ more open models. The /models list is public; chat needs the token.",
    preferred: ["deepseek-ai/DeepSeek-V4-Flash-0731", "MiniMax/MiniMax-M1-80k", "meituan-longcat/LongCat-Flash-Lite"],
    keep: (id) => !NOT_CHAT.test(id),
  },
  {
    id: "ollama-cloud",
    name: "Ollama Cloud",
    baseUrl: "https://ollama.com/v1",
    envKeys: ["OLLAMA_CLOUD_API_KEY"],
    tier: "free",
    keyUrl: "https://ollama.com/settings/keys",
    note: "Ollama's hosted cloud (not your machine): gpt-oss:120b, Nemotron Ultra, MiniMax M3 behind a free ollama.com key, with session/weekly limits. One concurrent request on the free plan.",
    preferred: ["gpt-oss:120b", "nemotron-3-ultra", "minimax-m3"],
    keep: (id) => !NOT_CHAT.test(id) && !/embed|bge|minilm/i.test(id),
    fallbackModels: ["gpt-oss:120b"],
  },
  {
    id: "cohere",
    name: "Cohere",
    baseUrl: "https://api.cohere.ai/compatibility/v1",
    modelsUrl: "https://api.cohere.ai/compatibility/v1/models",
    envKeys: ["COHERE_API_KEY"],
    tier: "free",
    keyUrl: "https://dashboard.cohere.com/api-keys",
    note: "Cohere's OpenAI-compatible endpoint: Command A (111B/218B) and Command R with a free trial key (~20 requests/minute). Multilingual, strong in French and Arabic.",
    preferred: ["command-a-111b", "command-a-218b", "command-r"],
    keep: (id) => !NOT_CHAT.test(id),
  },
  {
    id: "zai",
    name: "Z AI (Zhipu)",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    envKeys: ["ZAI_API_KEY", "ZHIPU_API_KEY", "BIGMODEL_API_KEY"],
    tier: "free",
    keyUrl: "https://open.bigmodel.cn/usercenter/apikeys",
    note: "Zhipu AI's GLM line: GLM-4.5-Air and the free GLM Flash models (one concurrent request on the free plan). Free key from open.bigmodel.cn.",
    preferred: ["glm-4.5-air", "glm-4.7", "glm-4.5"],
    keep: (id) => !NOT_CHAT.test(id),
  },
  {
    id: "siliconflow",
    name: "SiliconFlow",
    baseUrl: "https://api.siliconflow.cn/v1",
    envKeys: ["SILICONFLOW_API_KEY"],
    tier: "free",
    keyUrl: "https://cloud.siliconflow.cn/account/ak",
    note: "SiliconFlow's hosted open models with a free key (a small free-model pool, the rest is pay-as-you-go — the picker offers what the account lists).",
    preferred: ["tencent/Hunyuan-MT-7B"],
    keep: (id) => !NOT_CHAT.test(id),
  },
  {
    id: "agnes",
    name: "Agnes AI",
    baseUrl: "https://apihub.agnes-ai.com/v1",
    envKeys: ["AGNES_API_KEY"],
    tier: "free",
    keyUrl: "https://platform.agnes-ai.com/settings/apiKeys",
    note: "Agnes AI hub: agnes-2.5-flash for chat (its image models are filtered out here). Free key, ~30 requests/minute.",
    preferred: ["agnes-2.5-flash"],
    keep: (id) => !NOT_CHAT.test(id),
    fallbackModels: ["agnes-2.5-flash"],
  },
  {
    id: "aion",
    name: "Aion Labs",
    baseUrl: "https://api.aionlabs.ai/v1",
    envKeys: ["AION_API_KEY", "AIONLABS_API_KEY"],
    tier: "free",
    keyUrl: "https://www.aionlabs.ai/app/api-keys/",
    note: "Aion Labs' own Aion 2.0/3.0 reasoning models, free key at ~15 requests/minute, 20K tokens/day on the free plan.",
    preferred: ["aion-labs/aion-3.0", "aion-labs/aion-2.0"],
    keep: (id) => !NOT_CHAT.test(id) && !/rp-/i.test(id),
    fallbackModels: ["aion-labs/aion-2.0"],
  },
  {
    id: "gonka",
    name: "Gonka Broker",
    baseUrl: "https://proxy.gonkabroker.com/v1",
    envKeys: ["GONKA_API_KEY"],
    tier: "free",
    keyUrl: "https://app.gonkabroker.com/signup",
    note: "Gonka's broker over its decentralised GPU network: DeepSeek V4 Flash, GLM-5.3-Flash, MiniMax M2.7 (~1M free tokens/month with a free key). The BGE embedding stays out of chat.",
    preferred: ["deepseek-ai/DeepSeek-V4-Flash-0731", "zai-org/GLM-5.3-Flash", "MiniMaxAI/MiniMax-M2.7"],
    keep: (id) => !NOT_CHAT.test(id) && !/bge/i.test(id),
    fallbackModels: ["deepseek-ai/DeepSeek-V4-Flash-0731"],
  },
  {
    id: "chutes",
    name: "Chutes.ai",
    baseUrl: "https://llm.chutes.ai/v1",
    modelsUrl: "https://llm.chutes.ai/v1/models",
    envKeys: ["CHUTES_API_KEY"],
    tier: "free",
    keyUrl: "https://chutes.ai/",
    note: "Chutes' serverless GPU chutes. Many listed models are priced per token; the free community ones (DeepSeek-R1, Llama 3.1 70B) are the preferred picks — check a model's price on chutes.ai before leaning on it.",
    preferred: ["deepseek-ai/DeepSeek-R1", "meta-llama/Meta-Llama-3.1-70B-Instruct"],
    keep: (id) => !NOT_CHAT.test(id) && !/-TEE$/i.test(id),
    fallbackModels: ["deepseek-ai/DeepSeek-R1"],
  },
  {
    id: "xai",
    name: "xAI (Grok)",
    baseUrl: "https://api.x.ai/v1",
    envKeys: ["XAI_API_KEY"],
    tier: "free",
    keyUrl: "https://console.x.ai/team/default/api-keys",
    keyPrefixes: ["xai-"],
    strictPrefix: true,
    authHint:
      "xAI refused the key (“Incorrect API key provided”). xAI keys start with xai- and are created only at console.x.ai → API Keys (any other key — OpenAI, OpenRouter, this router's own sk-ohf-… — gets exactly that 400). Paste the full xai-… key with nothing around it; if a correct-looking key still fails, the team on console.x.ai has no API credit: xAI is prepaid (Billing → add credit), the old free-credit promo is not guaranteed.",
    billingHint:
      "xAI accepted the key but the team is out of credit: console.x.ai → Billing → add credit (xAI is prepaid), then the same key works — nothing else has to change.",
    note: "xAI's API: Grok 4.7 is the current flagship (the Grok-2 line is retired — grok-2/grok-2-mini answer 400/404, checked against docs.x.ai 2026-11). Prepaid billing: a key alone is not enough without team credit. Joins Auto only with a key and sits late in the chain.",
    preferred: ["grok-4.7", "grok-4", "grok-3"],
    keep: (id) => /^grok-/i.test(id) && !NOT_CHAT.test(id) && !/imagine|voice/i.test(id),
    fallbackModels: ["grok-4.7"],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    envKeys: ["DEEPSEEK_API_KEY"],
    tier: "paid",
    keyUrl: "https://platform.deepseek.com/api_keys",
    keyPrefixes: ["sk-"],
    authHint:
      "DeepSeek refused the key. DeepSeek keys are created only at platform.deepseek.com → API Keys (they start with sk-). Paste the full key with nothing around it; the website chat account (chat.deepseek.com) is a different thing — it does not give an API key.",
    billingHint:
      "DeepSeek accepted the key but the account balance is empty (HTTP 402): platform.deepseek.com → Top Up. DeepSeek is pay-as-you-go — very cheap (deepseek-flash ≈ $0.15 in / $0.60 out per 1M tokens off-peak, checked on the official pricing page 2026-11), and a granted balance, when the account has one, is spent first.",
    note: "DeepSeek's own API (OpenAI-compatible): deepseek-flash = DeepSeek-V4.1-Flash (1M context, vision, thinking mode), deepseek-v4-pro = V4-Pro. In Auto late in the chain at the owner's explicit request, and pickable by name (deepseek/deepseek-flash). NOT free: the chat website is free with a DeepSeek account but cannot be embedded (403 + login), and the API has no free tier — it is prepaid balance, just very cheap. Inert until a key with balance exists.",
    preferred: ["deepseek-flash", "deepseek-v4-pro"],
    keep: (id) => /^deepseek-/i.test(id) && !NOT_CHAT.test(id),
    fallbackModels: ["deepseek-flash", "deepseek-v4-pro"],
  },
  {
    id: "cloudflare",
    name: "Cloudflare Workers AI",
    /* The account id is part of the URL: CLOUDFLARE_ACCOUNT_ID fills it in baseUrlFor (config.ts). */
    baseUrl: "",
    envKeys: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_API_KEY"],
    tier: "free",
    keyUrl: "https://dash.cloudflare.com/profile/api-tokens",
    note: "Cloudflare Workers AI: 41 models (@cf/meta/llama-3.3-70b-instruct-fp8-fast, @cf/openai/gpt-oss-120b…) on a free daily neuron allowance. Needs CLOUDFLARE_ACCOUNT_ID + an API token — both go in this card / the env.",
    preferred: ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/openai/gpt-oss-120b", "@cf/meta/llama-4-scout-17b-16e-instruct"],
    keep: (id) => id.startsWith("@cf/") && !NOT_CHAT.test(id),
    fallbackModels: ["@cf/meta/llama-3.3-70b-instruct-fp8-fast"],
  },
  {
    id: "vllm",
    name: "vLLM · Python GPU Brain",
    baseUrl: "",
    envKeys: ["VLLM_API_KEY"],
    tier: "keyless",
    note: "Self-hosted Python vLLM High-Throughput engine (Llama 3.3, Qwen 2.5, DeepSeek-R1 via PagedAttention — up to 10× faster throughput). Set VLLM_BASE_URL or paste your server URL (…/v1).",
    preferred: [
      "Qwen/Qwen2.5-72B-Instruct",
      "meta-llama/Llama-3.3-70B-Instruct",
      "Qwen/Qwen2.5-Coder-32B-Instruct",
      "deepseek-ai/DeepSeek-R1-Distill-Qwen-32B",
    ],
    fallbackModels: ["Qwen/Qwen2.5-72B-Instruct", "meta-llama/Llama-3.3-70B-Instruct"],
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
  /* Self-hosted Python vLLM GPU Brain: inert until VLLM_BASE_URL or dashboard URL is set;
     once set, takes priority #1 for 10× PagedAttention throughput with cloud fallback below */
  "vllm",
  "gemini",
  "groq",
  "cerebras",
  "openrouter",
  "mistral",
  "sambanova",
  "nvidia",
  /* awesome-freellm-apis additions: key-gated free tiers, inert until their key exists,
     so placing them here costs nothing when they are not connected */
  "zen",
  "kilo",
  "modelscope",
  "ollama-cloud",
  "cohere",
  "zai",
  "siliconflow",
  "agnes",
  "aion",
  "gonka",
  "chutes",
  "cloudflare",
  "xai",
  "deepseek",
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
