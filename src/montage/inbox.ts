import { defaultKv } from "@/openhiggsfield/idb";

import type { Cue } from "./types";

/* Hand-over from the voice tools: a voice-over or subtitles waiting for
   /montage, kept in this browser's IndexedDB until the montage takes them. */

const AUDIO = "montage.inbox.audio";
const CUES = "montage.inbox.cues";
const CLIP = "montage.inbox.clip";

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

export async function takeInbox(): Promise<{ audio?: InboxAudio; cues?: Cue[]; clip?: InboxClip }> {
  const kv = defaultKv();
  const [audio, cues, clip] = await Promise.all([
    kv.get<InboxAudio | null>(AUDIO),
    kv.get<Cue[] | null>(CUES),
    kv.get<InboxClip | null>(CLIP),
  ]);
  if (audio) await kv.set(AUDIO, null);
  if (cues) await kv.set(CUES, null);
  if (clip) await kv.set(CLIP, null);
  return {
    audio: audio && audio.blob instanceof Blob ? audio : undefined,
    cues: Array.isArray(cues) && cues.length ? cues : undefined,
    clip: clip && clip.blob instanceof Blob ? clip : undefined,
  };
}
