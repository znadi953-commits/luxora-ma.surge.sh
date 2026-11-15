/** sessionStorage key other pages use to open the chat with a message ready (or sent): { text, mode, send, files } */
export const CHAT_PREFILL_KEY = "ohf.chat.prefill";

export type ChatPrefill = {
  text: string;
  mode?: "auto" | "site" | "image" | "video" | "film";
  send?: boolean;
  /** text documents attached to the message (e.g. a film style prompt), shown as file chips */
  files?: { name: string; text: string }[];
};
