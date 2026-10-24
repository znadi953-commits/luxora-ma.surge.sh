import { defaultKv } from "@/openhiggsfield/idb";

import type { Cue } from "./types";

/* Hand-over from the voice tools: a voice-over or subtitles waiting for
   /montage, kept in this browser's IndexedDB until the montage takes them. */

const AUDIO = "montage.inbox.audio";
const CUES = "montage.inbox.cues";

export type InboxAudio = { name: string; blob: Blob };

export async function sendAudioToMontage(blob: Blob, name: string): Promise<void> {
  await defaultKv().set(AUDIO, { name, blob });
}

export async function sendCuesToMontage(cues: Cue[]): Promise<void> {
  await defaultKv().set(CUES, cues);
}

export async function takeInbox(): Promise<{ audio?: InboxAudio; cues?: Cue[] }> {
  const kv = defaultKv();
  const [audio, cues] = await Promise.all([kv.get<InboxAudio | null>(AUDIO), kv.get<Cue[] | null>(CUES)]);
  if (audio) await kv.set(AUDIO, null);
  if (cues) await kv.set(CUES, null);
  return {
    audio: audio && audio.blob instanceof Blob ? audio : undefined,
    cues: Array.isArray(cues) && cues.length ? cues : undefined,
  };
}
