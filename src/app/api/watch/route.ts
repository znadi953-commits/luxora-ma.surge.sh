import { unauthorized, userFromRequest } from "@/auth/current";
import { earthWatch } from "@/live/earth";

/* Live watch: one place in, the whole picture out — aircraft overhead, satellites above it, the
   next ISS pass, nearby earthquakes, tropical systems and the weather. Every layer is a public
   keyless feed (see src/live/earth.ts), so this costs nothing beyond the request. Rate-limited per
   account to stay a good citizen of those free feeds. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WINDOW_MS = 10 * 60_000;
const LIMIT = 30;
const hits = new Map<string, number[]>();

function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5_000) for (const [key, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(key);
  return true;
}

function number(value: unknown): number | undefined {
  const parsed = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
}

async function report(input: { place?: unknown; lat?: unknown; lon?: unknown; radiusKm?: unknown }) {
  const place = typeof input.place === "string" ? input.place.trim().slice(0, 120) : "";
  const lat = number(input.lat);
  const lon = number(input.lon);
  const radiusKm = number(input.radiusKm);
  if (!place && !(lat !== undefined && lon !== undefined)) {
    return Response.json({ error: "Give a place, or a latitude and a longitude." }, { status: 400 });
  }
  try {
    const watch = await earthWatch({
      place,
      ...(lat !== undefined && lon !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : {}),
      radiusKm,
    });
    return Response.json(watch);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "The watch failed." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "Easy — the free feeds allow about 30 watches every 10 minutes." }, { status: 429 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return report(body);
}

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "Easy — the free feeds allow about 30 watches every 10 minutes." }, { status: 429 });
  const params = new URL(request.url).searchParams;
  return report({
    place: params.get("place") ?? params.get("q") ?? "",
    lat: params.get("lat") ?? undefined,
    lon: params.get("lon") ?? undefined,
    radiusKm: params.get("km") ?? params.get("radiusKm") ?? undefined,
  });
}
