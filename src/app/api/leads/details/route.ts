import { chargeRequest } from "@/billing/charge";
import { googlePlaceDetails } from "@/leads/maps";

/* One business's phone, website, full address and opening hours (its Google Maps panel). */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { name?: unknown; address?: unknown; where?: unknown };
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  if (!name) return Response.json({ error: "Missing the business name" }, { status: 400 });
  const address = typeof body.address === "string" ? body.address.trim().slice(0, 160) : "";
  const where = typeof body.where === "string" ? body.where.trim().slice(0, 80) : "";
  const charge = await chargeRequest(request, [{ feature: "leads_details" }], `Business details: ${name}`);
  if (charge instanceof Response) return charge;
  try {
    return Response.json(await googlePlaceDetails(name, address, where), { headers: charge.headers });
  } catch (error) {
    await charge.refund("details failed");
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
