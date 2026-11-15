/* Put the index at the front of a clip — in pure JavaScript, in the same request that made it.
 *
 * Every free video model this site uses hands back an MP4 written the lazy way: the pictures first,
 * the index (`moov`) last. On a desktop the browser downloads the whole file and plays it, so nobody
 * notices. On a phone — and in an <video> tag that starts before the download ends — the player has
 * no index yet, so it shows a black rectangle, or refuses, which reads to a person as "the video is
 * broken". The T93 audit found this by reading three real clips this site had made: all three had
 * `moov` after `mdat`.
 *
 * The fix is a re-order plus an offset patch: move `moov` in front of `mdat`, then add the distance
 * the data moved to every chunk offset in `stco`/`co64`. No re-encode, no ffmpeg, no quality loss,
 * and the pictures are byte-identical afterwards. Also drops the encoder tag and the creation times,
 * which are a fingerprint nobody needs in a file they are about to publish.
 */

type Box = { type: string; start: number; end: number; header: number };

function boxes(bytes: Buffer, start = 0, end = bytes.length): Box[] {
  const found: Box[] = [];
  let at = start;
  while (at + 8 <= end) {
    let size = bytes.readUInt32BE(at);
    const type = bytes.subarray(at + 4, at + 8).toString("latin1");
    let header = 8;
    if (size === 1) {
      if (at + 16 > end) break;
      size = Number(bytes.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header || at + size > end) break;
    found.push({ type, start: at, end: at + size, header });
    at += size;
  }
  return found;
}

/** The chunk-offset tables inside a moov, found by walking the tree, not by guessing offsets. */
function offsetTables(moov: Buffer, base: number): { start: number; from: number; to: number; wide: boolean }[] {
  const tables: { start: number; from: number; to: number; wide: boolean }[] = [];
  const walk = (start: number, end: number, depth: number) => {
    if (depth > 8) return;
    for (const box of boxes(moov, start, end)) {
      if (box.type === "stco" || box.type === "co64") {
        const count = moov.readUInt32BE(box.start + box.header + 4);
        const entry = box.type === "co64" ? 8 : 4;
        tables.push({
          start: base + box.start + box.header + 8,
          from: base + box.start + box.header + 8,
          to: base + box.start + box.header + 8 + count * entry,
          wide: entry === 8,
        });
        continue;
      }
      if (["trak", "mdia", "minf", "stbl", "moov", "edts", "dinf"].includes(box.type)) {
        walk(box.start + box.header, box.end, depth + 1);
      }
    }
  };
  walk(0, moov.length, 0);
  return tables;
}

export type FaststartResult = { bytes: Buffer; changed: boolean; moved: number; dropped: string[] };

/** Returns the same clip with its index first, or the original bytes when there was nothing to do. */
export function makeFaststart(input: Buffer): FaststartResult {
  const top = boxes(input);
  const moov = top.find((box) => box.type === "moov");
  const mdat = top.find((box) => box.type === "mdat");
  if (!moov || !mdat) return { bytes: input, changed: false, moved: 0, dropped: [] };
  if (moov.start < mdat.start) return { bytes: input, changed: false, moved: 0, dropped: [] };

  /* ftyp stays first (players sniff it), then the index, then the pictures, then whatever is left */
  const head = top.filter((box) => box.type === "ftyp");
  const rest = top.filter((box) => box !== moov && box !== mdat && box.type !== "ftyp");
  const dropped: string[] = [];
  const kept = rest.filter((box) => {
    /* free/skip are padding; udta and meta carry the encoder name and the creation time */
    if (["free", "skip", "udta", "meta", "wide"].includes(box.type)) {
      dropped.push(box.type);
      return false;
    }
    return true;
  });

  /* work on a copy of moov so the offsets can be patched in place */
  const moovBytes = Buffer.from(input.subarray(moov.start, moov.end));
  const moovTop = boxes(moovBytes);
  const udta = moovTop.find((box) => box.type === "udta");
  const cleanMoov = udta
    ? Buffer.concat([moovBytes.subarray(0, udta.start), moovBytes.subarray(udta.end)])
    : moovBytes;
  if (udta) dropped.push("udta");

  /* zero the creation/modification times: they are a clock fingerprint, not information */
  for (const box of boxes(cleanMoov)) {
    if (box.type !== "mvhd" && box.type !== "tkhd" && box.type !== "mdhd") continue;
    const version = cleanMoov[box.start + box.header]!;
    const at = box.start + box.header + 4;
    if (version === 0) {
      cleanMoov.writeUInt32BE(0, at);
      cleanMoov.writeUInt32BE(0, at + 4);
    } else if (version === 1) {
      cleanMoov.writeBigUInt64BE(BigInt(0), at);
      cleanMoov.writeBigUInt64BE(BigInt(0), at + 8);
    }
  }

  /* where the pictures land now: after ftyp + the (possibly shorter) moov */
  const ftypLength = head.reduce((sum, box) => sum + (box.end - box.start), 0);
  const newMdatPayload = ftypLength + cleanMoov.length + (mdat.start + mdat.header - (mdat.start + mdat.header)) + mdat.header;
  const oldMdatPayload = mdat.start + mdat.header;
  const delta = newMdatPayload - oldMdatPayload;

  let patched = 0;
  for (const table of offsetTables(cleanMoov, 0)) {
    const count = (table.to - table.from) / (table.wide ? 8 : 4);
    for (let index = 0; index < count; index += 1) {
      const at = table.from + index * (table.wide ? 8 : 4);
      if (at + (table.wide ? 8 : 4) > cleanMoov.length) break;
      if (table.wide) {
        cleanMoov.writeBigUInt64BE(cleanMoov.readBigUInt64BE(at) + BigInt(delta), at);
      } else {
        cleanMoov.writeUInt32BE(cleanMoov.readUInt32BE(at) + delta, at);
      }
      patched += 1;
    }
  }
  if (patched === 0) return { bytes: input, changed: false, moved: 0, dropped: [] };

  const parts: Buffer[] = [...head.map((box) => input.subarray(box.start, box.end)), cleanMoov];
  parts.push(input.subarray(mdat.start, mdat.end));
  for (const box of kept) parts.push(input.subarray(box.start, box.end));
  return { bytes: Buffer.concat(parts), changed: true, moved: delta, dropped };
}
