"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { useSession } from "@/app-shell/session-store";
import { SiteMenu } from "@/chat-simple/site-menu";
import { ACCEPT, deleteAttachments, loadAttachment, prepareFileExpanded, saveAttachment, sizeLabel, type Attachment, type Prepared } from "@/chat-pro/attachments";
import { uploadMedia } from "@/generation/upload";
import { compressForSite } from "@/media/transcode";
import {
  BUILTIN_ASSISTANTS,
  BUILTIN_PROMPTS,
  DEFAULT_ASSISTANT_ID,
  fillPrompt,
  loadAssistants,
  loadPrompts,
  promptVariables,
  saveAssistants,
  savePrompts,
  type Assistant,
  type SavedPrompt,
} from "@/chat-pro/library";
import { download, fileSlug, parseImport, shareHtml, toBackup, toMarkdown, toText } from "@/chat-pro/transfer";
import { childrenOf, migrateConversation, newestLeaf, pathTo, versionsOf, withoutBranch } from "@/chat-pro/tree";
import type { Conversation, Message, Source } from "@/chat-pro/types";
import { ChatMic } from "@/voice-ui/chat-mic";
import { AiTransparencyBar } from "@/handoff/human-handoff";
import { ZinAsk } from "@/app-shell/zin-ask";
import { AgentMenu } from "@/chat-simple/agent-menu";
import { ChatAgentHub } from "@/chatagent/hub";
import { MonthlyRecap } from "@/chat-simple/monthly-recap";
import { MeetingAssistant } from "@/chat-simple/meeting-assistant";

import { ArtifactBlock, artifactKind } from "./artifact-blocks";
import { BoardBlock, ChartBlock, SheetBlock } from "./productivity-blocks";
import { AssistantsDialog, DEFAULT_ASSISTANT, PromptFill, PromptsDialog, SlashMenu, type CatalogProvider } from "./chat-panels";
import { MediaBlock, SiteBlock, type MediaKind, type MediaResult } from "./creator-blocks";
import { BarcodeBlock } from "./barcode-block";
import { injectReplay } from "@/replay/replay";
import { CHAT_PREFILL_KEY, type ChatPrefill } from "./prefill";
import { ToolBlock, ToolsDialog } from "./tool-blocks";
import { matchToolIntent, type ChatTool } from "./tools-catalog";
import { CitationContext, replaceFence, RichText, type BlockRenderer } from "./rich-text";

/* The /chat page — a LibreChat-style chat on the AI Router: branches (edit,
   regenerate, ‹ 1/2 ›, fork 🔀), assistants, a / prompt library, pictures and
   files, web news + link reading, artifacts (sites, diagrams, React, SVG,
   images, videos), search, export / import and share links. Everything is
   kept in this browser. */

type Mode = "auto" | "site" | "image" | "video" | "film";
type AuditEntry = { tool: string; ask: string | null; ok: boolean | null; refused: boolean; ms: number };
type Catalog = {
  auto: { provider: string; model: string; cooling: { seconds: number; reason: string } | null }[];
  providers: CatalogProvider[];
};

const STORE_KEY = "ohf-chat-v1";
const MODEL_KEY = "ohf-chat-model";
const MODE_KEY = "ohf-chat-mode";
const WEB_KEY = "ohf-chat-web";
const ASSISTANT_KEY = "ohf-chat-assistant";
const MAX_CONVERSATIONS = 150;
const MAX_FILES = 6;
const MAX_IMAGES = 4;

const MODES: { id: Mode; label: string; placeholder: string }[] = [
  { id: "auto", label: "✨ Auto", placeholder: "Message à Zin… — n'importe quoi, ou un site, une image, une vidéo — / pour les prompts" },
  { id: "site", label: "🌐 Site / App", placeholder: "Décrivez le site ou l'app voulue… ou joignez une capture et dites « fais-en une comme ça »" },
  { id: "image", label: "🖼️ Image", placeholder: "Décrivez l'image… (ex. des chameaux dans le désert du Sahara au coucher du soleil, style cinématique)" },
  { id: "video", label: "🎬 Vidéo", placeholder: "Décrivez la vidéo… (ex. les vagues d'Essaouira au ralenti)" },
  { id: "film", label: "🎞️ Film", placeholder: "Décrivez le court-métrage en code (sujet, 9:16 ou 16:9, 15–45 s)… ou choisissez parmi 157 styles sur la page Films" },
];


const PROVIDER_LABELS: Record<string, string> = {
  pollinations: "Pollinations",
  gemini: "Gemini",
  groq: "Groq",
  openrouter: "OpenRouter",
  cerebras: "Cerebras",
  mistral: "Mistral",
  nvidia: "NVIDIA",
  sambanova: "SambaNova",
  ovh: "OVHcloud",
  llm7: "LLM7",
  vllm: "vLLM (Python GPU)",
  custom: "Custom",
};

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

function loadConversations(): Conversation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && Array.isArray(item.messages))
      .map((item: Conversation) =>
        migrateConversation<Message, Conversation>({
          ...item,
          // an answer cut by a reload is not still coming
          messages: item.messages.map((message) => (message.pending ? { ...message, pending: false, status: undefined } : message)),
        }),
      );
  } catch {
    return [];
  }
}

/* Only the newest page is sent back in full — older versions are dead weight
   for the model (and for free providers' token limits). Documents go in as
   text; pictures only for the two latest turns that have some. */
const HTML_FENCE = /```html[^\n]*\n[\s\S]*?(?:```|$)/gi;
async function toWire(history: Message[], videoAssets: Record<string, string>) {
  const sent = history.filter((message) => (message.content || message.attachments?.length) && !message.pending);
  const latestSite = [...sent].reverse().find((message) => message.role === "assistant" && /```html/i.test(message.content))?.id;
  const pictureTurns = sent
    .filter((message) => message.role === "user" && message.attachments?.some((item) => item.kind === "image"))
    .slice(-2)
    .map((message) => message.id);
  return Promise.all(
    sent.map(async ({ id, role, content, attachments }) => {
      let text =
        role === "assistant" && id !== latestSite
          ? content.replace(HTML_FENCE, "```html\n<!-- an earlier version of the page, replaced by a newer one -->\n```")
          : content;
      if (role !== "user" || !attachments?.length) return { role, content: text };
      for (const file of attachments.filter((item) => item.kind === "file")) {
        const data = await loadAttachment(file.id);
        text += `\n\n[Attached file: ${file.name}]\n<<<\n${data ?? "(this file is no longer stored in this browser)"}\n>>>`;
        if (videoAssets[file.name]) text += `\nVideo URL: ${videoAssets[file.name]}`;
      }
      const pictures = attachments.filter((item) => item.kind === "image");
      if (!pictures.length) return { role, content: text.trim() };
      if (!pictureTurns.includes(id)) return { role, content: `${text}\n[${pictures.length} picture(s) sent earlier]`.trim() };
      const urls = (await Promise.all(pictures.map((item) => loadAttachment(item.id)))).filter((url): url is string => Boolean(url));
      if (!urls.length) return { role, content: `${text}\n[the pictures are no longer stored in this browser]`.trim() };
      return { role, content: [{ type: "text", text: text.trim() }, ...urls.map((url) => ({ type: "image_url", image_url: { url } }))] };
    }),
  );
}

/* Read aloud with the browser's own voices (free, works offline on phones). */
function speak(text: string, onEnd: () => void): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const clean = text
    .replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\[(\d+)\]/g, " ")
    .replace(/[*_`#>|~]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4000);
  if (!clean) return false;
  const lang = /[\u0600-\u06ff]/.test(clean) ? "ar" : /\b(le|la|les|est|une|des|pour|avec|vous|nous)\b|[éèêàçù]/i.test(clean) ? "fr" : "en";
  const utterance = new SpeechSynthesisUtterance(clean);
  const voice = window.speechSynthesis.getVoices().find((item) => item.lang.toLowerCase().startsWith(lang));
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? (lang === "ar" ? "ar-SA" : lang === "fr" ? "fr-FR" : "en-US");
  utterance.onend = onEnd;
  utterance.onerror = onEnd;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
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

function PencilSquareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L10 16l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function MagnifierIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function LogOutIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 7V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2" />
      <path d="M17 12h5M19.5 9.5 22 12l-2.5 2.5" />
    </svg>
  );
}

function MediaImageIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.4" />
      <path d="m21 15-4.5-4.5a2 2 0 0 0-2.8 0L9 15" />
    </svg>
  );
}

function KeyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="7.5" cy="15.5" r="4" />
      <path d="m10.5 12.5 9-9M17 6l3 3M14 9l2.5 2.5" />
    </svg>
  );
}

function TagIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
      <circle cx="7.5" cy="7.5" r="1.3" />
    </svg>
  );
}

function BrainIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9.5 4.5A2.8 2.8 0 0 0 6.7 7.3 3 3 0 0 0 4.2 10a3 3 0 0 0 .9 3.4 3 3 0 0 0-.4 2.6 3 3 0 0 0 2.5 2.5A3 3 0 0 0 10.2 21a3 3 0 0 0 1.8-.9V6.4a2.9 2.9 0 0 0-2.5-1.9Z" />
      <path d="M14.5 4.5A2.8 2.8 0 0 1 17.3 7.3a3 3 0 0 1 2.5 2.7 3 3 0 0 1-.9 3.4 3 3 0 0 1 .4 2.6 3 3 0 0 1-2.5 2.5A3 3 0 0 1 13.8 21a3 3 0 0 1-1.8-.9" />
    </svg>
  );
}

function PanelLeftIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M9 4v16" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </svg>
  );
}

function ForkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="6" cy="5" r="2.2" />
      <circle cx="18" cy="5" r="2.2" />
      <circle cx="12" cy="19" r="2.2" />
      <path d="M6 7.2v1.3a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V7.2M12 11.5v5.3" />
    </svg>
  );
}

function BranchSwitch({ index, total, onMove }: { index: number; total: number; onMove: (delta: number) => void }) {
  if (total < 2) return null;
  return (
    <span className="rt-branch" aria-label={`Version ${index + 1} of ${total}`}>
      <button type="button" aria-label="Previous version" disabled={index <= 0} onClick={() => onMove(-1)}>
        ‹
      </button>
      <span>
        {index + 1}/{total}
      </span>
      <button type="button" aria-label="Next version" disabled={index >= total - 1} onClick={() => onMove(1)}>
        ›
      </button>
    </span>
  );
}

function AttachmentView({ item, data }: { item: Attachment; data?: string }) {
  const [url, setUrl] = useState(data ?? "");
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (data || item.kind !== "image") return;
    let alive = true;
    void loadAttachment(item.id).then((value) => {
      if (alive && value) setUrl(value);
    });
    return () => {
      alive = false;
    };
  }, [item.id, item.kind, data]);
  if (item.kind === "image") {
    return url ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="rt-att-img" data-big={big ? "true" : undefined} src={url} alt={item.name} title={item.name} onClick={() => setBig(!big)} />
    ) : (
      <span className="rt-att-file">🖼️ {item.name}</span>
    );
  }
  return (
    <span className="rt-att-file" title={item.name}>
      📄 <span>{item.name}</span>
      <i>{item.chars ? `${Math.round(item.chars / 100) / 10}k chars` : sizeLabel(item.size)}</i>
    </span>
  );
}

function Sources({ sources, query }: { sources: Source[]; query?: string }) {
  return (
    <div className="rt-sources">
      <span className="rt-sources-q">{query ? `🌐 “${query}”` : "🔗 Links read"}</span>
      {sources.length ? (
        sources.map((source) => (
          <a key={source.n} className="rt-source" href={source.url} target="_blank" rel="noreferrer noopener" title={source.title}>
            <b>{source.n}</b>
            <span>{source.kind === "wiki" ? "Wikipedia" : source.site || source.url.replace(/^https?:\/\//, "").split("/")[0]}</span>
            <em>{source.title}</em>
          </a>
        ))
      ) : (
        <span className="rt-faint">nothing found</span>
      )}
    </div>
  );
}

function UserMessage({
  message,
  version,
  busy,
  onMove,
  onEdit,
}: {
  message: Message;
  version: { index: number; total: number };
  busy: boolean;
  onMove: (delta: number) => void;
  onEdit: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [copied, setCopied] = useState(false);
  return (
    <div className="rt-msg rt-msg--user">
      {message.attachments?.length ? (
        <div className="rt-atts">
          {message.attachments.map((item) => (
            <AttachmentView key={item.id} item={item} />
          ))}
        </div>
      ) : null}
      {editing ? (
        <form
          className="rt-edit"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.trim() && !message.attachments?.length) return;
            setEditing(false);
            onEdit(draft);
          }}
        >
          <textarea className="rt-input rt-textarea" value={draft} rows={Math.min(10, Math.max(2, draft.split("\n").length))} onChange={(event) => setDraft(event.target.value)} autoFocus />
          <div className="rt-form-actions">
            <span className="rt-faint">A new version is added — the old one stays (‹ ›).</span>
            <span className="rt-site-spacer" />
            <button type="button" className="rt-btn rt-btn--sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button type="submit" className="rt-btn rt-btn--sm rt-btn--primary" disabled={busy}>
              Save &amp; send
            </button>
          </div>
        </form>
      ) : message.content ? (
        <div className="rt-bubble">{message.content}</div>
      ) : null}
      {!editing ? (
        <div className="rt-actions rt-actions--user">
          <BranchSwitch index={version.index} total={version.total} onMove={onMove} />
          <button
            type="button"
            className="rt-act"
            title="Edit and send again"
            aria-label="Edit"
            disabled={busy}
            onClick={() => {
              setDraft(message.content);
              setEditing(true);
            }}
          >
            ✏️
          </button>
          {message.content ? (
            <button
              type="button"
              className="rt-act"
              title="Copy"
              aria-label="Copy"
              onClick={() => {
                void navigator.clipboard?.writeText(message.content).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1400);
                });
              }}
            >
              {copied ? "✓" : <CopyIcon />}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function AssistantMessage({
  message,
  version,
  last,
  busy,
  onMove,
  onRetry,
  onRegenerate,
  onFork,
  onMedia,
  onPublished,
  onFix,
  onCode,
  onSidePreview,
}: {
  message: Message;
  version: { index: number; total: number };
  last: boolean;
  busy: boolean;
  onMove: (delta: number) => void;
  onRetry: () => void;
  onRegenerate: () => void;
  onFork: () => void;
  onMedia: (messageId: string, index: number, result: MediaResult) => void;
  onPublished: (messageId: string, index: number, url: string) => void;
  onFix: (text: string) => void;
  onCode: (messageId: string, index: number, code: string) => void;
  onSidePreview: (code: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const name = message.meta?.provider ? PROVIDER_LABELS[message.meta.provider] ?? message.meta.provider : "";
  const pending = Boolean(message.pending);
  const citations = useMemo(
    () => (message.sources?.length ? Object.fromEntries(message.sources.map((source) => [source.n, source.url])) : null),
    [message.sources],
  );
  useEffect(() => () => {
    if (speaking) window.speechSynthesis?.cancel();
  }, [speaking]);
  const renderBlock: BlockRenderer = (lang, code, closed, index) => {
    if (lang === "tool") {
      return <ToolBlock key={index} id={code} />;
    }
    if ((lang === "html" || lang === "htm" || !lang) && /^\s*(?:<!--[\s\S]*?-->\s*)?<(?:!doctype\s+html|html[\s>])/i.test(code)) {
      return (
        <SiteBlock
          code={code}
          closed={closed}
          pending={pending}
          published={message.sites?.[index]}
          onPublished={(url) => onPublished(message.id, index, url)}
          onFix={busy ? undefined : onFix}
          onCode={pending ? undefined : (next) => onCode(message.id, index, next)}
          onSide={onSidePreview}
        />
      );
    }
    if (lang === "barcode") {
      return <BarcodeBlock key={index} code={code} closed={closed} />;
    }
    if (lang === "sheet" || lang === "csv-sheet") {
      return <SheetBlock key={index} code={code} />;
    }
    if (lang === "board" || lang === "whiteboard") {
      return <BoardBlock key={index} code={code} />;
    }
    if (lang === "chart" || lang === "data-chart") {
      return <ChartBlock key={index} code={code} />;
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
    const artifact = artifactKind(lang, code);
    if (artifact) {
      return (
        <ArtifactBlock
          kind={artifact}
          code={code}
          closed={closed}
          pending={pending}
          published={message.sites?.[index]}
          onPublished={(url) => onPublished(message.id, index, url)}
        />
      );
    }
    return null;
  };
  return (
    <div className="rt-msg rt-msg--assistant">
      {message.sources || message.query !== undefined ? <Sources sources={message.sources ?? []} query={message.query} /> : null}
      {message.reasoning ? (
        <details className="rt-thinking">
          <summary>{message.pending && !message.content ? "Thinking…" : "Thoughts"}</summary>
          <div>{message.reasoning}</div>
        </details>
      ) : null}
      <div className="rt-bubble">
        {message.content ? (
          <CitationContext.Provider value={citations}>
            <RichText text={message.content} renderBlock={renderBlock} />
          </CitationContext.Provider>
        ) : null}
        {message.pending && !message.content ? (
          message.status ? (
            <span className="rt-status">
              <span className="rt-spin" aria-hidden /> {message.status}
            </span>
          ) : (
            <span className="rt-typing" aria-label="Writing">
              <i />
              <i />
              <i />
            </span>
          )
        ) : null}
        {message.error ? <p className="rt-error" style={{ margin: message.content ? "8px 0 0" : 0 }}>⚠ {message.error}</p> : null}
      </div>
      <div className="rt-meta">
        {name ? (
          <span>
            {message.pending ? "Asking" : "via"} <b style={{ color: "var(--tx2)" }}>{name}</b> · {message.meta?.model}
            {message.meta?.ms ? ` · ${(message.meta.ms / 1000).toFixed(1)}s` : ""}
            {message.assistant ? ` · ${message.assistant}` : ""}
          </span>
        ) : null}
        {message.meta?.swappedFrom ? (
          <span className="rt-meta-fallback" title="This free model was busy at its host, so OpenRouter answered with another free model.">
            ↪ {message.meta.swappedFrom.replace(/:free$/, "")} was busy — another free model answered
          </span>
        ) : null}
        {message.meta?.notice ? <span className="rt-meta-fallback">ⓘ {message.meta.notice}</span> : null}
        {message.meta?.fallbacks.map((fallback, index) => (
          <span key={index} className="rt-meta-fallback" title={fallback.error}>
            ↪ {PROVIDER_LABELS[fallback.provider] ?? fallback.provider} skipped ({fallback.error.slice(0, 60)}
            {fallback.error.length > 60 ? "…" : ""})
          </span>
        ))}
        {message.stopped ? <span>Stopped</span> : null}
      </div>
      {!pending ? (
        <div className="rt-actions">
          <BranchSwitch index={version.index} total={version.total} onMove={onMove} />
          {message.content ? (
            <button
              type="button"
              className="rt-act"
              title="Copy"
              aria-label="Copy"
              onClick={() => {
                void navigator.clipboard?.writeText(message.content).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1400);
                });
              }}
            >
              {copied ? "✓" : <CopyIcon />}
            </button>
          ) : null}
          <button type="button" className="rt-act" title="Regenerate — a new version, the old one stays" aria-label="Regenerate" disabled={busy} onClick={onRegenerate}>
            🔄
          </button>
          {message.content ? (
            <button
              type="button"
              className="rt-act"
              title={speaking ? "Stop reading" : "Read aloud"}
              aria-label="Read aloud"
              aria-pressed={speaking}
              onClick={() => {
                if (speaking) {
                  window.speechSynthesis?.cancel();
                  setSpeaking(false);
                } else if (speak(message.content, () => setSpeaking(false))) setSpeaking(true);
              }}
            >
              {speaking ? "⏹" : "🔊"}
            </button>
          ) : null}
          <button type="button" className="rt-act" title="Fork — continue from here in a new chat" aria-label="Fork" disabled={busy} onClick={onFork}>
            <ForkIcon />
          </button>
          {message.error && last ? (
            <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={onRetry} disabled={busy}>
              Retry
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function extractHtml(content: string): string | null {
  const m = content.match(/```html[^\n]*\n([\s\S]*?)(?:```|$)/i);
  return m ? m[1] : null;
}
function previewTitle(html: string): string {
  const t = html.match(/<title[^>]*>([^<]{1,80})<\/title>/i)?.[1]?.trim();
  return t || "مشروع";
}

export function ChatClient() {
  const me = useSession().me;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";
  const firstName = (me?.name ?? "").trim().split(/\s+/)[0] ?? "";
  const isAdmin = me?.role === "admin";
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [model, setModel] = useState("auto");
  const [mode, setMode] = useState<Mode>("auto");
  const [web, setWeb] = useState(false);
  const [input, setInput] = useState("");
  const prefill = useRef<ChatPrefill | null>(null);
  const [files, setFiles] = useState<Prepared[]>([]);
  const [videoAssets, setVideoAssets] = useState<Record<string, string>>({});
  const [fileError, setFileError] = useState("");
  const [busy, setBusy] = useState(false);
  /* لوحة الجنب (2026-11-23، طلب المالك بصورة Arena) : المشروع المبني كيبان
     جنب الشات في لوحة معاينة دائمة، ماشي غير وسط المحادثة. */
  const [preview, setPreview] = useState<{ html: string; title: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  /* « شاهد الswarm يعاود يبني الموقع » — deterministic DOM replay of the built page (clean-room).
     ON = the iframe reloads with the replay player injected; OFF = back to the live page. */
  const [replayMode, setReplayMode] = useState(false);
  /* "TV" = a 1920×1080 logical viewport scaled down to fit the pane (dpr-safe), via ResizeObserver. */
  const tvWrapRef = useRef<HTMLDivElement>(null);
  const [tvScale, setTvScale] = useState(0.6);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "phone" | "tablet" | "tv">("desktop");
  useEffect(() => {
    if (previewDevice !== "tv") return;
    const el = tvWrapRef.current;
    if (!el) return;
    const update = () => setTvScale(Math.min(1, el.clientWidth / 1920));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [previewDevice]);
  const [previewPublishing, setPreviewPublishing] = useState(false);
  const pendingSiteIds = useRef(new Set<string>());
  const autoOpenedId = useRef<string | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [sideCollapsed, setSideCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("zin-side-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const toggleSide = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth <= 820) {
      setSideOpen((open) => !open);
      return;
    }
    setSideCollapsed((collapsed) => {
      try {
        localStorage.setItem("zin-side-collapsed", collapsed ? "0" : "1");
      } catch {
        /* stockage indisponible */
      }
      return !collapsed;
    });
  }, []);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && (event.key === "j" || event.key === "J")) {
        event.preventDefault();
        setAskOpen((v) => !v);
      } else if (event.key === "Escape") {
        setAskOpen(false);
        setBellOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const toggleBell = useCallback(async () => {
    const opening = !bellOpen;
    setBellOpen(opening);
    if (opening && me?.role === "admin" && audit === null) {
      try {
        const res = await fetch("/api/admin/audit?limit=5");
        const data = (await res.json().catch(() => ({}))) as { entries?: AuditEntry[] };
        setAudit(Array.isArray(data.entries) ? data.entries : []);
      } catch {
        setAudit([]);
      }
    }
  }, [bellOpen, me?.role, audit]);
  const [search, setSearch] = useState("");
  const [customAssistants, setCustomAssistants] = useState<Assistant[]>([]);
  const [customPrompts, setCustomPrompts] = useState<SavedPrompt[]>([]);
  const [draftAssistantId, setDraftAssistantId] = useState(DEFAULT_ASSISTANT_ID);
  const [dialog, setDialog] = useState<null | "assistants" | "prompts" | "tools" | "recap">(null);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [filling, setFilling] = useState<SavedPrompt | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; url?: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [sharing, setSharing] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);
  const stickRef = useRef(true);
  const [loaded, setLoaded] = useState(false);

  const notify = useCallback((text: string, url?: string) => {
    setToast({ text, url });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.url ? 9000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const saved = loadConversations();
    setConversations(saved);
    setCurrentId(saved[0]?.id ?? null);
    setModel(localStorage.getItem(MODEL_KEY) || "auto");
    const savedMode = localStorage.getItem(MODE_KEY);
    if (MODES.some((item) => item.id === savedMode)) setMode(savedMode as Mode);
    setWeb(localStorage.getItem(WEB_KEY) === "1");
    setDraftAssistantId(localStorage.getItem(ASSISTANT_KEY) || DEFAULT_ASSISTANT_ID);
    setCustomAssistants(loadAssistants());
    setCustomPrompts(loadPrompts());
    /* another page (Leads, Insta…) opened the chat with a message ready: a new chat for it */
    try {
      const raw = sessionStorage.getItem(CHAT_PREFILL_KEY);
      if (raw) {
        sessionStorage.removeItem(CHAT_PREFILL_KEY);
        const data = JSON.parse(raw) as ChatPrefill;
        if (typeof data?.text === "string" && data.text.trim()) {
          setCurrentId(null);
          setInput(data.text);
          if (data.mode && MODES.some((item) => item.id === data.mode)) setMode(data.mode as Mode);
          /* documents handed over with the message (a film style prompt…) become file chips */
          const handed = (Array.isArray(data.files) ? data.files : [])
            .filter((file) => file && typeof file.name === "string" && typeof file.text === "string" && file.text.trim())
            .slice(0, MAX_FILES)
            .map(
              (file): Prepared => ({
                meta: { id: uid(), kind: "file", name: file.name.slice(0, 120), type: "text/plain", size: new Blob([file.text]).size, chars: file.text.length },
                data: file.text,
              }),
            );
          if (handed.length) setFiles(handed);
          prefill.current = data;
        }
      }
    } catch {
      /* nothing handed over */
    }
    setLoaded(true);
    fetch("/api/router/models", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) throw new Error("Sign in again to use the chat.");
        if (!response.ok) throw new Error(`Could not load models (${response.status})`);
        setCatalog(await response.json());
      })
      .catch((error: Error) => setCatalogError(error.message));
  }, []);

  /* A saved choice that is no longer offered (a paid provider or a model removed after
     testing) goes back to Auto, so the picker always shows what will really answer. */
  useEffect(() => {
    if (!catalog || model === "auto") return;
    const offered = catalog.providers.some((provider) => provider.models.some((item) => `${provider.id}/${item}` === model));
    if (!offered) setModel("auto");
  }, [catalog, model]);

  /* Saved after every change, but never in the middle of a streamed answer —
     and only once the saved chats are in state (the first render's empty list
     must not overwrite them). */
  const storageWarned = useRef(false);
  useEffect(() => {
    if (!loaded || busy) return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(conversations.slice(0, MAX_CONVERSATIONS)));
    } catch {
      if (!storageWarned.current) {
        storageWarned.current = true;
        notify("This browser's storage is full — delete old chats or download a backup (⬇ Backup).");
      }
    }
  }, [conversations, busy, loaded, notify]);

  useEffect(() => {
    if (loaded) localStorage.setItem(MODEL_KEY, model);
  }, [model, loaded]);
  useEffect(() => {
    if (loaded) localStorage.setItem(MODE_KEY, mode);
  }, [mode, loaded]);
  useEffect(() => {
    if (loaded) localStorage.setItem(WEB_KEY, web ? "1" : "0");
  }, [web, loaded]);
  useEffect(() => {
    if (loaded) localStorage.setItem(ASSISTANT_KEY, draftAssistantId);
  }, [draftAssistantId, loaded]);

  const current = useMemo(() => conversations.find((conversation) => conversation.id === currentId) ?? null, [conversations, currentId]);
  const children = useMemo(() => childrenOf(current?.messages ?? []), [current?.messages]);
  const path = useMemo(() => pathTo(current?.messages ?? [], current?.leafId), [current?.messages, current?.leafId]);
  useEffect(() => {
    const msgs = current?.messages ?? [];
    for (const m of msgs) if (m.pending && /```html/i.test(m.content)) pendingSiteIds.current.add(m.id);
    const latest = [...msgs].reverse().find((m) => m.role === "assistant" && !m.pending && /```html/i.test(m.content));
    if (!latest || !pendingSiteIds.current.has(latest.id) || autoOpenedId.current === latest.id) return;
    const code = extractHtml(latest.content);
    if (!code) return;
    autoOpenedId.current = latest.id;
    pendingSiteIds.current.delete(latest.id);
    setPreview({ html: code, title: previewTitle(code) });
    setPreviewOpen(true);
  }, [current?.messages]);

  const assistants = useMemo(() => [DEFAULT_ASSISTANT, ...customAssistants, ...BUILTIN_ASSISTANTS], [customAssistants]);
  const assistantId = current ? current.assistantId ?? DEFAULT_ASSISTANT_ID : draftAssistantId;
  const assistant = assistants.find((item) => item.id === assistantId) ?? DEFAULT_ASSISTANT;

  /* QR d'agent (0cz158) : /chat?agent=<id> — le lien que chaque QR code ouvre.
     Le scan d'un téléphone arrive ici et présélectionne CET agent, sans chercher
     dans le menu. Un id inconnu est ignoré (l'assistant par défaut reste). */
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("agent");
    if (wanted && assistants.some((item) => item.id === wanted)) setDraftAssistantId(wanted);
    // une seule fois au montage : le paramètre fait foi sur le choix mémorisé
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const prompts = useMemo(() => [...customPrompts, ...BUILTIN_PROMPTS], [customPrompts]);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread && stickRef.current) thread.scrollTop = thread.scrollHeight;
  }, [path]);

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

  const audioToneRef = useRef<{ wpm: number; loudness: number; silenceRatio: number; durationSec: number } | null>(null);
  /** Asks for an answer under parentId (a user message) and streams it in. */
  const run = useCallback(
    async (conversation: Conversation, parentId: string, runMode: Mode) => {
      const reply: Message = {
        id: uid(),
        parentId,
        role: "assistant",
        content: "",
        pending: true,
        createdAt: Date.now(),
        meta: { fallbacks: [] },
        ...(assistant.id !== DEFAULT_ASSISTANT_ID ? { assistant: `${assistant.emoji} ${assistant.name}` } : {}),
      };
      const conversationId = conversation.id;
      const history = pathTo(conversation.messages, parentId);
      setConversations((previous) => {
        const others = previous.filter((item) => item.id !== conversationId);
        return [{ ...conversation, model, updatedAt: Date.now(), leafId: reply.id, messages: [...conversation.messages, reply] }, ...others];
      });
      setCurrentId(conversationId);
      setBusy(true);
      stickRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      const patch = (fn: (message: Message) => Message) => patchMessage(conversationId, reply.id, fn);

      try {
        const messages = await toWire(history, videoAssets);
        const response = await fetch("/api/router/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            mode: runMode,
            messages,
            web,
            ...(assistant.temperature !== undefined ? { temperature: assistant.temperature } : {}),
            ...(assistant.instructions ? { assistant: { name: assistant.name, instructions: assistant.instructions, tools: assistant.tools } } : {}),
            ...(audioToneRef.current ? { audioTone: audioToneRef.current } : {}),
          }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const detail =
            response.status === 401
              ? "Your session ended — sign in again."
              : response.status === 413
                ? "The pictures and files are too big to send together — remove some and try again."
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
              case "status":
                patch((message) => ({ ...message, status: String(event.text) }));
                break;
              case "sources":
                patch((message) => ({
                  ...message,
                  status: undefined,
                  sources: Array.isArray(event.items) ? (event.items as Source[]) : [],
                  ...(event.query ? { query: String(event.query) } : {}),
                }));
                break;
              case "notice":
                patch((message) => ({ ...message, meta: { ...message.meta!, notice: String(event.text) } }));
                break;
              case "tokens":
                window.dispatchEvent(new CustomEvent("zin:tokens", { detail: Number(event.balance) }));
                break;
              case "route":
                patch((message) => ({
                  ...message,
                  status: undefined,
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
                patch((message) => ({ ...message, status: undefined, content: message.content + String(event.text) }));
                break;
              case "done":
                patch((message) => ({ ...message, pending: false, meta: { ...message.meta!, ms: Number(event.ms) } }));
                break;
              case "error":
                patch((message) => ({ ...message, pending: false, status: undefined, error: String(event.error) }));
                break;
            }
          }
        }
        patch((message) => (message.pending ? { ...message, pending: false, status: undefined } : message));
      } catch (error) {
        if (controller.signal.aborted) patch((message) => ({ ...message, pending: false, status: undefined, stopped: true }));
        else patch((message) => ({ ...message, pending: false, status: undefined, error: "Lost the connection — try again." }));
        void error;
      } finally {
        abortRef.current = null;
        setBusy(false);
      }
    },
    [model, web, assistant, patchMessage],
  );

  /* 🧰 Outils intégrés : l'outil s'ouvre dans la conversation, sans appel modèle
     (déterministe, gratuit, instantané). Utilisé par la reconnaissance
     d'intention dans send() et par le catalogue du bouton 🧰. */
  const openTool = useCallback(
    (tool: ChatTool, userText?: string) => {
      if (busy) return;
      const base: Conversation = current ?? {
        id: uid(),
        title: "",
        updatedAt: Date.now(),
        model,
        messages: [],
        v: 2,
        ...(draftAssistantId !== DEFAULT_ASSISTANT_ID ? { assistantId: draftAssistantId } : {}),
      };
      let messages = base.messages;
      let tip = path.length ? path[path.length - 1] : undefined;
      if (current && tip && tip.role === "assistant" && !tip.content && !tip.pending) {
        messages = withoutBranch(messages, tip.id);
        tip = path.length > 1 ? path[path.length - 2] : undefined;
      }
      const asked = (userText ?? `${tool.icon} Ouvrir : ${tool.name}`).trim();
      const user: Message = { id: uid(), parentId: tip?.id ?? null, role: "user", content: asked, createdAt: Date.now() };
      const intro = /[\u0600-\u06FF]/.test(asked)
        ? `إليك **${tool.name}** — يفتح مباشرة هنا، مجانًا وبدون حساب. ${tool.does} ملفاتك تبقى على جهازك.`
        : /(je|tu|veux|montage|éditer|editer|créer|creer|fichier|tableau)/i.test(asked)
          ? `Voici **${tool.name}** — il s'ouvre directement ici, gratuit et sans compte. ${tool.does} Tes fichiers restent sur ton appareil.`
          : `Here is **${tool.name}** — it opens right here, free, no account. ${tool.does} Your files stay on your device.`;
      const reply: Message = {
        id: uid(),
        parentId: user.id,
        role: "assistant",
        content: `${intro}\n\n\`\`\`tool\n${tool.id}\n\`\`\``,
        createdAt: Date.now(),
      };
      const title = base.messages.length ? base.title : asked.slice(0, 70);
      stickRef.current = true;
      setConversations((previous) => [
        { ...base, title, updatedAt: Date.now(), leafId: reply.id, messages: [...messages, user, reply] },
        ...previous.filter((item) => item.id !== base.id),
      ]);
      setCurrentId(base.id);
      setSideOpen(false);
    },
    [busy, current, draftAssistantId, model, path],
  );

  const send = useCallback(
    async (text: string, sendMode: Mode = mode) => {
      const content = text.trim();
      if ((!content && !files.length) || busy) return;
      /* 🧰 Intention-outil (déterministe, FR/EN/AR/Darija) : « je veux monter
         une vidéo », « بغيت نمونطي فيديو »… → la page de l'outil s'ouvre dans
         le chat, sans passer par un modèle. Mode Auto sans fichiers seulement —
         un mode explicite (Site, Image…) garde son comportement. */
      if (!files.length && sendMode === "auto") {
        const tool = matchToolIntent(content);
        if (tool) {
          setInput("");
          setFileError("");
          openTool(tool, content);
          return;
        }
      }
      const attachments = files.map((file) => file.meta);
      try {
        await Promise.all(files.map((file) => saveAttachment(file.meta.id, file.data)));
      } catch {
        setFileError("This browser refused to store the files — try again without them.");
        return;
      }
      const base: Conversation = current ?? {
        id: uid(),
        title: "",
        updatedAt: Date.now(),
        model,
        messages: [],
        v: 2,
        ...(draftAssistantId !== DEFAULT_ASSISTANT_ID ? { assistantId: draftAssistantId } : {}),
      };
      /* a failed, empty answer at the end is dropped rather than kept above the new question */
      let messages = base.messages;
      let tip = path.length ? path[path.length - 1] : undefined;
      if (current && tip && tip.role === "assistant" && !tip.content && !tip.pending) {
        messages = withoutBranch(messages, tip.id);
        tip = path.length > 1 ? path[path.length - 2] : undefined;
      }
      const user: Message = {
        id: uid(),
        parentId: tip?.id ?? null,
        role: "user",
        content,
        createdAt: Date.now(),
        ...(attachments.length ? { attachments } : {}),
      };
      const title = base.messages.length ? base.title : (content || attachments[0]?.name || "New chat").slice(0, 70);
      setInput("");
      setFiles([]);
      setVideoAssets({});
      setFileError("");
      setSideOpen(false);
      void run({ ...base, title, messages: [...messages, user] }, user.id, sendMode);
    },
    [busy, current, draftAssistantId, files, mode, model, openTool, path, run],
  );

  const retry = useCallback(
    (failed: Message) => {
      if (!current || busy || !failed.parentId) return;
      const messages = failed.content ? current.messages : withoutBranch(current.messages, failed.id);
      void run({ ...current, messages }, failed.parentId, mode);
    },
    [busy, current, mode, run],
  );

  const regenerate = useCallback(
    (message: Message) => {
      if (!current || busy || !message.parentId) return;
      void run(current, message.parentId, mode);
    },
    [busy, current, mode, run],
  );

  const editMessage = useCallback(
    (message: Message, text: string) => {
      if (!current || busy) return;
      const user: Message = {
        id: uid(),
        parentId: message.parentId ?? null,
        role: "user",
        content: text.trim(),
        createdAt: Date.now(),
        ...(message.attachments?.length ? { attachments: message.attachments } : {}),
      };
      void run({ ...current, messages: [...current.messages, user] }, user.id, mode);
    },
    [busy, current, mode, run],
  );

  const moveVersion = useCallback(
    (message: Message, delta: number) => {
      if (!current || busy) return;
      const versions = versionsOf(children, message);
      const target = versions[versions.findIndex((item) => item.id === message.id) + delta];
      if (!target) return;
      const leafId = newestLeaf(children, target.id);
      setConversations((previous) => previous.map((conversation) => (conversation.id === current.id ? { ...conversation, leafId } : conversation)));
    },
    [busy, children, current],
  );

  const fork = useCallback(
    (message: Message) => {
      if (!current || busy) return;
      const branch = pathTo(current.messages, message.id).map((item) => ({ ...item, pending: false, status: undefined }));
      const copy: Conversation = {
        id: uid(),
        title: `🔀 ${current.title}`.slice(0, 80),
        updatedAt: Date.now(),
        model: current.model,
        messages: branch,
        leafId: message.id,
        v: 2,
        ...(current.assistantId ? { assistantId: current.assistantId } : {}),
      };
      setConversations((previous) => [copy, ...previous]);
      setCurrentId(copy.id);
      notify("Forked: this branch continues in a new chat.");
    },
    [busy, current, notify],
  );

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
  /* the page's code changed in place (real photos swapped in) */
  const onCode = useCallback(
    (messageId: string, index: number, code: string) =>
      patchMessage(currentConversationId, messageId, (message) => ({ ...message, content: replaceFence(message.content, index, code) })),
    [currentConversationId, patchMessage],
  );

  /* ── attachments ── */
  const addFiles = useCallback(
    async (list: FileList | File[]) => {
      setFileError("");
      let count = files.length;
      let pictures = files.filter((file) => file.meta.kind === "image").length;
      for (const file of [...list]) {
        if (count >= MAX_FILES) {
          setFileError(`${MAX_FILES} files per message at most.`);
          break;
        }
        const isPicture = /^image\//.test(file.type) || /\.(heic|heif)$/i.test(file.name);
        if (isPicture && pictures >= MAX_IMAGES) {
          setFileError(`${MAX_IMAGES} pictures per message at most.`);
          continue;
        }
        try {
          const isVideo = /^video\//.test(file.type || "") || /\.(mp4|m4v|webm|mov)$/i.test(file.name);
          const prep = prepareFileExpanded(file);
          const videoUrl =
            isVideo && (mode === "site" || mode === "auto")
              ? (async () => {
                  try {
                    const source = await compressForSite(file).catch(() => file);
                    const { url } = await uploadMedia(source);
                    return url;
                  } catch (uploadError) {
                    console.warn("[video] upload failed:", uploadError instanceof Error ? uploadError.message : uploadError);
                    setFileError("Vidéo : le site ne pourra pas inclure le fichier (upload impossible). Les frames restent disponibles pour l'analyse.");
                    return null;
                  }
                })()
              : Promise.resolve(null);
          const [preparedList, uploadedUrl] = await Promise.all([prep, videoUrl]);
          if (uploadedUrl) setVideoAssets((previous) => ({ ...previous, [file.name]: uploadedUrl }));
          for (const prepared of preparedList) {
            count++;
            if (prepared.meta.kind === "image") pictures++;
            setFiles((previous) => [...previous, prepared]);
          }
        } catch (error) {
          setFileError(error instanceof Error ? error.message : String(error));
        }
      }
      setTimeout(() => textareaRef.current?.focus(), 0);
    },
    [files, mode],
  );

  /* ── prompts: / menu and {{variables}} ── */
  const slashQuery = /^\/([\w-]*)$/.exec(input)?.[1];
  const slashItems = useMemo(() => {
    if (slashQuery === undefined) return [];
    const query = slashQuery.toLowerCase();
    return prompts.filter((prompt) => prompt.command.startsWith(query) || prompt.name.toLowerCase().includes(query)).slice(0, 8);
  }, [prompts, slashQuery]);
  useEffect(() => setSlashIndex(0), [slashQuery]);

  const applyPrompt = useCallback((prompt: SavedPrompt) => {
    setDialog(null);
    if (promptVariables(prompt.text).length) {
      setFilling(prompt);
      setInput("");
    } else {
      setFilling(null);
      setInput(fillPrompt(prompt.text, {}));
      setTimeout(() => textareaRef.current?.focus(), 0);
    }
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashQuery !== undefined) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const size = Math.max(slashItems.length, 1);
        setSlashIndex((index) => (index + (event.key === "ArrowDown" ? 1 : size - 1)) % size);
        return;
      }
      if ((event.key === "Enter" || event.key === "Tab") && slashItems[slashIndex]) {
        event.preventDefault();
        applyPrompt(slashItems[slashIndex]);
        return;
      }
      if (event.key === "Escape") {
        setInput("");
        return;
      }
    }
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    void send(input);
  };

  /* the handed-over message goes out once the saved chats are loaded */
  useEffect(() => {
    if (!loaded || !prefill.current?.send) return;
    const data = prefill.current;
    prefill.current = null;
    const sendMode = data.mode && MODES.some((item) => item.id === data.mode) ? (data.mode as Mode) : mode;
    void send(data.text, sendMode);
  }, [loaded, send, mode]);

  /* ── chats ── */
  const newChat = () => {
    if (busy) return;
    setCurrentId(null);
    setSideOpen(false);
    setMenuOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const removeConversation = (id: string) => {
    if (busy) return;
    const target = conversations.find((conversation) => conversation.id === id);
    if (target) {
      const unused = new Set(target.messages.flatMap((message) => message.attachments?.map((item) => item.id) ?? []));
      for (const conversation of conversations)
        if (conversation.id !== id) for (const message of conversation.messages) for (const item of message.attachments ?? []) unused.delete(item.id);
      void deleteAttachments([...unused]);
    }
    setConversations((previous) => previous.filter((conversation) => conversation.id !== id));
    if (currentId === id) setCurrentId(null);
  };

  const pickAssistant = (id: string) => {
    const picked = assistants.find((item) => item.id === id) ?? DEFAULT_ASSISTANT;
    if (current) {
      setConversations((previous) =>
        previous.map((conversation) => (conversation.id === current.id ? { ...conversation, assistantId: id === DEFAULT_ASSISTANT_ID ? undefined : id } : conversation)),
      );
    }
    setDraftAssistantId(id);
    if (picked.model) setModel(picked.model);
    setDialog(null);
    notify(`${picked.emoji} ${picked.name} is answering${current?.messages.length ? " from now on in this chat" : ""}.`);
  };

  const filesOf = async (list: Conversation[]) => {
    const data: Record<string, string> = {};
    for (const conversation of list)
      for (const message of conversation.messages)
        for (const item of message.attachments ?? []) {
          const value = await loadAttachment(item.id);
          if (value) data[item.id] = value;
        }
    return data;
  };

  const exportCurrent = async (format: "md" | "txt" | "json") => {
    setMenuOpen(false);
    if (!current) return;
    const name = fileSlug(current.title);
    if (format === "md") download(`${name}.md`, toMarkdown(current.title, path), "text/markdown;charset=utf-8");
    else if (format === "txt") download(`${name}.txt`, toText(current.title, path), "text/plain;charset=utf-8");
    else download(`${name}.json`, toBackup([current], await filesOf([current])), "application/json");
  };

  const backupAll = async () => {
    if (!conversations.length) return notify("No chats to back up yet.");
    download(`zin-chats-${new Date().toISOString().slice(0, 10)}.json`, toBackup(conversations, await filesOf(conversations)), "application/json");
  };

  const importFile = async (file: File) => {
    try {
      const parsed = parseImport(JSON.parse(await file.text()));
      for (const [id, data] of Object.entries(parsed.files)) await saveAttachment(id, data).catch(() => undefined);
      const incoming = parsed.conversations.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100);
      setConversations((previous) => [...incoming, ...previous]);
      setCurrentId(incoming[0].id);
      setSideOpen(false);
      notify(
        `Imported ${incoming.length} chat${incoming.length > 1 ? "s" : ""} from ${parsed.source}` +
          (parsed.conversations.length > incoming.length ? ` (the ${incoming.length} newest of ${parsed.conversations.length})` : "") +
          ".",
      );
    } catch (error) {
      notify(error instanceof SyntaxError ? "This is not a JSON file." : error instanceof Error ? error.message : String(error));
    }
  };

  const share = async () => {
    setMenuOpen(false);
    if (!current || sharing) return;
    setSharing(true);
    try {
      const response = await fetch("/api/router/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html: shareHtml(current.title, path) }),
      });
      const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!response.ok || !data?.url) throw new Error(response.status === 401 ? "Sign in again first." : data?.error ?? `Sharing failed (${response.status})`);
      const url = new URL(data.url, window.location.origin).href;
      setConversations((previous) => previous.map((conversation) => (conversation.id === current.id ? { ...conversation, shareUrl: url } : conversation)));
      await navigator.clipboard?.writeText(url).catch(() => undefined);
      notify("Public read-only link (copied):", url);
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error));
    } finally {
      setSharing(false);
    }
  };

  const providers = catalog?.providers ?? [];
  const autoNames = (catalog?.auto ?? []).map((entry) => PROVIDER_LABELS[entry.provider] ?? entry.provider);
  const autoLabel = autoNames.length ? `Auto · ${[...new Set(autoNames)].join(" → ")}` : "Auto";
  const needle = search.trim().toLowerCase();
  const shown = needle
    ? conversations.filter(
        (conversation) => conversation.title.toLowerCase().includes(needle) || conversation.messages.some((message) => message.content.toLowerCase().includes(needle)),
      )
    : conversations;
  const hasPictures = files.some((file) => file.meta.kind === "image");
  const lastId = path.length ? path[path.length - 1].id : "";

  return (
    <div className={`rt-chat${previewOpen && preview ? " rt-chat--preview" : ""}${sideCollapsed ? " rt-chat--side-closed" : ""}`}>
      {sideOpen ? <div className="rt-scrim" onClick={() => setSideOpen(false)} /> : null}
      <aside className="rt-side zxn" data-open={sideOpen} aria-label="Zin — القائمة الجانبية">
        <div className="zxn-brand">
          <span className="zxn-orb" aria-hidden>✺</span>
          <span className="zxn-brand-txt">
            <strong>Zin</strong>
            <small>studio workspace</small>
          </span>
          <button type="button" className="rt-side-collapse" onClick={toggleSide} aria-label="Masquer la barre latérale" title="Masquer la barre latérale">
            <PanelLeftIcon />
          </button>
        </div>
        <button type="button" className="zxn-ask" onClick={() => setAskOpen(true)} title="سول Zin — ⌘J" aria-label="سول Zin — ⌘J">
          <span className="zxn-ask-orb" aria-hidden />
          <span className="zxn-ask-txt">Ask Zin anything…</span>
          <kbd className="zxn-kbd">⌘J</kbd>
        </button>
        <p className="zxn-label">Main</p>
        <button type="button" className="rt-nav-item zxn-primary" onClick={newChat} disabled={busy}>
          <PencilSquareIcon />
          Nouveau chat
        </button>
        <Link href="/copilot" className="rt-nav-item" title="Zin Copilot — la version app : voix, web et écran noir installable sur téléphone">
          <span aria-hidden style={{ fontSize: 18, lineHeight: 1 }}>📱</span>
          Zin Copilot
        </Link>
        <Link href="/media" className="rt-nav-item" title="Galerie d'images et médias vérifiés">
          <MediaImageIcon />
          Galerie d&apos;images
        </Link>
        <Link href="/account" className="rt-nav-item" title="Profil, sécurité et clés de votre compte">
          <KeyIcon />
          Clés API
        </Link>
        <Link href="/billing" className="rt-nav-item">
          <TagIcon />
          Tarifs
        </Link>
        <Link href="/memory" className="rt-nav-item" title="Une mémoire partagée entre tous les modèles">
          <BrainIcon />
          Mémoires
        </Link>
        <SiteMenu variant="nav" />
        {isAdmin ? (
          <>
            <button type="button" className="rt-nav-item zxn-bell-item" onClick={() => void toggleBell()} aria-expanded={bellOpen} title="آخر نشاطات الأدوات — admin فقط">
              <span aria-hidden>🔔</span> الإخطارات <span className="zxn-bell-hint">admin</span>
            </button>
            {bellOpen ? (
              <div className="zxn-drop" role="dialog" aria-label="آخر النشاطات (admin)">
                <p className="zxn-drop-title">آخر الأدوات</p>
                {audit === null ? <p className="zxn-drop-row">⏳ كنقلب…</p> : audit.length === 0 ? <p className="zxn-drop-row">ماكاينش نشاط بعد.</p> : audit.map((row, i) => (
                  <p className="zxn-drop-row" key={i}>
                    <span>{row.refused ? "⛔" : row.ok === false ? "⚠" : "✓"} <code>{row.tool}</code></span>
                    <span>{row.ms}ms</span>
                  </p>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
        <p className="zxn-label">Récents</p>
        <div className="rt-search-wrap">
          <MagnifierIcon />
          <input id="rt-search-input" className="rt-search" type="search" placeholder="Rechercher des messages" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Rechercher dans les conversations" />
        </div>
        <p className="zxn-label">Chats</p>
        <div className="rt-side-list">
          {shown.length ? (
            shown.map((conversation) => (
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
                <span className="rt-side-title">
                  {conversation.assistantId ? `${assistants.find((item) => item.id === conversation.assistantId)?.emoji ?? "🤖"} ` : ""}
                  {conversation.title || "New chat"}
                </span>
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
              {needle ? "Aucune conversation trouvée." : "Vos conversations restent sur cet appareil."}
            </p>
          )}
        </div>
        <p className="zxn-label">Studio</p>
        <div className="rt-side-tools">
          <Link href="/agents-live" className="rt-btn rt-btn--ghost rt-btn--sm" style={{ textDecoration: "none" }}>
            🧭 Agents
          </Link>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setDialog("assistants")}>
            🤖 Assistants
          </button>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setDialog("prompts")}>
            📚 Prompts
          </button>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => importRef.current?.click()} title="Zin backup, ChatGPT conversations.json or LibreChat export">
            ⬆ Import
          </button>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => void backupAll()}>
            ⬇ Backup
          </button>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setDialog("recap")} title="Votre activité ce mois-ci, calculée sur cet appareil">
            📊 Récap du mois
          </button>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setMeetingOpen(true)} title="Enregistrer une réunion : notes, décisions et actions automatiques">
            🎙️ Réunion
          </button>
        </div>
        {isAdmin ? (
          <Link href="/router" className="rt-btn rt-btn--ghost" style={{ justifyContent: "flex-start" }}>
            ⚙ AI providers &amp; keys
          </Link>
        ) : null}
        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void importFile(file);
          }}
        />
        {(me?.plan ?? "free") === "free" ? <Link href="/billing" className="rt-upgrade-banner">✦ Mettre à niveau</Link> : null}
        <div className="rt-side-foot">
          <span className="rt-avatar" aria-hidden>{(me?.name ?? "Zin").trim().charAt(0).toUpperCase()}</span>
          <span className="rt-side-user">
            <b>{me?.name ?? "Zin"}</b>
            <span>{(me?.plan ?? "free").replace(/^./, (letter) => letter.toUpperCase())} plan</span>
          </span>
          <button type="button" className="rt-foot-logout" title={`Se déconnecter (${me?.email ?? ""})`} aria-label="Se déconnecter" onClick={() => { void fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).finally(() => { window.location.href = "/login?next=/chat"; }); }}>
            <LogOutIcon />
          </button>
        </div>
      </aside>
      {askOpen ? <ZinAsk onClose={() => setAskOpen(false)} /> : null}

      <section className="rt-main">
        <div className="rt-head">
          <button
            type="button"
            className="rt-btn rt-btn--sm rt-side-toggle"
            onClick={toggleSide}
            aria-label={sideCollapsed ? "Afficher les conversations" : "Masquer les conversations"}
            aria-expanded={!sideCollapsed}
            title={sideCollapsed ? "Afficher la barre latérale" : "Masquer la barre latérale"}
          >
            <MenuIcon />
          </button>
          <button type="button" className="rt-asst" onClick={() => setDialog("assistants")} title="Choose an assistant">
            <span className="rt-asst-emoji">{assistant.emoji}</span>
            <span className="rt-asst-name">{assistant.name}</span>
            <span aria-hidden>▾</span>
          </button>
          <select className="rt-select rt-head-model" value={model} onChange={(event) => setModel(event.target.value)} aria-label="Model" disabled={busy}>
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
          <span className="rt-site-spacer" />
          {current?.messages.length ? (
            <div className="rt-menu-wrap">
              <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label="Share and export">
                {sharing ? "…" : "⋯"}
              </button>
              {menuOpen ? (
                <>
                  <div className="rt-menu-scrim" onClick={() => setMenuOpen(false)} />
                  <div className="rt-menu" role="menu">
                    <button type="button" role="menuitem" onClick={() => void share()}>
                      🔗 Share link (read-only)
                    </button>
                    <button type="button" role="menuitem" onClick={() => void exportCurrent("md")}>
                      ⬇ Export Markdown
                    </button>
                    <button type="button" role="menuitem" onClick={() => void exportCurrent("txt")}>
                      ⬇ Export text
                    </button>
                    <button type="button" role="menuitem" onClick={() => void exportCurrent("json")}>
                      ⬇ Export JSON
                    </button>
                    {lastId ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          const tip = path[path.length - 1];
                          if (tip) fork(tip);
                        }}
                      >
                        🔀 Duplicate this branch
                      </button>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
          <button type="button" className="rt-btn rt-btn--sm rt-mobile-only" onClick={newChat} disabled={busy} aria-label="New chat">
            +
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
            {!path.length ? (
              <div className="rt-empty mgh-home">
                {assistant.id === DEFAULT_ASSISTANT_ID ? (
                  <>
                    <div className="mgh-logo" aria-hidden>✺</div>
                    <h1 suppressHydrationWarning>{greeting}{firstName ? `, ${firstName}` : ""}</h1>
                    <p className="mgh-tag">Votre contexte vous suit — d&apos;un modèle à l&apos;autre.</p>
                  </>
                ) : (
                  <>
                    <p className="rt-empty-hi">{assistant.emoji} {assistant.name}</p>
                    <h1>Comment puis-je vous aider&nbsp;?</h1>
                    <p className="rt-muted">{assistant.instructions.slice(0, 220) + (assistant.instructions.length > 220 ? "…" : "")}</p>
                  </>
                )}
                {catalogError ? <p className="rt-error">{catalogError}</p> : null}
                {catalog && !providers.length ? (
                  <p className="rt-error">
                    {isAdmin ? (
                      <>
                        No provider is connected yet — <Link href="/router">add a key in AI providers</Link>.
                      </>
                    ) : (
                      "The AI service is warming up — please try again in a minute."
                    )}
                  </p>
                ) : null}
              </div>
            ) : (
              path.map((message) => {
                const versions = versionsOf(children, message);
                const version = { index: versions.findIndex((item) => item.id === message.id), total: versions.length };
                return message.role === "user" ? (
                  <UserMessage
                    key={message.id}
                    message={message}
                    version={version}
                    busy={busy}
                    onMove={(delta) => moveVersion(message, delta)}
                    onEdit={(text) => editMessage(message, text)}
                  />
                ) : (
                  <AssistantMessage
                    key={message.id}
                    message={message}
                    version={version}
                    last={message.id === lastId}
                    busy={busy}
                    onMove={(delta) => moveVersion(message, delta)}
                    onRetry={() => retry(message)}
                    onRegenerate={() => regenerate(message)}
                    onFork={() => fork(message)}
                    onMedia={onMedia}
                    onPublished={onPublished}
                    onFix={(text) => void send(text, "site")}
                    onCode={onCode}
                    onSidePreview={(code) => { setPreview({ html: code, title: previewTitle(code) }); setPreviewOpen(true); }}
                  />
                );
              })
            )}
          </div>
        </div>

        <div className="rt-composer">
          <div
            className="rt-composer-box"
            data-drag={dragging ? "true" : undefined}
            onDragOver={(event) => {
              if (![...event.dataTransfer.types].includes("Files")) return;
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={(event) => {
              if (!event.dataTransfer.files.length) return;
              event.preventDefault();
              setDragging(false);
              void addFiles(event.dataTransfer.files);
            }}
          >
            {slashQuery !== undefined && !filling ? (
              <SlashMenu items={slashItems} active={slashIndex} onPick={applyPrompt} onHover={setSlashIndex} />
            ) : null}
            {filling ? (
              <PromptFill
                key={filling.id}
                prompt={filling}
                onCancel={() => setFilling(null)}
                onInsert={(text) => {
                  setFilling(null);
                  setInput(text);
                  setTimeout(() => textareaRef.current?.focus(), 0);
                }}
              />
            ) : null}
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
            {files.length ? (
              <div className="rt-atts rt-atts--pending">
                {files.map((file) => (
                  <span key={file.meta.id} className="rt-att-pending">
                    <AttachmentView item={file.meta} data={file.meta.kind === "image" ? file.data : undefined} />
                    <button type="button" aria-label={`Remove ${file.meta.name}`} onClick={() => setFiles((previous) => previous.filter((item) => item.meta.id !== file.meta.id))}>
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            {fileError ? <p className="rt-error rt-composer-note">⚠ {fileError}</p> : null}
            {hasPictures && model !== "auto" && !/gemini|vision|vl|gpt-4o|gpt-5|claude|gemma|llama-4|pixtral/i.test(model) ? (
              <p className="rt-composer-note rt-faint">🖼️ This model may not see pictures — Auto sends them to one that can (Gemini…).</p>
            ) : null}
            <textarea
              ref={textareaRef}
              value={input}
              rows={1}
              placeholder={dragging ? "Drop the files here…" : MODES.find((item) => item.id === mode)?.placeholder}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              onPaste={(event) => {
                const pasted = [...event.clipboardData.files].filter((file) => /^image\//.test(file.type));
                if (!pasted.length) return;
                event.preventDefault();
                void addFiles(pasted);
              }}
              aria-label="Message"
            />
            <div className="rt-composer-row">
              <button type="button" className="rt-tool" onClick={() => fileInputRef.current?.click()} title="Attach pictures, PDFs or text files" aria-label="Attach files" disabled={busy}>
                📎
              </button>
              <button
                type="button"
                className="rt-tool"
                aria-pressed={web}
                onClick={() => setWeb(!web)}
                title={web ? "Web is on: latest news + Wikipedia are searched for every message" : "Search the web (latest news + Wikipedia)"}
              >
                🌐<span className="rt-tool-label">Web</span>
              </button>
              <button type="button" className="rt-tool" onClick={() => setDialog("prompts")} title="Prompts (or type / in the box)" aria-label="Prompts">
                📚
              </button>
              <button type="button" className="rt-tool" onClick={() => setDialog("tools")} title="Outils libres intégrés (montage vidéo, audio, schémas, PDF…) — gratuits, sans compte" aria-label="Tools">
                🧰<span className="rt-tool-label">Tools</span>
              </button>
              <AgentMenu variant="tool" />
              <Link
                href="/agents-live"
                className="rt-tool rt-tool--live"
                title="Zin Live — غرفة الوكلاء الحيّة: كلّم فريق النشاط التقني مباشرة بالصوت"
                aria-label="Zin Live — غرفة الوكلاء الحيّة"
              >
                <span className="rt-live-dot" aria-hidden />
                <span className="rt-tool-label">Zin Live</span>
              </Link>
              <ChatAgentHub
                variant="tool"
                onSendChatPrompt={(p) => {
                  setInput(p);
                  void send(p);
                }}
              />
              <ChatMic
                disabled={busy}
                onText={(text) => {
                  setInput((value) => (value.trim() ? `${value.trimEnd()} ${text}` : text));
                  setTimeout(() => textareaRef.current?.focus(), 0);
                }}
                onSend={(text) => {
                  const combined = input.trim() ? `${input.trimEnd()} ${text}` : text;
                  void send(combined);
                }}
                onAudioTone={(tone) => { audioToneRef.current = tone; }}
              />
              {busy ? (
                <button type="button" className="rt-btn rt-send" onClick={() => abortRef.current?.abort()} aria-label="Stop">
                  <StopIcon />
                </button>
              ) : (
                <button type="button" className="rt-btn rt-btn--primary rt-send" onClick={() => void send(input)} disabled={!input.trim() && !files.length} aria-label="Send">
                  <SendIcon />
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPT}
              hidden
              onChange={(event) => {
                const list = event.target.files ? [...event.target.files] : [];
                event.target.value = "";
                if (list.length) void addFiles(list);
              }}
            />
          </div>
          <AiTransparencyBar
            channel="chat"
            contextLabel={`Chat · ${assistant.name}`}
            turns={path.filter((m) => !m.pending).map((m) => ({ role: m.role, content: m.content }))}
            metadata={{
              Assistant: `${assistant.emoji} ${assistant.name}`,
              Conversation: current?.title || undefined,
            }}
            compact
            className="zhh-chat-foot"
          />
        </div>
      </section>

      {dialog === "assistants" ? (
        <AssistantsDialog
          builtins={BUILTIN_ASSISTANTS}
          custom={customAssistants}
          currentId={assistant.id}
          providers={providers}
          onUse={pickAssistant}
          onSave={(saved) => {
            const next = customAssistants.some((item) => item.id === saved.id)
              ? customAssistants.map((item) => (item.id === saved.id ? saved : item))
              : [saved, ...customAssistants];
            setCustomAssistants(next);
            saveAssistants(next);
          }}
          onDelete={(id) => {
            const next = customAssistants.filter((item) => item.id !== id);
            setCustomAssistants(next);
            saveAssistants(next);
            if (draftAssistantId === id) setDraftAssistantId(DEFAULT_ASSISTANT_ID);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "prompts" ? (
        <PromptsDialog
          builtins={BUILTIN_PROMPTS}
          custom={customPrompts}
          onUse={applyPrompt}
          onSave={(saved) => {
            const next = customPrompts.some((item) => item.id === saved.id) ? customPrompts.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...customPrompts];
            setCustomPrompts(next);
            savePrompts(next);
          }}
          onDelete={(id) => {
            const next = customPrompts.filter((item) => item.id !== id);
            setCustomPrompts(next);
            savePrompts(next);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "tools" ? (
        <ToolsDialog
          onPick={(tool) => {
            setDialog(null);
            openTool(tool);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "recap" ? (
        <MonthlyRecap conversations={conversations} assistants={assistants} onClose={() => setDialog(null)} />
      ) : null}
      {meetingOpen ? (
        <MeetingAssistant
          onTranscript={(text) => {
            setInput(text);
            setTimeout(() => textareaRef.current?.focus(), 0);
          }}
          onClose={() => setMeetingOpen(false)}
        />
      ) : null}
      {previewOpen && preview ? (
        <aside className="rt-preview" dir="rtl" aria-label="معاينة المشروع">
          <div className="rt-preview-bar">
            <b>🖥️ {preview.title}</b>
            <span className="rt-preview-spacer" />
            <button type="button" className="rt-btn rt-btn--sm" aria-pressed={previewDevice === "desktop"} onClick={() => setPreviewDevice("desktop")} title="حاسوب">🖥️</button>
            <button type="button" className="rt-btn rt-btn--sm" aria-pressed={previewDevice === "tablet"} onClick={() => setPreviewDevice("tablet")} title="tablette">⬜</button>
            <button type="button" className="rt-btn rt-btn--sm" aria-pressed={previewDevice === "phone"} onClick={() => setPreviewDevice("phone")} title="هاتف">📱</button>
            <button type="button" className="rt-btn rt-btn--sm" aria-pressed={previewDevice === "tv"} onClick={() => setPreviewDevice("tv")} title="تلفاز 1920×1080">📺</button>
            <button type="button" className="rt-btn rt-btn--sm" onClick={() => {
              const url = URL.createObjectURL(new Blob([preview.html], { type: "text/html" }));
              window.open(url, "_blank", "noopener");
            }} title="افتح في تبويب جديد">⛶</button>
            <button type="button" className="rt-btn rt-btn--sm" aria-pressed={replayMode} onClick={() => setReplayMode((value) => !value)} title="شاهد الصفحة كتتعاود تبنى — replay حتمي من DOM ديالها (ماشي وكلاء AI)">{replayMode ? "↩️ الحي" : "🎬 Replay"}</button>
            <button type="button" className="rt-btn rt-btn--sm" disabled={previewPublishing} title="نشر الموقع كصفحة حية (رابط نشاركه)" onClick={() => {
              void (async () => {
                if (previewPublishing) return;
                setPreviewPublishing(true);
                try {
                  const response = await fetch("/api/router/publish", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ html: preview.html }),
                  });
                  const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
                  if (!response.ok || !data?.url) throw new Error(data?.error ?? `Publication impossible (${response.status})`);
                  const url = new URL(data.url, window.location.origin).href;
                  window.open(url, "_blank", "noopener");
                  setToast({ text: "🔗 Site publié — l'adresse :", url });
                } catch (error) {
                  setToast({ text: `⚠ ${error instanceof Error ? error.message : String(error)}` });
                } finally {
                  setPreviewPublishing(false);
                }
              })();
            }}>{previewPublishing ? "…⏳" : "🔗 Publish"}</button>
            <button type="button" className="rt-btn rt-btn--sm" title="نشر كمطبيق قابل للتثبيت على Windows / Mac" onClick={() => {
              void (async () => {
                try {
                  const response = await fetch("/api/router/publish", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ html: preview.html }),
                  });
                  const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
                  if (!response.ok || !data?.url) throw new Error(data?.error ?? `Publication impossible (${response.status})`);
                  const url = new URL(data.url, window.location.origin).href;
                  window.open(url, "_blank", "noopener");
                  setToast({ text: "💻 App publiée — dans la page ouverte, cliquez « Installer sur PC / Mac » (en bas à droite) :", url });
                } catch (error) {
                  setToast({ text: `⚠ ${error instanceof Error ? error.message : String(error)}` });
                }
              })();
            }}>💻 Installer</button>
            <button type="button" className="rt-btn rt-btn--sm" onClick={() => setPreviewOpen(false)} title="سكّر اللوحة">✕</button>
          </div>
          {previewDevice === "tv" ? (
            <div ref={tvWrapRef} className="rt-preview-tvwrap">
              <iframe
                className="rt-preview-frame rt-preview-frame--tv"
                style={{ transform: `scale(${tvScale})`, width: 1920, height: 1080 }}
                title={preview.title}
                sandbox="allow-scripts allow-forms allow-popups"
                srcDoc={replayMode ? injectReplay(preview.html) : preview.html}
              />
            </div>
          ) : (
            <iframe
              className={`rt-preview-frame${previewDevice === "phone" ? " rt-preview-frame--phone" : previewDevice === "tablet" ? " rt-preview-frame--tablet" : ""}`}
              title={preview.title}
              sandbox="allow-scripts allow-forms allow-popups"
              srcDoc={replayMode ? injectReplay(preview.html) : preview.html}
            />
          )}
          <p className="rt-preview-note">{replayMode ? "replay حتمي: الصفحة كتتعاود تبنى من DOM الحقيقي ديالها — ماشي وكلاء AI، لا snapshot مزور. Esc ولا «تخطي» يردك للحي." : "هادي معاينة حية ديال آخر مشروع تبنى — كمّل الهضرة في الشات وغادي يتحدث هنا بوحدو."}</p>
        </aside>
      ) : null}
      {toast ? (
        <div className="rt-toast" role="status">
          {toast.text}{" "}
          {toast.url ? (
            <a href={toast.url} target="_blank" rel="noreferrer noopener">
              {toast.url.replace(/^https?:\/\//, "")}
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
