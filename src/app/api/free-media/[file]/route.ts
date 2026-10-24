import { readFile } from "node:fs/promises";
import path from "node:path";

import { FREE_MEDIA_DIR } from "@/generation/free/pollinations";

/* Serves images and clips made by the free models when they are stored on
   this server (no Vercel Blob store connected). Clips answer byte ranges,
   which video players (Safari above all) rely on to start playback and seek. */

const FILE = /^free_(?:[vh]_)?[0-9a-f-]{36}\.(jpg|png|webp|mp4)$/;
const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
};

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const match = FILE.exec(file);
  if (!match) return new Response("Not found", { status: 404 });

  let bytes: Buffer;
  try {
    bytes = await readFile(path.join(FREE_MEDIA_DIR, file));
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const headers = {
    "content-type": TYPES[match[1]!]!,
    "cache-control": "public, max-age=31536000, immutable",
    "accept-ranges": "bytes",
  };

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    const size = bytes.length;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    }
    return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
      status: 206,
      headers: {
        ...headers,
        "content-range": `bytes ${start}-${end}/${size}`,
        "content-length": String(end - start + 1),
      },
    });
  }
  return new Response(new Uint8Array(bytes), {
    headers: { ...headers, "content-length": String(bytes.length) },
  });
}
