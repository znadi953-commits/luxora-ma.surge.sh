import type { MediaResult } from "@/router-ui/creator-blocks";

import type { Attachment } from "./attachments";

/* The /chat page's saved data (localStorage "ohf-chat-v1", version 2 = trees). */

export type Fallback = { provider: string; model: string; error: string };

export type Meta = {
  provider?: string;
  model?: string;
  ms?: number;
  fallbacks: Fallback[];
  swappedFrom?: string;
  /** something worth knowing that is not an error (pictures left out…) */
  notice?: string;
};

export type Source = { n: number; kind: "news" | "wiki" | "page"; title: string; url: string; site?: string; date?: string };

export type Message = {
  id: string;
  parentId?: string | null;
  role: "user" | "assistant";
  content: string;
  createdAt?: number;
  reasoning?: string;
  meta?: Meta;
  error?: string;
  pending?: boolean;
  stopped?: boolean;
  /** what the server is doing before the answer starts (searching, reading a link…) */
  status?: string;
  /** results of the ```image / ```video blocks, by block index */
  media?: Record<string, MediaResult>;
  /** published links of the ```html and artifact blocks, by block index */
  sites?: Record<string, string>;
  /** files sent with a user message (the data is in IndexedDB) */
  attachments?: Attachment[];
  /** web pages the answer could cite */
  sources?: Source[];
  query?: string;
  /** the assistant that answered */
  assistant?: string;
};

export type Conversation = {
  id: string;
  title: string;
  updatedAt: number;
  model: string;
  messages: Message[];
  leafId?: string;
  v?: number;
  assistantId?: string;
  shareUrl?: string;
};
