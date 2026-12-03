import { isAdmin, unauthorized, userFromRequest } from "@/auth/current";
import { deviceTokenOk, ingestReading, listReadings } from "@/router/iot";
import type { Telemetry } from "@/router/frontier";

/* /api/iot — Hardware Bridge : POST d'un appareil (jeton IOT_DEVICE_TOKEN),
   GET du propriétaire (admin) pour relire les dernières mesures. */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!deviceTokenOk(request.headers.get("x-device-token"))) {
    return Response.json({ error: "Jeton d'appareil invalide ou IOT_DEVICE_TOKEN non configuré." }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as { device?: string; telemetry?: Telemetry };
  if (!body.device) return Response.json({ error: "device requis" }, { status: 400 });
  const { report, id } = await ingestReading(body.device, body.telemetry ?? {});
  return Response.json({ id, report });
}

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!isAdmin(user)) return Response.json({ error: "Propriétaire uniquement." }, { status: 403 });
  const device = new URL(request.url).searchParams.get("device") ?? undefined;
  return Response.json({ readings: await listReadings(device) });
}
