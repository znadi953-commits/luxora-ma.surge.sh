/* One entry point: a file in, a report out — and never a network request.
 *
 * The order matters and is written down here because the page repeats it to the visitor: the file
 * never leaves the browser, so a person can test a private video of himself without sending it to
 * anybody's server, ours included.
 */

import { containerRate, factsOfAudio, audioSignals, monoOf } from "./audio";
import { fitCanvas, factsOfImage, heatmapOf, imageSignals, pixels } from "./image";
import { factsOfVideo } from "./video";
import { verdictOf, type Analysis, type Group, type Signal } from "./types";

const AUDIO_TYPES = ["audio/", "video/mp4", "video/webm"];
const IMAGE_EXT = /\.(png|jpe?g|webp|bmp|gif|avif)$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv)$/i;
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|opus|flac|weba)$/i;

function kindOf(file: File): "image" | "video" | "audio" {
  const type = file.type.toLowerCase();
  if (type.startsWith("image/") || IMAGE_EXT.test(file.name)) return "image";
  if (type.startsWith("video/") || VIDEO_EXT.test(file.name)) return "video";
  if (type.startsWith("audio/") || AUDIO_EXT.test(file.name)) return "audio";
  return "image";
}

async function decodeAudio(file: Blob): Promise<{ buffer: AudioBuffer; rate: number }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const context = new AudioContext();
  try {
    /* the browser resamples while decoding, so the rate in the buffer is the context's, not the
       file's — the header is read separately, and the report shows both */
    const buffer = await context.decodeAudioData(bytes.buffer.slice(0) as ArrayBuffer);
    return { buffer, rate: containerRate(bytes) };
  } finally {
    void context.close();
  }
}

/** a smaller copy of the file with its audio track, to test whether a video carries a voice at all */
async function tryAudioOfVideo(file: File): Promise<{ buffer: AudioBuffer; rate: number } | null> {
  const maybeAudio = AUDIO_TYPES.includes(file.type) || file.type.startsWith("video/");
  if (!maybeAudio) return null;
  try {
    return await decodeAudio(file);
  } catch {
    return null;
  }
}

/** Camera metadata: present or not. A picture out of a phone carries an Exif block; most generators
 *  do not, and every messaging app strips it. So it is a fact, not a verdict — it counts for little. */
async function exifOf(file: File): Promise<{ present: boolean; camera: string }> {
  try {
    const head = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
    let present = false;
    for (let i = 0; i + 4 < head.length; i++) {
      if (head[i] === 0x45 && head[i + 1] === 0x78 && head[i + 2] === 0x69 && head[i + 3] === 0x66) {
        present = true;
        break;
      }
    }
    const text = new TextDecoder("latin1").decode(head);
    const make = /(?:Canon|NIKON|SONY|Apple|SAMSUNG|Xiaomi|HUAWEI|OPPO|FUJIFILM|Panasonic|GoPro|DJI)/.exec(text)?.[0] ?? "";
    return { present, camera: make };
  } catch {
    return { present: false, camera: "" };
  }
}

export async function analyse(file: File): Promise<Analysis> {
  const started = performance.now();
  const kind = kindOf(file);
  const groups: Group[] = [];
  const notes: string[] = [];
  const views: Analysis["views"] = [];

  if (kind === "image") {
    const bitmap = await createImageBitmap(file);
    const canvas = fitCanvas(bitmap);
    if (bitmap.width > canvas.width) notes.push(`Réduite à ${canvas.width} px de large pour l'analyse (l'original : ${bitmap.width} px).`);
    const facts = await factsOfImage(canvas);
    const exif = await exifOf(file);
    const signals: Signal[] = imageSignals(facts);
    signals.push({
      id: "exif",
      label: "Métadonnées de l'appareil",
      measures: "le bloc Exif et la marque de l'appareil dans les premiers kilo-octets",
      value: exif.present ? (exif.camera ? `Exif présent · ${exif.camera}` : "Exif présent") : "aucun Exif",
      reading: exif.present
        ? "Le fichier dit de quel appareil il vient : c'est le signe d'une photo sortie d'un téléphone ou d'un boîtier."
        : "Aucune métadonnée d'appareil : le fichier a été exporté, recadré, ou généré — un générateur n'écrit pas d'Exif.",
      indicator: exif.present ? 0 : 0.45,
      weight: 0.05,
      caveat: "WhatsApp, Telegram, Instagram et toute capture d'écran effacent l'Exif. Son absence n'est pas une preuve, sa présence en est une bonne.",
    });
    groups.push({ id: "image", title: "La photo", signals });
    views.push({
      id: "heat",
      title: "Où la machine a regardé",
      src: heatmapOf(facts, canvas),
      caption:
        "Les blocs qui se recompressent autrement que le reste, et ceux dont le grain s'écarte. Un visage collé ressort en orange ; un ciel lisse aussi.",
    });
  }

  if (kind === "video") {
    const { facts, signals } = await factsOfVideo(file);
    groups.push({ id: "time", title: "L'image, dans le temps", signals });
    notes.push(`${facts.frames.length} images lues sur ${facts.seconds.toFixed(1)} s — sur un téléphone, une longue vidéo prend quelques secondes.`);
    views.push({
      id: "frames",
      title: "Les images lues",
      caption:
        "En haut, les images que le navigateur a échantillonnées ; en dessous, la même image colorée par ce que les mesures y ont trouvé, avec son score.",
      thumbs: facts.frames.map((frame) => frame.thumb),
      frames: facts.frames.map((frame) => ({ src: frame.heat, at: frame.at, score: frame.score })),
    });

    const audio = await tryAudioOfVideo(file);
    if (audio) {
      const samples = monoOf(audio.buffer);
      const voice = await factsOfAudio(audio.buffer, samples, audio.rate);
      groups.push({ id: "voice", title: "La voix", signals: audioSignals(voice) });
      views.push({
        id: "spectrogram",
        title: "Le spectrogramme de la bande-son",
        src: voice.spectrogram,
        caption:
          "Le temps va de gauche à droite, la fréquence de bas en haut, jusqu'à 12 kHz. La ligne pointillée est à 8 kHz : au-dessus, une vraie pièce laisse de l'air, un vocodeur presque rien.",
      });
      notes.push("La bande-son a été analysée aussi : « m3a sawt » — l'image et la voix sont deux histoires séparées dans ce rapport.");
    } else {
      notes.push("Pas de piste audio lisible dans ce fichier : la voix n'a pas pu être analysée.");
    }
  }

  if (kind === "audio") {
    const { buffer, rate } = await decodeAudio(file);
    const samples = monoOf(buffer);
    const facts = await factsOfAudio(buffer, samples, rate);
    if (rate && rate !== buffer.sampleRate) {
      notes.push(`Le fichier est en ${(rate / 1000).toFixed(1)} kHz ; le navigateur l'a rééchantillonné en ${(buffer.sampleRate / 1000).toFixed(1)} kHz pour l'analyse (la bande 12–16 kHz reste vide, comme dans l'original).`);
    }
    groups.push({ id: "voice", title: "La voix", signals: audioSignals(facts) });
    if (buffer.duration > 24) notes.push("Seules les 24 premières secondes ont été analysées.");
    views.push({
      id: "spectrogram",
      title: "Le spectrogramme",
      src: facts.spectrogram,
      caption:
        "Le temps va de gauche à droite, la fréquence de bas en haut, jusqu'à 12 kHz. Une coupure nette en haut de l'image est la trace d'un vocodeur ou d'un encodage téléphonique.",
    });
  }

  /* the two sides of a video are weighted against each other here, once, and written down */
  const all: Signal[] = groups.flatMap((group) => group.signals);
  let verdict = verdictOf(all);
  if (kind === "video" && groups.length > 1) {
    const picture = verdictOf(groups.find((group) => group.id === "time")!.signals);
    const voice = verdictOf(groups.find((group) => group.id === "voice")!.signals);
    verdict = {
      score: Math.round(picture.score * 0.6 + voice.score * 0.4),
      band: verdictOf(all).band,
      line: verdictOf(all).line,
    };
    const worst = Math.max(picture.score, voice.score);
    verdict.band = worst >= 55 ? "suspect" : verdict.score >= 25 ? "traces" : "clean";
  }

  return {
    file: { name: file.name, size: file.size, type: file.type || kind },
    kind,
    ms: Math.round(performance.now() - started),
    groups,
    verdict,
    notes,
    views,
  };
}

/** a quick size check before any work: a 2 GB file will not fit in a phone's memory */
export function tooBig(file: File): string | null {
  if (file.size > 220 * 1024 * 1024) return "Ce fichier fait plus de 220 Mo : trop pour un navigateur de téléphone. Coupez-en un extrait.";
  return null;
}

export { pixels };
