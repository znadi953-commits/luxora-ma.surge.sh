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

/** Ajoute des images ou des vidéos à ce qui attend déjà, au lieu de l'écraser : deux clics dans
 *  deux sections différentes doivent donner deux clips, pas le dernier seulement. */
export async function addStockToMontage(clips: InboxStock[]): Promise<void> {
  const kv = defaultKv();
  const waiting = (await kv.get<InboxStock[] | null>(STOCK)) ?? [];
  await kv.set(STOCK, [...waiting, ...clips]);
}

/* ── la remise au montage ────────────────────────────────────────────────────────────────────────
 *
 * Trois sections vivent **sur la même page** que l'éditeur (styles de film, texte animé, banque
 * d'images : ce sont les sections du hub /montage). Y arriver par `window.location.assign("/montage")`
 * rechargeait toute la page : on retombait en haut du hub, l'éditeur relisait la boîte au montage…
 * et la personne ne voyait rien arriver là où elle regardait.
 *
 * `deliverToMontage()` règle ça : si l'éditeur est déjà monté, on lui **envoie un événement** et on
 * fait défiler jusqu'à lui ; sinon on navigue vers `/montage#editeur`.
 */

export const MONTAGE_INBOX_EVENT = "zin:montage:inbox";

export function deliverToMontage(what: string): void {
  if (typeof window === "undefined") return;
  const samePage = window.location.pathname.replace(/\/$/, "") === "/montage";
  if (samePage) {
    window.dispatchEvent(new CustomEvent(MONTAGE_INBOX_EVENT, { detail: { what } }));
    document.getElementById("editeur")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  window.location.assign("/montage#editeur");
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
