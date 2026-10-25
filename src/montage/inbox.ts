import { defaultKv } from "@/openhiggsfield/idb";

import type { Cue } from "./types";

/* Hand-over from the voice tools: a voice-over or subtitles waiting for
   /montage, kept in this browser's IndexedDB until the montage takes them. */

const AUDIO = "montage.inbox.audio";
const CUES = "montage.inbox.cues";
const CLIP = "montage.inbox.clip";
const STOCK = "montage.inbox.stock";

export type InboxAudio = { name: string; blob: Blob };

export async function sendAudioToMontage(blob: Blob, name: string): Promise<void> {
  await defaultKv().set(AUDIO, { name, blob });
}

export async function sendCuesToMontage(cues: Cue[]): Promise<void> {
  await defaultKv().set(CUES, cues);
}

export type InboxClip = { name: string; blob: Blob; seconds: number };

/** A finished clip (e.g. from the Motion page) to start a montage with. */
export async function sendClipToMontage(blob: Blob, name: string, seconds: number): Promise<void> {
  await defaultKv().set(CLIP, { name, blob, seconds });
}

/** A clip found in a free archive (Footage page) — remote, so it stays a URL
    instead of a Blob: nothing is downloaded until the montage renders. */
export type InboxStock = { name: string; src: string; kind: "video" | "image"; seconds: number; credit: string; blob?: Blob };

export async function sendStockToMontage(clips: InboxStock[]): Promise<void> {
  await defaultKv().set(STOCK, clips);
}

export async function takeInbox(): Promise<{ audio?: InboxAudio; cues?: Cue[]; clip?: InboxClip; stock?: InboxStock[] }> {
  const kv = defaultKv();
  const [audio, cues, clip, stock] = await Promise.all([
    kv.get<InboxAudio | null>(AUDIO),
    kv.get<Cue[] | null>(CUES),
    kv.get<InboxClip | null>(CLIP),
    kv.get<InboxStock[] | null>(STOCK),
  ]);
  if (audio) await kv.set(AUDIO, null);
  if (cues) await kv.set(CUES, null);
  if (clip) await kv.set(CLIP, null);
  if (stock) await kv.set(STOCK, null);
  return {
    audio: audio && audio.blob instanceof Blob ? audio : undefined,
    cues: Array.isArray(cues) && cues.length ? cues : undefined,
    clip: clip && clip.blob instanceof Blob ? clip : undefined,
    stock: Array.isArray(stock) && stock.length ? stock.filter((entry) => entry && entry.src) : undefined,
  };
}
