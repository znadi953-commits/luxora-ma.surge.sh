/* The professional voices — read-aloud, keyless, no account, no allowance.
 *
 * T106 handed over five links. Four of them were keys we do not have (Fish Audio, DeepL, an
 * ElevenLabs key that turned out to be a key *id*), or a package that only re-exposes a service we
 * can already reach. The fifth was the one that pays: the read-aloud endpoint behind Edge's "Read
 * aloud", whose voice list answers with no key at all — 322 neural voices, including the two
 * Moroccan ones, ar-MA-JamalNeural and ar-MA-MounaNeural.
 *
 * Its socket is the only thing that is not open. It wants a `Sec-MS-GEC` token in the URL, built by
 * the recipe in src/voice/edge-token.ts, and a `ConnectionId`. With both, the handshake lands and
 * the audio comes back as MP3 frames — measured here, not assumed: 2.3 s for a six-second sentence.
 *
 * What this file adds on top of the wire:
 *
 *   A SHORT LIST. Not 322 voices in a dropdown. A readable list, chosen for the languages this site
 *   speaks; Darija's four Maghrebi voices are first, because the owner heard all of them read the
 *   same paragraph and picked one (T126: ar-DZ-AminaNeural).
 *
 *   CHUNKING. The endpoint reads a whole turn, but a long answer should start speaking now and not
 *   after it is all synthesised. Text is cut with the same splitter the rest of the voice code uses
 *   (src/voice/pro.ts), at sentence ends, never inside a word.
 *
 *   HONESTY. Every returned clip carries the voice's real name and the fact that it came from a
 *   keyless endpoint — the same rule as the rest of src/voice.
 *
 * Server-only: it opens a socket (src/voice/ws.ts). Nothing here runs in the browser.
 */

import { EDGE_DEFAULT, EDGE_VOICES, ssmlFor, voiceLang, ZIN_VOICE_IDS } from "./edge-voices";
import { CATALOG_IDS } from "./edge-catalog";
import { mp3Seconds } from "./keyless";
import { chunkForRead } from "./pro";
import { EDGE_CHROMIUM, EDGE_TOKEN, secMsGec } from "./edge-token";
import type { Register } from "@/agent/register";
import { forSpeech } from "./readable";
import { openSocket, type SocketMessage } from "./ws";
import type { SpeechLanguage } from "./language";

/* the list, the defaults and the SSML are re-exported so a server caller has one place to look */
export { EDGE_DEFAULT, EDGE_VOICES, ssmlEscape, ssmlFor, voiceLang, type EdgeVoice } from "./edge-voices";

/** The one endpoint, and the one place its version string lives. */
export const EDGE_SOCKET = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";

/** How the socket is asked: the same headers Edge's own extension sends. */
export const EDGE_HEADERS: Record<string, string> = {
  Pragma: "no-cache",
  "Cache-Control": "no-cache",
  Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
  "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${EDGE_CHROMIUM.split(".")[0]}.0.0.0 Safari/537.36 Edg/${EDGE_CHROMIUM.split(".")[0]}.0.0.0`,
  "Accept-Encoding": "gzip, deflate, br, zstd",
  "Accept-Language": "en-US,en;q=0.9",
};

/** The URL the socket is opened on: token, tick window and connection id, all in the query. */
export function edgeUrl(at: Date = new Date(), connectionId = randomId()): string {
  const seconds = Math.floor(at.getTime() / 1000);
  return `${EDGE_SOCKET}?TrustedClientToken=${EDGE_TOKEN}&ConnectionId=${connectionId}&Sec-MS-GEC=${secMsGec(seconds)}&Sec-MS-GEC-Version=2-${EDGE_CHROMIUM}`;
}

/** 32 hex characters, the shape the endpoint's own client sends. */
export function randomId(): string {
  let out = "";
  for (let index = 0; index < 32; index++) out += "0123456789abcdef"[Math.floor(Math.random() * 16)];
  return out;
}

/** The first configuration message: MP3 out at 24 kHz, no word timings (nobody here asks for them). */
const CONFIG = {
  context: {
    synthesis: {
      audio: {
        metadataoptions: { sentenceBoundaryEnabled: "false", wordBoundaryEnabled: "false" },
        outputFormat: "audio-24khz-48kbitrate-mono-mp3",
      },
    },
  },
};

export type EdgeSpeech = {
  audio: Buffer;
  mime: "audio/mpeg";
  voice: string;
  lang: string;
  pieces: number;
  seconds: number;
  /** the exact text the engine was handed: Markdown removed, Latin Darija in Arabic letters */
  spoken: string;
};

/** One chunk, one turn, one socket. Resolves with the audio, or with the endpoint's own reason. */
async function speakTurn(text: string, voiceId: string, options: { rate?: number; pitch?: number; timeoutMs?: number }): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let answer = "";
  let socket: Awaited<ReturnType<typeof openSocket>> | null = null;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    socket?.close();
  };

  const onMessage = (message: SocketMessage) => {
    if (message.kind === "text") {
      /* the endpoint announces the end of a turn with Path:turn.end; until then keep listening */
      if (message.text.includes("turn.end")) finish();
      else if (message.text.includes("Path:error")) answer += message.text.slice(0, 240);
      return;
    }
    if (message.kind !== "binary") return;
    /* every audio frame is: 2-byte header length, the headers, then the MP3 bytes */
    const headLength = message.data.readUInt16BE(0);
    const head = message.data.subarray(2, 2 + headLength).toString("utf8");
    if (head.includes("Path:audio")) chunks.push(message.data.subarray(2 + headLength));
  };

  socket = await openSocket(edgeUrl(), EDGE_HEADERS, onMessage, { timeoutMs: options.timeoutMs ?? 20_000 });

  socket.send(
    `X-Timestamp:${new Date().toString()}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n${JSON.stringify(CONFIG)}`,
  );
  socket.send(
    `X-RequestId:${randomId()}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${new Date().toISOString()}\r\nPath:ssml\r\n\r\n${ssmlFor(text, voiceId, options)}`,
  );

  const guard = setTimeout(finish, options.timeoutMs ?? 20_000);
  await socket.done;
  clearTimeout(guard);

  const audio = Buffer.concat(chunks);
  if (!audio.length) throw new Error(answer ? `Edge: ${answer}` : "Edge: ma rje3 ta sawt");
  return audio;
}

/** Reads the text with a professional voice, in pieces, and hands back one MP3. */
export async function speakEdge(
  text: string,
  options: { voice?: string; lang?: SpeechLanguage; rate?: number; pitch?: number; maxChars?: number; register?: Register } = {},
): Promise<EdgeSpeech> {
  /* THE step that was missing: an answer is written for the eye (Markdown, Latin Darija) and this
     engine speaks Arabic. Normalise first, chunk second — chunking the raw Markdown put "###" and
     half a bold marker at the start of a spoken turn. */
  const prepared = forSpeech(text, options.lang, options.register);
  const clean = prepared.spoken.replace(/\s+/g, " ").trim();
  if (!clean) throw new Error("Edge: walou ma kayn nqra");
  /* Three lists are allowed here: the nine a person can pick on /voice, Zin's own voice
     (src/voice/edge-voices.ts), and the whole 322-voice catalogue the endpoint itself published
     (src/voice/edge-catalog.ts) — which is what /linux's Holo Zin asks for by name, because a deep
     English voice (Christopher) is not on the nine-voice list. Anything else is not a voice this site
     offers, so it is replaced by the language's default rather than sent to an endpoint that would
     read the sentence in whatever it liked. */
  const wanted = options.voice ?? "";
  const voice = EDGE_VOICES.some((row) => row.id === wanted) || ZIN_VOICE_IDS.includes(wanted) || CATALOG_IDS.has(wanted) ? wanted : (EDGE_DEFAULT[options.lang ?? "darija"] ?? EDGE_VOICES[0]!.id);
  const pieces = chunkForRead(clean, options.maxChars ?? 900);

  const clips: Buffer[] = [];
  for (const piece of pieces) {
    /* A short piece of audio for a long sentence is a broken turn, not a fast reader: the endpoint
       occasionally ends a turn early. Ask once more on a fresh socket, and if it comes back short
       again say so — the ladder would rather fall through to another engine than ship half a
       sentence and call it the answer. */
    const wanted = Math.max(0.4, piece.length / 22);
    let clip = await speakTurn(piece, voice, { rate: options.rate, pitch: options.pitch });
    if (mp3Seconds(clip) < wanted * 0.5) {
      clip = await speakTurn(piece, voice, { rate: options.rate, pitch: options.pitch });
      if (mp3Seconds(clip) < wanted * 0.5) throw new Error("Edge: l-audio rje3 me9tou3");
    }
    clips.push(clip);
  }
  const audio = Buffer.concat(clips);
  return {
    audio,
    mime: "audio/mpeg",
    voice,
    lang: voiceLang(voice),
    pieces: pieces.length,
    seconds: mp3Seconds(audio),
    spoken: prepared.spoken,
  };
}
