import { chargeRequest } from "@/billing/charge";
import { searchGoogleMaps, searchOpenStreetMap, type Place } from "@/leads/maps";

/* Businesses of a kind in a place (Google Maps through the free page reader, OpenStreetMap
   when that fails or finds nothing). Signed-in users; refunded when nothing is found. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { what?: unknown; where?: unknown; source?: unknown };
  const what = typeof body.what === "string" ? body.what.trim().slice(0, 80) : "";
  const where = typeof body.where === "string" ? body.where.trim().slice(0, 80) : "";
  if (!what) return Response.json({ error: "Write what to look for (restaurants, dentists, hair salons…)." }, { status: 400 });
  const charge = await chargeRequest(request, [{ feature: "leads_search" }], `Business search: ${what}${where ? ` in ${where}` : ""}`);
  if (charge instanceof Response) return charge;
  const notes: string[] = [];
  let places: Place[] = [];
  let source: "google" | "osm" = "google";
  if (body.source !== "osm") {
    try {
      places = await searchGoogleMaps(what, where);
      if (!places.length) notes.push("Google Maps showed no list for this search.");
    } catch (error) {
      notes.push(`Google Maps: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!places.length) {
    source = "osm";
    try {
      places = await searchOpenStreetMap(what, where);
    } catch (error) {
      notes.push(`OpenStreetMap: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (!places.length) {
    await charge.refund("nothing found");
    return Response.json({ error: notes.join(" ") || "Nothing found — try other words or a bigger area.", places: [] }, { status: 502 });
  }
  return Response.json({ source, places, notes }, { headers: charge.headers });
}
