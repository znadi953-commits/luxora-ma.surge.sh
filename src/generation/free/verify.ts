/* What a media file actually is, read from its own bytes.
 *
 * The free image and video models answer with files, and a file is not a promise: a clip can come
 * back with no frames, an image can come back at half the size that was asked for, a video can be
 * written with its index at the end so a phone shows a black rectangle instead of playing, and a
 * free image source can stamp its logo on the bottom of every picture.
 *
 * So every file this site accepts is read before it is stored: the container is walked box by box,
 * the picture's own header is parsed, and the facts you would otherwise discover after exporting
 * are written down — size, duration, frame count, whether it starts playing immediately, whether it
 * carries a stamp. Pure functions over a Buffer, no dependencies, no probing of a URL, so it runs in
 * the same serverless function that made the file. */

export type MediaKind = "image" | "video";

export type MediaFacts = {
  kind: MediaKind;
  mime: string;
  bytes: number;
  width: number;
  height: number;
  /** video only */
  durationSec?: number;
  frames?: number;
  /** the index (moov) sits before the data, so playback can start before the file is downloaded */
  faststart?: boolean;
  codec?: string;
  audio?: boolean;
  /** a free source stamps its logo on the picture: recorded, never guessed from pixels */
  stamp?: string;
  /** anything that means "do not hand this to a person yet" */
  problems: string[];
};

const four = (bytes: Buffer, at: number) => bytes.subarray(at, at + 4).toString("latin1");

/* ── images ─────────────────────────────────────────────────────────────── */

function jpegFacts(bytes: Buffer) {
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) {
      at += 1;
      continue;
    }
    const marker = bytes[at + 1]!;
    /* SOF0..SOF15 minus the three that are not frames (DHT, JPG, DAC) */
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2;
      continue;
    }
    const length = bytes.readUInt16BE(at + 2);
    if (length < 2) break;
    at += 2 + length;
  }
  return { width: 0, height: 0 };
}

function pngFacts(bytes: Buffer) {
  if (bytes.length < 24) return { width: 0, height: 0 };
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function webpFacts(bytes: Buffer) {
  const chunk = four(bytes, 12);
  if (chunk === "VP8X" && bytes.length >= 30) {
    return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  }
  if (chunk === "VP8 " && bytes.length >= 30) {
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L" && bytes.length >= 25) {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return { width: 0, height: 0 };
}

function imageFacts(bytes: Buffer): MediaFacts {
  let mime = "";
  let size = { width: 0, height: 0 };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    mime = "image/jpeg";
    size = jpegFacts(bytes);
  } else if (bytes[0] === 0x89 && four(bytes, 1) === "PNG") {
    mime = "image/png";
    size = pngFacts(bytes);
  } else if (four(bytes, 0) === "RIFF" && four(bytes, 8) === "WEBP") {
    mime = "image/webp";
    size = webpFacts(bytes);
  }
  const problems: string[] = [];
  if (!mime) problems.push("this is not a JPEG, PNG or WebP image");
  if (mime && (!size.width || !size.height)) problems.push("the image header does not say its size");
  if (mime && (size.width < 64 || size.height < 64)) problems.push(`the image came back ${size.width}×${size.height}, too small to use`);
  return { kind: "image", mime: mime || "application/octet-stream", bytes: bytes.length, ...size, problems };
}

/* ── video (ISO base media: mp4 / mov) ──────────────────────────────────── */

type Box = { type: string; start: number; end: number };

/** Every box directly inside [start, end), without recursing. */
function boxes(bytes: Buffer, start: number, end: number): Box[] {
  const found: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = bytes.readUInt32BE(at);
    const type = four(bytes, at + 4);
    let header = 8;
    if (size === 1) {
      if (at + 16 > end) break;
      /* 64-bit size: read the low half, which is enough for any file a phone will play */
      size = Number(bytes.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header || at + size > end) {
      /* a truncated tail is a real failure mode of a cut download: keep the boxes we did read */
      break;
    }
    found.push({ type, start: at + header, end: at + size });
    at += size;
  }
  return found;
}

const find = (list: Box[], type: string) => list.find((box) => box.type === type);

function videoFacts(bytes: Buffer): MediaFacts {
  const top = boxes(bytes, 0, bytes.length);
  const problems: string[] = [];
  const ftyp = find(top, "ftyp");
  const mime = ftyp ? (four(bytes, ftyp.start) === "qt  " ? "video/quicktime" : "video/mp4") : "application/octet-stream";
  if (!ftyp) problems.push("this is not an MP4/MOV file");

  let width = 0;
  let height = 0;
  let durationSec = 0;
  let frames = 0;
  let codec = "";
  let audio = false;

  const moov = find(top, "moov");
  const mdat = find(top, "mdat");
  if (!moov) problems.push("the file has no index (moov) — nothing can play it");
  if (mdat && moov) {
    /* the index before the data: the player can start before the whole file arrives. Written the
       other way round, Safari shows a black rectangle until the download finishes. */
    if (moov.start > mdat.start) problems.push("the index sits at the end of the file, so playback stalls on a phone");
  }

  if (moov) {
    const inside = boxes(bytes, moov.start, moov.end);
    const mvhd = find(inside, "mvhd");
    if (mvhd) {
      const version = bytes[mvhd.start]!;
      const timescale = version === 0 ? bytes.readUInt32BE(mvhd.start + 12) : bytes.readUInt32BE(mvhd.start + 20);
      const duration = version === 0 ? bytes.readUInt32BE(mvhd.start + 16) : Number(bytes.readBigUInt64BE(mvhd.start + 24));
      if (timescale > 0) durationSec = Math.round((duration / timescale) * 100) / 100;
    }
    for (const trak of inside.filter((box) => box.type === "trak")) {
      const parts = boxes(bytes, trak.start, trak.end);
      const tkhd = find(parts, "tkhd");
      const mdia = find(parts, "mdia");
      const hdlr = mdia ? find(boxes(bytes, mdia.start, mdia.end), "hdlr") : undefined;
      const handler = hdlr ? four(bytes, hdlr.start + 8) : "";
      if (handler === "soun") audio = true;
      const minf = mdia ? find(boxes(bytes, mdia.start, mdia.end), "minf") : undefined;
      const stbl = minf ? find(boxes(bytes, minf.start, minf.end), "stbl") : undefined;
      if (stbl) {
        const tables = boxes(bytes, stbl.start, stbl.end);
        const stsz = find(tables, "stsz");
        if (stsz && handler === "vide") {
          const sampleSize = bytes.readUInt32BE(stsz.start + 4);
          const count = bytes.readUInt32BE(stsz.start + 8);
          frames = sampleSize > 0 ? Math.floor((stsz.end - stsz.start - 12) / 4) || count : count;
        }
        const stsd = find(tables, "stsd");
        if (stsd && !codec) codec = four(bytes, stsd.start + 12);
      }
      if (handler === "vide" && tkhd) {
        /* width and height are the last two 16.16 fixed-point words of tkhd */
        const end = tkhd.end;
        width = Math.round(bytes.readUInt32BE(end - 8) / 65536);
        height = Math.round(bytes.readUInt32BE(end - 4) / 65536);
      }
    }
  }

  if (frames === 0 && !problems.some((one) => one.includes("index"))) problems.push("the video holds no frames");
  if (durationSec === 0 && frames > 0) problems.push("the video has no duration — a player will not know where it ends");
  if (frames > 0 && (width < 64 || height < 64)) problems.push("the video has no readable size");

  return {
    kind: "video",
    mime,
    bytes: bytes.length,
    width,
    height,
    durationSec,
    frames,
    faststart: Boolean(moov && mdat && moov.start < mdat.start),
    codec: codec.trim(),
    audio,
    problems,
  };
}

/** Facts for whatever came back, plus the reasons it should not be given to anyone. */
export function mediaFacts(bytes: Buffer): MediaFacts {
  if (bytes.length < 32) {
    return { kind: "image", mime: "application/octet-stream", bytes: bytes.length, width: 0, height: 0, problems: ["the answer is empty"] };
  }
  const looksVideo = four(bytes, 4) === "ftyp" || four(bytes, 4) === "moov" || four(bytes, 4) === "mdat" || four(bytes, 4) === "wide";
  const facts = looksVideo ? videoFacts(bytes) : imageFacts(bytes);
  if (facts.bytes < 2_000 && facts.kind === "video") facts.problems.push("the clip is a few hundred bytes — it is an error page, not a video");
  return facts;
}

/** One line a person can read, for the gallery and for the error message. */
export function describeFacts(facts: MediaFacts): string {
  const size = facts.width && facts.height ? `${facts.width}×${facts.height}` : "unknown size";
  const big = `${Math.round((facts.bytes / 1024) * 10) / 10} KB`;
  if (facts.kind === "image") return `${size} · ${facts.mime.replace("image/", "")} · ${big}${facts.stamp ? ` · stamped by ${facts.stamp}` : ""}`;
  const seconds = facts.durationSec ? `${facts.durationSec} s` : "? s";
  const frames = facts.frames ? ` · ${facts.frames} frames` : "";
  const start = facts.faststart ? " · starts instantly" : " · index at the end";
  return `${size} · ${seconds}${frames}${facts.codec ? ` · ${facts.codec}` : ""}${facts.audio ? " · with sound" : ""}${start} · ${big}`;
}
