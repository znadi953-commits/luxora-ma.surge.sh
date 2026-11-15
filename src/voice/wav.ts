/* Tiny WAV helpers for joining speech pieces (16-bit PCM). Server-only module. */

export type Pcm = { sampleRate: number; channels: number; bits: number; data: Buffer };

/** Reads a RIFF/WAVE file; null when it is not one. */
export function parseWav(buffer: Buffer): Pcm | null {
  if (buffer.length < 44 || buffer.toString("latin1", 0, 4) !== "RIFF" || buffer.toString("latin1", 8, 12) !== "WAVE") return null;
  let offset = 12;
  let format: Omit<Pcm, "data"> | null = null;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString("latin1", offset, offset + 4);
    let size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === "fmt ") {
      format = { channels: buffer.readUInt16LE(start + 2), sampleRate: buffer.readUInt32LE(start + 4), bits: buffer.readUInt16LE(start + 14) };
    } else if (id === "data") {
      /* streamed WAVs may leave the size at 0 or 0xFFFFFFFF */
      if (size === 0 || start + size > buffer.length) size = buffer.length - start;
      return format ? { ...format, data: buffer.subarray(start, start + size) } : null;
    }
    offset = start + size + (size % 2);
  }
  return null;
}

export function pcmToWav(pcm: Omit<Pcm, "data">, data: Buffer): Buffer {
  const header = Buffer.alloc(44);
  const blockAlign = (pcm.channels * pcm.bits) / 8;
  header.write("RIFF", 0, "latin1");
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8, "latin1");
  header.write("fmt ", 12, "latin1");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(pcm.channels, 22);
  header.writeUInt32LE(pcm.sampleRate, 24);
  header.writeUInt32LE(pcm.sampleRate * blockAlign, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(pcm.bits, 34);
  header.write("data", 36, "latin1");
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Joins pieces of the same format, with a short pause between them. */
export function joinPcm(pieces: Pcm[], pauseSeconds = 0.25): Buffer {
  if (!pieces.length) return Buffer.alloc(0);
  const format = pieces[0]!;
  const blockAlign = (format.channels * format.bits) / 8;
  const pause = Buffer.alloc(Math.round(format.sampleRate * pauseSeconds) * blockAlign);
  const parts: Buffer[] = [];
  pieces.forEach((piece, index) => {
    if (index) parts.push(pause);
    parts.push(piece.data);
  });
  return pcmToWav(format, Buffer.concat(parts));
}
