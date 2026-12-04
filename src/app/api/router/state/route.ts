import { requireAdmin } from "@/auth/guard";
import {
  baseUrlFor,
  hashApiKey,
  isConnected,
  loadConfig,
  maskKey,
  newApiKey,
  resolveKey,
  savedKeyProblem,
  storageKind,
  updateConfig,
  type RouterConfig,
} from "@/router/config";
import { autoChain, clearCooldowns, coolingInfo, defaultAutoChain, defaultModel, warmModels } from "@/router/engine";
import { cleanPastedKey, getProvider, keyProblem, PROVIDERS, type ProviderId } from "@/router/providers";

/* Dashboard state and settings (site admin only). Keys never leave
   the server: the page only ever sees a masked form. */

export const dynamic = "force-dynamic";

function publicState(config: RouterConfig) {
  return {
    storage: storageKind(),
    providers: PROVIDERS.map((provider) => {
      const { key, source } = resolveKey(config, provider.id);
      const settings = config.providers[provider.id] ?? {};
      return {
        id: provider.id,
        name: provider.name,
        tier: provider.tier,
        note: provider.note,
        keyUrl: provider.keyUrl ?? null,
        keyHint: provider.keyPrefixes?.[0] ?? "",
        keyProblem: savedKeyProblem(config, provider.id),
        envKeys: provider.envKeys,
        source,
        keyMask: source === "dashboard" || source === "env" ? maskKey(key) : "",
        model: settings.model ?? "",
        defaultModel: defaultModel(config, provider.id),
        disabled: Boolean(settings.disabled),
        connected: isConnected(config, provider.id),
        baseUrl:
          provider.id === "custom"
            ? settings.baseUrl ?? process.env.CUSTOM_OPENAI_BASE_URL ?? ""
            : provider.id === "ollama" || provider.id === "vllm"
              ? baseUrlFor(config, provider.id)
              : provider.baseUrl,
      };
    }),
    auto: {
      custom: Boolean(config.auto?.length),
      entries: autoChain(config).map((entry) => ({ ...entry, cooling: coolingInfo(entry) })),
      defaultEntries: defaultAutoChain(config),
    },
    apiKeys: config.apiKeys.map(({ id, name, prefix, createdAt }) => ({ id, name, prefix, createdAt })),
  };
}

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const config = await loadConfig(true);
  await warmModels(config); // so the defaults shown are models the provider really has
  return Response.json(publicState(config));
}

function providerId(value: unknown): ProviderId {
  const provider = typeof value === "string" ? getProvider(value) : undefined;
  if (!provider) throw new Error("Unknown provider");
  return provider.id;
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (trimmed.length > max) throw new Error("Value too long");
  return trimmed;
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  try {
    let createdKey: string | undefined;
    const action = body.action;
    const config = await updateConfig((draft) => {
      switch (action) {
        case "setKey": {
          const id = providerId(body.provider);
          const key = cleanPastedKey(text(body.key, 600));
          if (!key) throw new Error("Paste a key first");
          const problem = keyProblem(id, key); // e.g. a router sk-ohf- key, or a Groq key in the OpenRouter card
          if (problem) throw new Error(problem);
          draft.providers[id] = { ...draft.providers[id], key, disabled: false };
          clearCooldowns(id);
          break;
        }
        case "removeKey": {
          const id = providerId(body.provider);
          if (draft.providers[id]) delete draft.providers[id]!.key;
          clearCooldowns(id);
          break;
        }
        case "setModel": {
          const id = providerId(body.provider);
          draft.providers[id] = { ...draft.providers[id], model: text(body.model, 200) || undefined };
          break;
        }
        case "setDisabled": {
          const id = providerId(body.provider);
          draft.providers[id] = { ...draft.providers[id], disabled: Boolean(body.disabled) };
          break;
        }
        case "setCustom": {
          const baseUrl = text(body.baseUrl, 300).replace(/\/+$/, "");
          if (baseUrl && !/^https?:\/\/[^\s/]+/i.test(baseUrl)) throw new Error("The endpoint must start with https://");
          const key = cleanPastedKey(text(body.key, 600));
          draft.providers.custom = {
            ...draft.providers.custom,
            baseUrl: baseUrl || undefined,
            ...(key ? { key } : {}),
            model: text(body.model, 200) || draft.providers.custom?.model,
          };
          clearCooldowns("custom");
          break;
        }
        case "setOllama": {
          /* the endpoint of the user's own Ollama — stored like any other setting, no key */
          const baseUrl = text(body.baseUrl, 300).replace(/\/+$/, "");
          if (baseUrl && !/^https?:\/\/[^\s/]+/i.test(baseUrl)) throw new Error("The Ollama address must start with http:// or https://");
          draft.providers.ollama = {
            ...draft.providers.ollama,
            baseUrl: baseUrl || undefined,
            model: text(body.model, 200) || draft.providers.ollama?.model,
          };
          clearCooldowns("ollama");
          break;
        }
        case "setVllm": {
          const baseUrl = text(body.baseUrl, 300).replace(/\/+$/, "");
          if (baseUrl && !/^https?:\/\/[^\s/]+/i.test(baseUrl)) throw new Error("The vLLM address must start with http:// or https://");
          const key = cleanPastedKey(text(body.key, 600));
          draft.providers.vllm = {
            ...draft.providers.vllm,
            baseUrl: baseUrl || undefined,
            ...(key ? { key } : {}),
            model: text(body.model, 200) || draft.providers.vllm?.model,
          };
          clearCooldowns("vllm");
          break;
        }
        case "setAuto": {
          if (!Array.isArray(body.entries)) throw new Error("entries must be a list");
          const entries = body.entries.slice(0, 24).map((entry) => ({
            provider: providerId((entry as { provider?: unknown })?.provider),
            model: text((entry as { model?: unknown })?.model, 200),
          }));
          if (entries.some((entry) => !entry.model)) throw new Error("Every Auto step needs a model");
          draft.auto = entries.length ? entries : null;
          break;
        }
        case "resetAuto":
          draft.auto = null;
          break;
        case "createApiKey": {
          if (draft.apiKeys.length >= 20) throw new Error("Revoke an old key first (20 max)");
          createdKey = newApiKey();
          draft.apiKeys.push({
            id: crypto.randomUUID(),
            name: text(body.name, 60) || "API key",
            prefix: `${createdKey.slice(0, 11)}…${createdKey.slice(-4)}`,
            hash: hashApiKey(createdKey),
            createdAt: Date.now(),
          });
          break;
        }
        case "revokeApiKey":
          draft.apiKeys = draft.apiKeys.filter((record) => record.id !== body.id);
          break;
        default:
          throw new Error("Unknown action");
      }
    });
    return Response.json({ ...publicState(config), ...(createdKey ? { createdKey } : {}) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not save" }, { status: 400 });
  }
}
