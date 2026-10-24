/** sessionStorage key other pages use to open the chat with a message ready (or sent): { text, mode, send } */
export const CHAT_PREFILL_KEY = "ohf.chat.prefill";

export type ChatPrefill = { text: string; mode?: "auto" | "site" | "image" | "video"; send?: boolean };
