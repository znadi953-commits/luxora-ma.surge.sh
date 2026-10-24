"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { ChatMic } from "@/voice-ui/chat-mic";

import { MediaBlock, SiteBlock, type MediaKind, type MediaResult } from "./creator-blocks";
import { RichText, type BlockRenderer } from "./rich-text";

type Fallback = { provider: string; model: string; error: string };
type Meta = { provider?: string; model?: string; ms?: number; fallbacks: Fallback[]; swappedFrom?: string };
type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  meta?: Meta;
  error?: string;
  pending?: boolean;
  stopped?: boolean;
  /** results of the ```image / ```video blocks, by block index */
  media?: Record<string, MediaResult>;
  /** published links of the ```html blocks, by block index */
  sites?: Record<string, string>;
};
type Mode = "auto" | "site" | "image" | "video";
type Conversation = { id: string; title: string; updatedAt: number; model: string; messages: Message[] };
type CatalogProvider = { id: string; name: string; tier: string; models: string[]; defaultModel: string; error?: string };
type Catalog = {
  auto: { provider: string; model: string; cooling: { seconds: number; reason: string } | null }[];
  providers: CatalogProvider[];
};

const STORE_KEY = "ohf-chat-v1";
const MODEL_KEY = "ohf-chat-model";
const MODE_KEY = "ohf-chat-mode";
const MAX_CONVERSATIONS = 60;

const MODES: { id: Mode; label: string; placeholder: string }[] = [
  { id: "auto", label: "✨ Auto", placeholder: "Ktab message… wla tleb site, app, tswira wla video" },
  { id: "site", label: "🌐 Site / App", placeholder: "Wesf site wla app li bghiti… (ex: site dyal restaurant f Casa)" },
  { id: "image", label: "🖼️ Tswira", placeholder: "Wesf tswira… (ex: jmal f sahra f l'ghroub)" },
  { id: "video", label: "🎬 Video", placeholder: "Wesf l-video… (ex: mouja f Essaouira, slow motion)" },
];

const SUGGESTIONS: { text: string; mode: Mode }[] = [
  { text: "🌐 Dir liya site dyal restaurant maghribi f Casablanca: menu, tsawer o réservation", mode: "site" },
  { text: "📱 Sawb liya app dyal to-do list zwina b Darija, kat7fed les tâches", mode: "site" },
  { text: "🖼️ Tswira: jmal f sahra dyal Merzouga f l'ghroub, style cinema", mode: "image" },
  { text: "🎬 Video: mouja dyal l'b7er f Essaouira, slow motion, golden hour", mode: "video" },
];

/* Only the newest page is sent back in full — older versions are dead weight
   for the model (and for free providers' token limits). */
const HTML_FENCE = /```html[^\n]*\n[\s\S]*?(?:```|$)/gi;
function forModel(history: Message[]) {
  const sent = history.filter((message) => message.content && !message.pending);
  const latestSite = [...sent].reverse().find((message) => message.role === "assistant" && /```html/i.test(message.content))?.id;
  return sent.map(({ id, role, content }) => ({
    role,
    content:
      role === "assistant" && id !== latestSite
        ? content.replace(HTML_FENCE, "```html\n<!-- an earlier version of the page, replaced by a newer one -->\n```")
        : content,
  }));
}

const PROVIDER_LABELS: Record<string, string> = {
  pollinations: "Pollinations",
  gemini: "Gemini",
  groq: "Groq",
  openrouter: "OpenRouter",
  cerebras: "Cerebras",
  mistral: "Mistral",
  nvidia: "NVIDIA",
  sambanova: "SambaNova",
  together: "Together",
  deepseek: "DeepSeek",
  openai: "OpenAI",
  anthropic: "Claude",
  xai: "Grok",
  custom: "Custom",
};

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

function loadConversations(): Conversation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h10" />
    </svg>
  );
}

function AssistantMessage({
  message,
  onRetry,
  last,
  onMedia,
  onPublished,
}: {
  message: Message;
  onRetry: () => void;
  last: boolean;
  onMedia: (messageId: string, index: number, result: MediaResult) => void;
  onPublished: (messageId: string, index: number, url: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const name = message.meta?.provider ? PROVIDER_LABELS[message.meta.provider] ?? message.meta.provider : "";
  const pending = Boolean(message.pending);
  const renderBlock: BlockRenderer = (lang, code, closed, index) => {
    if ((lang === "html" || lang === "htm" || !lang) && /^\s*(?:<!--[\s\S]*?-->\s*)?<(?:!doctype\s+html|html[\s>])/i.test(code)) {
      return (
        <SiteBlock
          code={code}
          closed={closed}
          pending={pending}
          published={message.sites?.[index]}
          onPublished={(url) => onPublished(message.id, index, url)}
        />
      );
    }
    if (lang === "image" || lang === "video") {
      return (
        <MediaBlock
          kind={lang as MediaKind}
          code={code}
          closed={closed || !pending}
          jobKey={`${message.id}:${index}`}
          result={message.media?.[index]}
          onResult={(result) => onMedia(message.id, index, result)}
        />
      );
    }
    return null;
  };
  return (
    <div className="rt-msg rt-msg--assistant">
      {message.reasoning ? (
        <details className="rt-thinking">
          <summary>{message.pending && !message.content ? "Thinking…" : "Thoughts"}</summary>
          <div>{message.reasoning}</div>
        </details>
      ) : null}
      <div className="rt-bubble">
        {message.content ? <RichText text={message.content} renderBlock={renderBlock} /> : null}
        {message.pending && !message.content ? (
          <span className="rt-typing" aria-label="Writing">
            <i />
            <i />
            <i />
          </span>
        ) : null}
        {message.error ? <p className="rt-error" style={{ margin: message.content ? "8px 0 0" : 0 }}>⚠ {message.error}</p> : null}
      </div>
      <div className="rt-meta">
        {name ? (
          <span>
            {message.pending ? "Asking" : "via"} <b style={{ color: "var(--tx2)" }}>{name}</b> · {message.meta?.model}
            {message.meta?.ms ? ` · ${(message.meta.ms / 1000).toFixed(1)}s` : ""}
          </span>
        ) : null}
        {message.meta?.swappedFrom ? (
          <span className="rt-meta-fallback" title="This free model was busy at its host, so OpenRouter answered with another free model.">
            ↪ {message.meta.swappedFrom.replace(/:free$/, "")} was busy — another free model answered
          </span>
        ) : null}
        {message.meta?.fallbacks.map((fallback, index) => (
          <span key={index} className="rt-meta-fallback" title={fallback.error}>
            ↪ {PROVIDER_LABELS[fallback.provider] ?? fallback.provider} skipped ({fallback.error.slice(0, 60)}
            {fallback.error.length > 60 ? "…" : ""})
          </span>
        ))}
        {message.stopped ? <span>Stopped</span> : null}
        {!message.pending && message.content ? (
          <button
            type="button"
            className="rt-btn rt-btn--ghost rt-btn--sm"
            onClick={() => {
              void navigator.clipboard?.writeText(message.content).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              });
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        ) : null}
        {!message.pending && message.error && last ? (
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={onRetry}>
            Retry
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function ChatClient() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [model, setModel] = useState("auto");
  const [mode, setMode] = useState<Mode>("auto");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const stickRef = useRef(true);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const saved = loadConversations();
    setConversations(saved);
    setCurrentId(saved[0]?.id ?? null);
    setModel(localStorage.getItem(MODEL_KEY) || "auto");
    const savedMode = localStorage.getItem(MODE_KEY);
    if (MODES.some((item) => item.id === savedMode)) setMode(savedMode as Mode);
    setLoaded(true);
    fetch("/api/router/models", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) throw new Error("Sign in again to use the chat.");
        if (!response.ok) throw new Error(`Could not load models (${response.status})`);
        setCatalog(await response.json());
      })
      .catch((error: Error) => setCatalogError(error.message));
  }, []);

  /* Saved after every change, but never in the middle of a streamed answer —
     and only once the saved chats are in state (the first render's empty list
     must not overwrite them). */
  useEffect(() => {
    if (!loaded || busy) return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(conversations.slice(0, MAX_CONVERSATIONS)));
    } catch {
      /* storage full or blocked */
    }
  }, [conversations, busy, loaded]);

  useEffect(() => {
    if (loaded) localStorage.setItem(MODEL_KEY, model);
  }, [model, loaded]);

  useEffect(() => {
    if (loaded) localStorage.setItem(MODE_KEY, mode);
  }, [mode, loaded]);

  const current = useMemo(() => conversations.find((conversation) => conversation.id === currentId) ?? null, [conversations, currentId]);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread && stickRef.current) thread.scrollTop = thread.scrollHeight;
  }, [current?.messages]);

  const autosize = useCallback(() => {
    const area = textareaRef.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${Math.min(area.scrollHeight, 220)}px`;
  }, []);
  useEffect(autosize, [input, autosize]);

  const patchMessage = useCallback((conversationId: string, messageId: string, patch: (message: Message) => Message) => {
    setConversations((previous) =>
      previous.map((conversation) =>
        conversation.id !== conversationId
          ? conversation
          : { ...conversation, messages: conversation.messages.map((message) => (message.id === messageId ? patch(message) : message)) },
      ),
    );
  }, []);

  const run = useCallback(
    async (conversation: Conversation, history: Message[], runMode: Mode) => {
      const assistant: Message = { id: uid(), role: "assistant", content: "", pending: true, meta: { fallbacks: [] } };
      const conversationId = conversation.id;
      setConversations((previous) => {
        const others = previous.filter((item) => item.id !== conversationId);
        return [{ ...conversation, model, updatedAt: Date.now(), messages: [...history, assistant] }, ...others];
      });
      setCurrentId(conversationId);
      setBusy(true);
      stickRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      const patch = (fn: (message: Message) => Message) => patchMessage(conversationId, assistant.id, fn);

      try {
        const response = await fetch("/api/router/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model, mode: runMode, messages: forModel(history) }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const detail =
            response.status === 401
              ? "Your session ended — open the studio and sign in again."
              : ((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? `Request failed (${response.status})`;
          patch((message) => ({ ...message, pending: false, error: detail }));
          return;
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let split: number;
          while ((split = buffer.indexOf("\n\n")) !== -1) {
            const frame = buffer.slice(0, split).trim();
            buffer = buffer.slice(split + 2);
            if (!frame.startsWith("data:")) continue;
            let event: { type: string; [key: string]: unknown };
            try {
              event = JSON.parse(frame.slice(5).trim());
            } catch {
              continue;
            }
            switch (event.type) {
              case "route":
                patch((message) => ({
                  ...message,
                  meta: {
                    ...message.meta!,
                    provider: String(event.provider),
                    model: String(event.model),
                    swappedFrom: event.swappedFrom ? String(event.swappedFrom) : undefined,
                  },
                }));
                break;
              case "fallback":
                patch((message) => ({
                  ...message,
                  reasoning: "",
                  meta: {
                    ...message.meta!,
                    fallbacks: [...message.meta!.fallbacks, { provider: String(event.provider), model: String(event.model), error: String(event.error) }],
                  },
                }));
                break;
              case "reasoning":
                patch((message) => ({ ...message, reasoning: (message.reasoning ?? "") + String(event.text) }));
                break;
              case "delta":
                patch((message) => ({ ...message, content: message.content + String(event.text) }));
                break;
              case "done":
                patch((message) => ({ ...message, pending: false, meta: { ...message.meta!, ms: Number(event.ms) } }));
                break;
              case "error":
                patch((message) => ({ ...message, pending: false, error: String(event.error) }));
                break;
            }
          }
        }
        patch((message) => (message.pending ? { ...message, pending: false } : message));
      } catch (error) {
        if (controller.signal.aborted) patch((message) => ({ ...message, pending: false, stopped: true }));
        else patch((message) => ({ ...message, pending: false, error: "Lost the connection — try again." }));
        void error;
      } finally {
        abortRef.current = null;
        setBusy(false);
      }
    },
    [model, patchMessage],
  );

  const send = useCallback(
    (text: string, sendMode: Mode = mode) => {
      const content = text.trim();
      if (!content || busy) return;
      const base: Conversation =
        current ?? { id: uid(), title: content.slice(0, 70), updatedAt: Date.now(), model, messages: [] };
      const history = [...base.messages.filter((message) => !(message.role === "assistant" && !message.content)), { id: uid(), role: "user" as const, content }];
      setInput("");
      setSideOpen(false);
      void run({ ...base, title: base.messages.length ? base.title : content.slice(0, 70) }, history, sendMode);
    },
    [busy, current, mode, model, run],
  );

  const retry = useCallback(() => {
    if (!current || busy) return;
    const messages = [...current.messages];
    while (messages.length && messages[messages.length - 1].role === "assistant") messages.pop();
    if (!messages.length) return;
    void run(current, messages, mode);
  }, [busy, current, mode, run]);

  /* Results of generated images/videos and published links are kept with the
     message, so they survive a reload. Patched by id: the chat may have
     changed by the time a clip is ready. */
  const currentConversationId = current?.id ?? "";
  const onMedia = useCallback(
    (messageId: string, index: number, result: MediaResult) =>
      patchMessage(currentConversationId, messageId, (message) => ({ ...message, media: { ...message.media, [index]: result } })),
    [currentConversationId, patchMessage],
  );
  const onPublished = useCallback(
    (messageId: string, index: number, url: string) =>
      patchMessage(currentConversationId, messageId, (message) => ({ ...message, sites: { ...message.sites, [index]: url } })),
    [currentConversationId, patchMessage],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    send(input);
  };

  const newChat = () => {
    if (busy) return;
    setCurrentId(null);
    setSideOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const removeConversation = (id: string) => {
    if (busy) return;
    setConversations((previous) => previous.filter((conversation) => conversation.id !== id));
    if (currentId === id) setCurrentId(null);
  };

  const providers = catalog?.providers ?? [];
  const autoNames = (catalog?.auto ?? []).map((entry) => PROVIDER_LABELS[entry.provider] ?? entry.provider);
  const autoLabel = autoNames.length ? `Auto · ${[...new Set(autoNames)].join(" → ")}` : "Auto";

  return (
    <div className="rt-chat">
      {sideOpen ? <div className="rt-scrim" onClick={() => setSideOpen(false)} /> : null}
      <aside className="rt-side" data-open={sideOpen}>
        <button type="button" className="rt-btn rt-btn--primary" onClick={newChat} disabled={busy}>
          + New chat
        </button>
        <div className="rt-side-list">
          {conversations.length ? (
            conversations.map((conversation) => (
              <div
                key={conversation.id}
                role="button"
                tabIndex={0}
                className="rt-side-item"
                aria-current={conversation.id === currentId}
                onClick={() => {
                  if (busy) return;
                  setCurrentId(conversation.id);
                  setSideOpen(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !busy) setCurrentId(conversation.id);
                }}
              >
                <span className="rt-side-title">{conversation.title || "New chat"}</span>
                <button
                  type="button"
                  className="rt-side-del"
                  aria-label="Delete chat"
                  onClick={(event) => {
                    event.stopPropagation();
                    removeConversation(conversation.id);
                  }}
                >
                  ×
                </button>
              </div>
            ))
          ) : (
            <p className="rt-faint" style={{ padding: "6px 10px" }}>
              Your chats stay in this browser.
            </p>
          )}
        </div>
        <Link href="/router" className="rt-btn rt-btn--ghost" style={{ justifyContent: "flex-start" }}>
          ⚙ Providers &amp; keys
        </Link>
      </aside>

      <section className="rt-main">
        <div className="rt-row rt-mobile-only" style={{ padding: "8px 12px 0", gap: 6 }}>
          <button type="button" className="rt-btn rt-btn--sm" onClick={() => setSideOpen(true)}>
            <MenuIcon /> Chats
          </button>
          <button type="button" className="rt-btn rt-btn--sm" onClick={newChat} disabled={busy}>
            + New
          </button>
        </div>
        <div
          className="rt-thread"
          ref={threadRef}
          onScroll={(event) => {
            const element = event.currentTarget;
            stickRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
          }}
        >
          <div className="rt-thread-inner">
            {!current?.messages.length ? (
              <div className="rt-empty">
                <h1>Chno nsawbo lyoum? ✨</h1>
                <p className="rt-muted">
                  Sowel ay haja, wla tleb <b>site / app</b> (katchoufo live o tqder tpubliyih b lien), <b>tswira</b> wla <b>video</b> — kolchi fabor.
                  Ktab b Darija, Français wla English.
                </p>
                {catalogError ? <p className="rt-error">{catalogError}</p> : null}
                {catalog && !providers.length ? (
                  <p className="rt-error">
                    No provider is connected yet — <Link href="/router">add a key in the Router</Link>.
                  </p>
                ) : null}
                <div className="rt-chips">
                  {SUGGESTIONS.map((suggestion) => (
                    <button key={suggestion.text} type="button" className="rt-chip" onClick={() => send(suggestion.text, suggestion.mode)} disabled={busy}>
                      {suggestion.text}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              current.messages.map((message, index) =>
                message.role === "user" ? (
                  <div key={message.id} className="rt-msg rt-msg--user">
                    <div className="rt-bubble">{message.content}</div>
                  </div>
                ) : (
                  <AssistantMessage
                    key={message.id}
                    message={message}
                    onRetry={retry}
                    last={index === current.messages.length - 1}
                    onMedia={onMedia}
                    onPublished={onPublished}
                  />
                ),
              )
            )}
          </div>
        </div>

        <div className="rt-composer">
          <div className="rt-composer-box">
            <div className="rt-modes" role="radiogroup" aria-label="What to make">
              {MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === item.id}
                  className="rt-mode"
                  onClick={() => {
                    setMode(item.id);
                    textareaRef.current?.focus();
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              value={input}
              rows={1}
              placeholder={MODES.find((item) => item.id === mode)?.placeholder}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              aria-label="Message"
            />
            <div className="rt-composer-row">
              <select className="rt-select" value={model} onChange={(event) => setModel(event.target.value)} aria-label="Model" disabled={busy}>
                <option value="auto">{autoLabel}</option>
                {providers.map((provider) => (
                  <optgroup key={provider.id} label={`${provider.name}${provider.tier === "paid" ? " (paid)" : ""}`}>
                    {provider.models.map((item) => (
                      <option key={item} value={`${provider.id}/${item}`}>
                        {`${provider.name} · ${item}${item === provider.defaultModel ? " ★" : ""}`}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <ChatMic
                disabled={busy}
                onText={(text) => {
                  setInput((current) => (current.trim() ? `${current.trimEnd()} ${text}` : text));
                  setTimeout(() => textareaRef.current?.focus(), 0);
                }}
              />
              {busy ? (
                <button type="button" className="rt-btn rt-send" onClick={() => abortRef.current?.abort()} aria-label="Stop">
                  <StopIcon />
                </button>
              ) : (
                <button type="button" className="rt-btn rt-btn--primary rt-send" onClick={() => send(input)} disabled={!input.trim()} aria-label="Send">
                  <SendIcon />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
