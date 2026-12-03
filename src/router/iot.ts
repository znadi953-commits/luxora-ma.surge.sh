import { query, t } from "@/db";
import { analyzeTelemetry, type Telemetry, type TelemetryReport } from "./frontier";

/* IoT Hardware Bridge (lot « 30 réels » n°5) : un appareil du propriétaire
   (ESP32…) POSTe sa télémétrie avec un jeton d'appareil (IOT_DEVICE_TOKEN).
   On stocke, on analyse (frontier), on alerte. Lecture seule côté monde
   réel : commander un actionneur passe par une proposition approuvée. */

export type IotReading = { id: number; device: string; payload: Telemetry; status: string; alerts: string; created_at: string };

export function deviceTokenOk(header: string | null): boolean {
  const expected = process.env.IOT_DEVICE_TOKEN;
  return Boolean(expected) && Boolean(header) && header === expected;
}

export async function ingestReading(device: string, payload: Telemetry): Promise<{ report: TelemetryReport; id: number | null }> {
  const report = analyzeTelemetry(payload);
  try {
    const rows = await query<{ id: number }>(
      `insert into ${t("iot_readings")} (device, payload, status, alerts) values ($1, $2::jsonb, $3, $4) returning id`,
      [device.slice(0, 60), JSON.stringify(payload), report.status, report.alerts.join(" ")],
    );
    return { report, id: rows[0]?.id ?? null };
  } catch {
    return { report, id: null };
  }
}

export async function listReadings(device?: string, limit = 20): Promise<IotReading[]> {
  try {
    if (device) return await query<IotReading>(`select id, device, payload, status, alerts, created_at from ${t("iot_readings")} where device = $1 order by created_at desc limit $2`, [device, limit]);
    return await query<IotReading>(`select id, device, payload, status, alerts, created_at from ${t("iot_readings")} order by created_at desc limit $1`, [limit]);
  } catch {
    return [];
  }
}
