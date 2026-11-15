import { composeMusic, describeMusic, musicFile, parseScale } from "@/music/compose";

export const runtime = "nodejs";

/* A piece of music, made here.
 *
 * The link IS the instrument: every parameter that decided the piece is in the query, so the same
 * link plays the same music tomorrow, and the file can be downloaded or dropped into /montage as a
 * track. No key, no queue, no GPU, no model — which is why it works when everything else does not.
 *
 *   /api/music?brief=iftar&seconds=24&seed=7
 *   /api/music?scale=hijaz&bpm=70&seconds=30&seed=42&download=1
 */

function whole(value: string | null, fallback: number, low: number, high: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(low, Math.min(high, Math.round(parsed)));
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const brief = (url.searchParams.get("brief") ?? url.searchParams.get("mood") ?? "").slice(0, 200);
  const scale = parseScale(url.searchParams.get("scale"));
  const seconds = whole(url.searchParams.get("seconds"), 24, 6, 45);
  const seed = whole(url.searchParams.get("seed"), 0, 0, 2_147_483_647) || ((Date.now() / 1000) | 0) % 100000;
  const bpm = whole(url.searchParams.get("bpm"), scale === "hijaz" || scale === "nahawand" ? 78 : 92, 50, 150);
  const download = url.searchParams.get("download") === "1";

  const composition = composeMusic({ brief, scale, seconds, seed, bpm });
  const { wav } = musicFile({ brief, scale, seconds, seed, bpm });
  const name = `zin-${composition.scale}-${composition.seed}.wav`;

  return new Response(wav as unknown as BodyInit, {
    headers: {
      "content-type": "audio/wav",
      "content-length": String(wav.byteLength),
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      /* the same link is the same audio: let every cache keep it */
      "cache-control": "public, max-age=31536000, immutable",
      "x-zin-music": encodeURIComponent(describeMusic(composition)),
      "x-zin-scale": composition.scale,
      "x-zin-seed": String(composition.seed),
    },
  });
}

/** The shape of a piece without rendering it — what the agent reads before it promises anything. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { brief?: string; scale?: string; seconds?: number; seed?: number; bpm?: number };
  const composition = composeMusic({
    brief: String(body.brief ?? "").slice(0, 200),
    scale: parseScale(body.scale),
    seconds: Number(body.seconds) || 24,
    seed: Number(body.seed) || undefined,
    bpm: Number(body.bpm) || undefined,
  });
  return Response.json({ plan: describeMusic(composition), composition: { ...composition, notes: composition.notes.length } });
}
