import { NextResponse } from "next/server";

import { DEVICE_COOKIE, DEVICE_COOKIE_OPTIONS, parseDeviceId, mintDeviceId } from "@/generation/device";

import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, signSession } from "./session";
import { publicUser, setDeviceId, type UserRow } from "./users";

/** A JSON reply that signs the user in: session cookie + their gallery's device id. */
export async function signedIn(request: Request, user: UserRow, extra: Record<string, unknown> = {}): Promise<NextResponse> {
  const response = NextResponse.json({ ok: true, user: publicUser(user), ...extra });
  response.cookies.set(SESSION_COOKIE, await signSession(user.id, user.session_version), SESSION_COOKIE_OPTIONS);
  /* The gallery is stored per device id. The account keeps the first device's id and every
     browser it signs in on uses the same one, so the gallery follows the account. */
  const cookieDevice = parseDeviceId(readCookie(request, DEVICE_COOKIE));
  if (user.device_id && parseDeviceId(user.device_id)) {
    if (cookieDevice !== user.device_id) response.cookies.set(DEVICE_COOKIE, user.device_id, DEVICE_COOKIE_OPTIONS);
  } else {
    const device = cookieDevice ?? mintDeviceId();
    await setDeviceId(user.id, device).catch(() => null);
    if (device !== cookieDevice) response.cookies.set(DEVICE_COOKIE, device, DEVICE_COOKIE_OPTIONS);
  }
  return response;
}

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return undefined;
}

export function jsonError(message: string, status = 400, extra: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
