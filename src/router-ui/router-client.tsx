"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Tier = "keyless" | "free" | "paid";
type Source = "dashboard" | "env" | "keyless" | null;
type ProviderState = {
  id: string;
  name: string;
  tier: Tier;
  note: string;
  keyUrl: string | null;
  /** how this provider's keys begin, e.g. "sk-or-" */
  keyHint: string;
  /** what is wrong with the saved key, if anything */
  keyProblem: string | null;
  envKeys: string[];
  source: Source;
  keyMask: string;
  model: string;
  defaultModel: string;
  disabled: boolean;
  connected: boolean;
  baseUrl: string;
};
type ChainEntry = { provider: string; model: string; cooling?: { seconds: number; reason: string } | null };
type State = {
  storage: "blob" | "local";
  providers: ProviderState[];
  auto: { custom: boolean; entries: ChainEntry[]; defaultEntries: ChainEntry[] };
  apiKeys: { id: string; name: string; prefix: string; createdAt: number }[];
  createdKey?: string;
  error?: string;
};

const TIER_LABEL: Record<Tier, string> = { keyless: "No key needed", free: "Free key", paid: "Paid" };

async function post(body: Record<string, unknown>): Promise<State> {
  const response = await fetch("/api/router/state", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await response.json().catch(() => ({}))) as State;
  if (!response.ok) throw new Error(json.error || `Request failed (${response.status})`);
  return json;
}

function useModels(provider: string, enabled: boolean) {
  const [models, setModels] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const load = useCallback(
    async (fresh = false) => {
      setLoading(true);
      try {
        const response = await fetch(`/api/router/models?provider=${provider}${fresh ? "&fresh=1" : ""}`, { cache: "no-store" });
        const json = (await response.json()) as { models?: string[]; error?: string };
        setModels(json.models ?? []);
        setError(json.error ?? "");
      } catch {
        setError("Could not load models");
      } finally {
        setLoading(false);
      }
    },
    [provider],
  );
  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);
  return { models, error, loading, reload: () => load(true) };
}

function ProviderCard({ provider, onState, toast }: { provider: ProviderState; onState: (state: State) => void; toast: (text: string) => void }) {
  const [key, setKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl);
  const [customModel, setCustomModel] = useState(provider.model);
  const [saving, setSaving] = useState(false);
  const [test, setTest] = useState<{
    ok: boolean;
    text?: string;
    error?: string;
    ms?: number;
    model?: string;
    swappedFrom?: string;
    usage?: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);
  const { models, error: modelsError, loading, reload } = useModels(
    provider.id,
    provider.connected && provider.id !== "custom" && provider.id !== "ollama" && provider.id !== "vllm",
  );

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    try {
      const response = await fetch("/api/router/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: provider.id }),
      });
      setTest(await response.json());
    } catch {
      setTest({ ok: false, error: "Request failed" });
    } finally {
      setTesting(false);
    }
  };

  const act = async (body: Record<string, unknown>, done?: string) => {
    setSaving(true);
    try {
      onState(await post(body));
      if (done) toast(done);
      return true;
    } catch (error) {
      toast((error as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const status = provider.disabled
    ? "Disabled"
    : provider.source === "dashboard"
      ? `Connected · key ${provider.keyMask}`
      : provider.source === "env"
        ? `Connected · Vercel env (${provider.envKeys[0]})`
        : provider.source === "keyless"
          ? "Connected · no key needed"
          : "Not connected";

  return (
    <article className="rt-card" data-connected={provider.connected}>
      <div className="rt-card-head">
        <h3>{provider.name}</h3>
        <span className={`rt-badge rt-badge--${provider.tier}`}>
          {provider.id === "custom" ? "Your server" : provider.tier === "keyless" && provider.source === "dashboard" ? "Token set" : TIER_LABEL[provider.tier]}
        </span>
      </div>
      <div className="rt-status">
        <span className={`rt-dot ${provider.connected ? "rt-dot--on" : ""}`} />
        {status}
      </div>
      <p className="rt-card-note">{provider.note}</p>
      {provider.keyProblem ? <p className="rt-error rt-card-warn">⚠ {provider.keyProblem}</p> : null}

      {provider.id === "vllm" ? (
        <>
          <input className="rt-input" placeholder="https://your-vllm-gpu-server.example.com/v1" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
          <input className="rt-input" placeholder="Model (e.g. Qwen/Qwen2.5-72B-Instruct or meta-llama/Llama-3.3-70B-Instruct)" value={customModel} onChange={(event) => setCustomModel(event.target.value)} />
          <div className="rt-field">
            <input className="rt-input" type="password" placeholder={provider.keyMask ? `Key ${provider.keyMask} (optional)` : "VLLM_API_KEY (optional)"} value={key} onChange={(event) => setKey(event.target.value)} autoComplete="off" />
            <button
              type="button"
              className="rt-btn rt-btn--primary"
              disabled={saving}
              onClick={async () => {
                if (await act({ action: "setVllm", baseUrl, key, model: customModel }, "vLLM GPU Brain saved")) setKey("");
              }}
            >
              Save
            </button>
          </div>
        </>
      ) : provider.id === "ollama" ? (
        <>
          <input className="rt-input" placeholder="http://127.0.0.1:11434 (or your tunnel)" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
          <div className="rt-field">
            <input className="rt-input" placeholder="Model you pulled (leave empty for the default)" value={customModel} onChange={(event) => setCustomModel(event.target.value)} />
            <button
              type="button"
              className="rt-btn rt-btn--primary"
              disabled={saving}
              onClick={() => void act({ action: "setOllama", baseUrl, model: customModel }, "Ollama endpoint saved")}
            >
              Save
            </button>
          </div>
          <p className="rt-card-note">
            No key: Ollama runs on your own machine. A deployed site cannot reach <code>127.0.0.1</code> — point this at a tunnel (Cloudflare Tunnel,
            ngrok) or use it from the local console.
          </p>
        </>
      ) : provider.id === "custom" ? (
        <>
          <input className="rt-input" placeholder="https://your-omniroute.example.com/v1" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
          <input className="rt-input" placeholder="Model id (e.g. auto)" value={customModel} onChange={(event) => setCustomModel(event.target.value)} />
          <div className="rt-field">
            <input className="rt-input" type="password" placeholder={provider.keyMask ? `Key ${provider.keyMask} (leave empty to keep)` : "API key (optional)"} value={key} onChange={(event) => setKey(event.target.value)} autoComplete="off" />
            <button
              type="button"
              className="rt-btn rt-btn--primary"
              disabled={saving}
              onClick={async () => {
                if (await act({ action: "setCustom", baseUrl, key, model: customModel }, "Custom endpoint saved")) setKey("");
              }}
            >
              Save
            </button>
          </div>
        </>
      ) : (
        <div className="rt-field">
          <input
            className="rt-input"
            type="password"
            placeholder={
              provider.source === "dashboard"
                ? "Paste a new key to replace"
                : provider.tier === "keyless"
                  ? /* works with no key at all — a free token only lifts its limits */
                    `Optional token — no key needed${provider.keyUrl ? ` (${provider.keyUrl.replace(/^https?:\/\//, "")})` : ""}`
                  : `Paste your ${provider.name} key${provider.keyHint ? ` (${provider.keyHint}…)` : ""}`
            }
            value={key}
            onChange={(event) => setKey(event.target.value)}
            autoComplete="off"
          />
          <button
            type="button"
            className="rt-btn rt-btn--primary"
            disabled={saving || !key.trim()}
            onClick={async () => {
              if (await act({ action: "setKey", provider: provider.id, key }, `${provider.name} saved — testing…`)) {
                setKey("");
                void runTest(); // say right away whether the key works
              }
            }}
          >
            Save
          </button>
        </div>
      )}

      {provider.connected && provider.id !== "custom" ? (
        <div className="rt-field">
          <select
            className="rt-select"
            value={provider.model || ""}
            onChange={(event) => void act({ action: "setModel", provider: provider.id, model: event.target.value }, "Default model saved")}
            aria-label={`${provider.name} default model`}
          >
            <option value="">Default ({provider.defaultModel || "auto pick"})</option>
            {models.map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
          <button type="button" className="rt-btn rt-btn--sm" style={{ height: 36 }} onClick={reload} disabled={loading} title="Reload the model list">
            {loading ? "…" : "↻"}
          </button>
        </div>
      ) : null}
      {provider.connected && modelsError ? <span className="rt-faint">Model list: {modelsError}</span> : null}

      <div className="rt-row">
        {provider.connected ? (
          <button type="button" className="rt-btn rt-btn--sm" disabled={testing} onClick={() => void runTest()}>
            {testing ? "Testing…" : "Test"}
          </button>
        ) : null}
        {provider.source === "dashboard" || provider.keyProblem ? (
          <button type="button" className="rt-btn rt-btn--sm rt-btn--danger" disabled={saving} onClick={() => void act({ action: "removeKey", provider: provider.id }, "Key removed")}>
            Remove key
          </button>
        ) : null}
        {provider.source ? (
          <button
            type="button"
            className="rt-btn rt-btn--sm rt-btn--ghost"
            disabled={saving}
            onClick={() => void act({ action: "setDisabled", provider: provider.id, disabled: !provider.disabled }, provider.disabled ? "Enabled" : "Disabled")}
          >
            {provider.disabled ? "Enable" : "Disable"}
          </button>
        ) : null}
        {provider.keyUrl ? (
          <a className="rt-btn rt-btn--sm rt-btn--ghost" href={provider.keyUrl} target="_blank" rel="noreferrer noopener" style={{ marginLeft: "auto", textDecoration: "none" }}>
            {provider.tier === "paid" ? "Get key ↗" : "Get free key ↗"}
          </a>
        ) : null}
      </div>
      {test ? (
        <div className="rt-result">
          {test.ok ? (
            <span className="rt-ok">
              ✓ {test.model} · {((test.ms ?? 0) / 1000).toFixed(1)}s — “{test.text}”
            </span>
          ) : (
            <span className="rt-error">✕ {test.error}</span>
          )}
          {test.swappedFrom ? (
            <span className="rt-result-note">
              {test.swappedFrom} was busy, so OpenRouter answered with another free model — the key works.
            </span>
          ) : null}
          {test.usage ? <span className="rt-result-note">{test.usage}</span> : null}
        </div>
      ) : null}
    </article>
  );
}

function ChainEditor({ state, onState, toast }: { state: State; onState: (state: State) => void; toast: (text: string) => void }) {
  const [draft, setDraft] = useState<ChainEntry[] | null>(null);
  const [addProvider, setAddProvider] = useState("");
  const [addModel, setAddModel] = useState("");
  const connected = state.providers.filter((provider) => provider.connected);
  const entries = draft ?? state.auto.entries;
  const { models } = useModels(addProvider || "none", Boolean(addProvider) && addProvider !== "custom");
  const names = useMemo(() => Object.fromEntries(state.providers.map((provider) => [provider.id, provider.name])), [state.providers]);

  const move = (index: number, delta: number) => {
    const next = [...entries];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setDraft(next);
  };

  const save = async (body: Record<string, unknown>, message: string) => {
    try {
      onState(await post(body));
      setDraft(null);
      toast(message);
    } catch (error) {
      toast((error as Error).message);
    }
  };

  return (
    <section className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>Auto chain</h2>
          <p>
            Model <code className="rt-code">auto</code> tries these in order; if one is rate limited or down, the next answers.{" "}
            {state.auto.custom ? "Custom order." : "Built automatically from your connected providers."}
          </p>
        </div>
        <div className="rt-row">
          {draft ? (
            <>
              <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setDraft(null)}>
                Cancel
              </button>
              <button type="button" className="rt-btn rt-btn--primary rt-btn--sm" onClick={() => void save({ action: "setAuto", entries: draft }, "Auto chain saved")}>
                Save order
              </button>
            </>
          ) : state.auto.custom ? (
            <button type="button" className="rt-btn rt-btn--sm" onClick={() => void save({ action: "resetAuto" }, "Back to the automatic chain")}>
              Reset to automatic
            </button>
          ) : null}
        </div>
      </div>
      <div className="rt-section-body">
        {entries.length ? (
          <ol className="rt-chain">
            {entries.map((entry, index) => (
              <li key={`${entry.provider}-${entry.model}-${index}`}>
                <span className={`rt-dot ${entry.cooling ? "rt-dot--cool" : "rt-dot--on"}`} />
                <span className="rt-chain-name">
                  <b>{names[entry.provider] ?? entry.provider}</b> <span className="rt-muted">· {entry.model}</span>
                  {entry.cooling ? (
                    <span className="rt-faint">
                      {" "}
                      · skipped for {entry.cooling.seconds >= 120 ? `${Math.ceil(entry.cooling.seconds / 60)} min` : `${entry.cooling.seconds}s`} ({entry.cooling.reason})
                    </span>
                  ) : null}
                </span>
                <span className="rt-chain-actions">
                  <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => move(index, -1)} aria-label="Move up" disabled={index === 0}>
                    ↑
                  </button>
                  <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => move(index, 1)} aria-label="Move down" disabled={index === entries.length - 1}>
                    ↓
                  </button>
                  <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm rt-btn--danger" onClick={() => setDraft(entries.filter((_, item) => item !== index))} aria-label="Remove">
                    ✕
                  </button>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="rt-muted">No connected provider yet — add a key below.</p>
        )}
        {connected.length ? (
          <div className="rt-row" style={{ marginTop: 12 }}>
            <select className="rt-select" style={{ width: "auto", minWidth: 150 }} value={addProvider} onChange={(event) => { setAddProvider(event.target.value); setAddModel(""); }} aria-label="Provider to add">
              <option value="">+ Add a step…</option>
              {connected.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
            {addProvider ? (
              <>
                {addProvider === "custom" ? (
                  <input className="rt-input" style={{ width: "auto", flex: 1, minWidth: 160 }} placeholder="Model id" value={addModel} onChange={(event) => setAddModel(event.target.value)} />
                ) : (
                  <select className="rt-select" style={{ width: "auto", flex: 1, minWidth: 160 }} value={addModel} onChange={(event) => setAddModel(event.target.value)} aria-label="Model to add">
                    <option value="">Choose a model…</option>
                    {models.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  className="rt-btn rt-btn--sm"
                  style={{ height: 36 }}
                  disabled={!addModel}
                  onClick={() => {
                    setDraft([...entries.map(({ provider, model }) => ({ provider, model })), { provider: addProvider, model: addModel }]);
                    setAddProvider("");
                    setAddModel("");
                  }}
                >
                  Add
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function ApiKeys({ state, onState, toast }: { state: State; onState: (state: State) => void; toast: (text: string) => void }) {
  const [name, setName] = useState("");
  const [created, setCreated] = useState("");
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const endpoint = `${origin}/api/v1`;
  const copy = (text: string) => void navigator.clipboard?.writeText(text).then(() => toast("Copied"));

  return (
    <section className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>OpenAI-compatible endpoint</h2>
          <p>Use your router from other apps (Cursor, Cline, n8n, SillyTavern, any OpenAI SDK) with one of these keys.</p>
          <p className="rt-faint">
            These <b>sk-ohf-</b> keys open <b>your</b> router to other apps. They are not provider keys — never paste them in the provider cards
            above; each provider gives its own key on its site (“Get free key ↗”).
          </p>
        </div>
      </div>
      <div className="rt-section-body">
        <div className="rt-field" style={{ marginBottom: 12 }}>
          <input className="rt-input rt-code" readOnly value={endpoint} aria-label="Base URL" />
          <button type="button" className="rt-btn" onClick={() => copy(endpoint)}>
            Copy
          </button>
        </div>
        {created ? (
          <div className="rt-keybox" style={{ marginBottom: 12 }}>
            <code className="rt-code">{created}</code>
            <button type="button" className="rt-btn rt-btn--sm" onClick={() => copy(created)}>
              Copy
            </button>
          </div>
        ) : null}
        {created ? <p className="rt-faint" style={{ marginTop: -6 }}>Copy it now — it is shown only once.</p> : null}
        <div className="rt-field">
          <input className="rt-input" placeholder="Key name (e.g. Cursor)" value={name} onChange={(event) => setName(event.target.value)} />
          <button
            type="button"
            className="rt-btn rt-btn--primary"
            onClick={async () => {
              try {
                const next = await post({ action: "createApiKey", name });
                onState(next);
                setCreated(next.createdKey ?? "");
                setName("");
              } catch (error) {
                toast((error as Error).message);
              }
            }}
          >
            Create key
          </button>
        </div>
        {state.apiKeys.length ? (
          <table className="rt-table" style={{ marginTop: 10 }}>
            <tbody>
              {state.apiKeys.map((record) => (
                <tr key={record.id}>
                  <td>
                    <b>{record.name}</b> <span className="rt-faint rt-code">{record.prefix}</span>
                    <div className="rt-faint">{new Date(record.createdAt).toLocaleDateString()}</div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="rt-btn rt-btn--sm rt-btn--danger"
                      onClick={async () => {
                        try {
                          onState(await post({ action: "revokeApiKey", id: record.id }));
                          toast("Key revoked");
                        } catch (error) {
                          toast((error as Error).message);
                        }
                      }}
                    >
                      Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <pre className="rt-pre-plain">{`curl ${endpoint}/chat/completions \\
  -H "Authorization: Bearer sk-ohf-…" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"auto","messages":[{"role":"user","content":"Salam!"}]}'`}</pre>
      </div>
    </section>
  );
}

export function RouterClient() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const toast = useCallback((text: string) => {
    setMessage(text);
    setTimeout(() => setMessage((current) => (current === text ? "" : current)), 2600);
  }, []);

  useEffect(() => {
    fetch("/api/router/state", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) throw new Error("Your session ended — open the studio and sign in again.");
        if (!response.ok) throw new Error(`Could not load the router (${response.status})`);
        setState(await response.json());
      })
      .catch((reason: Error) => setError(reason.message));
  }, []);

  if (error)
    return (
      <div className="rt-page">
        <p className="rt-error">{error}</p>
        <Link href="/login" className="rt-btn">
          Sign in
        </Link>
      </div>
    );
  if (!state) return <div className="rt-page rt-muted">Loading…</div>;

  const connected = state.providers.filter((provider) => provider.connected);
  const order: Tier[] = ["keyless", "free", "paid"];
  const sorted = [...state.providers].sort(
    (a, b) => Number(b.connected) - Number(a.connected) || order.indexOf(a.tier) - order.indexOf(b.tier),
  );

  return (
    <div className="rt-page">
      <div className="rt-hero">
        <div>
          <h1>AI Router</h1>
          <p>
            Connect free AI providers once, then chat or call one endpoint — “Auto” switches provider when one is busy. Inspired by{" "}
            <a href="https://github.com/cheaper-inference/OmniRoute" target="_blank" rel="noreferrer noopener">
              OmniRoute
            </a>{" "}
            (MIT).
          </p>
        </div>
        <div className="rt-stats">
          <div className="rt-stat">
            <b>{connected.length}</b>connected
          </div>
          <div className="rt-stat">
            <b>{state.auto.entries.length}</b>in Auto
          </div>
          <Link href="/chat" className="rt-btn rt-btn--primary" style={{ height: "auto", textDecoration: "none" }}>
            Open chat →
          </Link>
        </div>
      </div>

      <ChainEditor state={state} onState={setState} toast={toast} />

      <section className="rt-section">
        <div className="rt-section-head">
          <div>
            <h2>Providers</h2>
            <p>
              Keys are encrypted and saved on the server ({state.storage === "blob" ? "Vercel Blob" : "local disk"}); the browser only ever sees a masked
              form. Free keys take a minute to create — the links open the right page.
            </p>
          </div>
        </div>
        <div className="rt-grid">
          {sorted.map((provider) => (
            <ProviderCard key={provider.id} provider={provider} onState={setState} toast={toast} />
          ))}
        </div>
      </section>

      <ApiKeys state={state} onState={setState} toast={toast} />

      {message ? (
        <div className="rt-toast" role="status">
          {message}
        </div>
      ) : null}
    </div>
  );
}
