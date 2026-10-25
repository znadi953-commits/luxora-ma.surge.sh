import { NextResponse } from "next/server";

/* GET /api/stock/file?u=<https://images-assets.nasa.gov/...>

   NASA's media host serves the files but sends no CORS header, so the browser
   cannot read the bytes — which means the montage (FFmpeg in the browser) can
   not cut them. This route pipes those bytes through us with CORS on, keeping
   Range support so seeking and trimming still work.

   Only the archives we search are allowed through, so it cannot be used as an
   open proxy. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const HOSTS = [
  "images-assets.nasa.gov",
  "archive.org",
  "upload.wikimedia.org",
  "commons.wikimedia.org",
];
const TYPES = ["video/", "image/", "audio/", "application/octet-stream"];

function allowed(host: string): boolean {
  const clean = host.toLowerCase();
  if (HOSTS.includes(clean)) return true;
  /* archive.org redirects to a per-item host: ia<digits>.us.archive.org or
     dn<digits>.<state>.archive.org */
  if (clean.endsWith(".archive.org")) return true;
  return false;
}

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("u") ?? "";
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: "bad url" }, { status: 400 });
  }
  if (!/^https?:$/.test(target.protocol) || !allowed(target.hostname)) {
    return NextResponse.json({ error: "host not allowed" }, { status: 403 });
  }

  const range = request.headers.get("range");
  let upstream: Response;
  try {
    upstream = await fetch(target.toString(), {
      headers: {
        "user-agent": "ZinStudioBot/1.0 (+https://luxora-studio-blush.vercel.app)",
        ...(range ? { range } : {}),
      },
      signal: AbortSignal.timeout(45_000),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "the archive did not answer" }, { status: 502 });
  }

  const type = (upstream.headers.get("content-type") ?? "application/octet-stream").toLowerCase();
  if (!upstream.ok && upstream.status !== 206) {
    return NextResponse.json({ error: `the archive answered ${upstream.status}` }, { status: upstream.status });
  }
  if (!TYPES.some((entry) => type.startsWith(entry))) {
    return NextResponse.json({ error: "not media" }, { status: 415 });
  }

  const headers = new Headers({
    "content-type": type,
    "access-control-allow-origin": "*",
    "cache-control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    "accept-ranges": "bytes",
  });
  for (const name of ["content-length", "content-range"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
