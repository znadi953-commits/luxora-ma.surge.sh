import { randomBytes } from "node:crypto";

import { clientIp } from "@/auth/current";
import { exchangeCode, fetchProfile, identityFrom, providerById, readStateCookie, safeNext, sameState, type Identity } from "@/auth/oauth";
import { hashPassword } from "@/auth/password";
import { readCookie } from "@/auth/respond";
import { allowAttempt, createUser, getUserByEmail, normalizeEmail, signupsFromDevice, signupsFromIp } from "@/auth/users";
import { dbConfigured } from "@/db";
import { getPricing, getSocial } from "@/db/settings";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, signSession } from "@/auth/session";
import { setDeviceId, type UserRow } from "@/auth/users";
import { DEVICE_COOKIE, DEVICE_COOKIE_OPTIONS, mintDeviceId, parseDeviceId } from "@/generation/device";
import { SITE_URL } from "@/site";

import { SOCIAL_COOKIE } from "../start/route";

/* The second half: the provider sends the visitor back with a code. Verify the state against the
 * cookie, exchange the code (with the PKCE verifier), read the profile, and either sign the account
 * in or create it — then land on the page they asked for.
 *
 * Every failure lands back on /login with a short code, never on a stack trace. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function back(request: Request, query: string): Response {
  const origin = new URL(request.url).origin || SITE_URL;
  const response = Response.redirect(`${origin}/login?${query}`, 302);
  return response;
}

/** A redirect that carries the session: the browser must land on a page with the cookie already set. */
async function signInAndRedirect(request: Request, user: UserRow, next: string, origin: string): Promise<Response> {
  const response = Response.redirect(`${origin}${safeNext(next)}`, 302);
  const headers = new Headers(response.headers);
  headers.append("set-cookie", `${SESSION_COOKIE}=${await signSession(user.id, user.session_version)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_COOKIE_OPTIONS.maxAge}${SESSION_COOKIE_OPTIONS.secure ? "; Secure" : ""}`);
  /* the gallery is kept per device: adopt the account's id, or mint one for this browser */
  const cookieDevice = parseDeviceId(readCookie(request, DEVICE_COOKIE));
  const device = user.device_id && parseDeviceId(user.device_id) ? user.device_id : (cookieDevice ?? mintDeviceId());
  if (!user.device_id) await setDeviceId(user.id, device).catch(() => null);
  if (device !== cookieDevice) {
    headers.append("set-cookie", `${DEVICE_COOKIE}=${device}; Path=/; SameSite=Lax; Max-Age=${DEVICE_COOKIE_OPTIONS.maxAge}${DEVICE_COOKIE_OPTIONS.secure ? "; Secure" : ""}`);
  }
  return new Response(null, { status: 302, headers });
}

export async function GET(request: Request) {
  if (!dbConfigured()) return back(request, "social=nodb");

  const url = new URL(request.url);
  const provider = providerById(url.searchParams.get("provider") ?? "");
  if (!provider) return back(request, "social=provider");

  const providerError = url.searchParams.get("error");
  if (providerError) return back(request, `social=denied&provider=${provider.id}`);

  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  if (!code || !state) return back(request, "social=missing");

  const raw = readCookie(request, SOCIAL_COOKIE) ?? "";
  const kept = readStateCookie(raw);
  if (!kept || !sameState(kept.s, state)) return back(request, "social=state");

  const social = await getSocial();
  const config = social[provider.id];
  if (!config.clientId || !config.clientSecret) return back(request, "social=unconfigured");

  const origin = url.origin || SITE_URL;

  let identity: Identity;
  try {
    const token = await exchangeCode({ provider, code, verifier: kept.v, clientId: config.clientId, clientSecret: config.clientSecret, origin });
    if ("error" in token) return back(request, `social=token&provider=${provider.id}`);
    const profile = await fetchProfile(provider, token.accessToken);
    if ("error" in profile) return back(request, `social=profile&provider=${provider.id}`);
    const emails = (profile as Record<string, unknown>).__emails;
    const mapped = identityFrom(provider.id, profile, emails);
    if ("error" in mapped) return back(request, `social=email&provider=${provider.id}`);
    identity = mapped;
  } catch {
    return back(request, `social=network&provider=${provider.id}`);
  }

  const email = normalizeEmail(identity.email);

  /* a returning visitor */
  const existing = await getUserByEmail(email);
  if (existing) {
    if (existing.banned) return back(request, "social=banned");
    return signInAndRedirect(request, existing, kept.n, origin);
  }

  /* a new one: same welcome bonus as an e-mail sign-up, under the same anti-farming checks */
  const ip = clientIp(request);
  if (!(await allowAttempt(`signup-ip:${ip}`, 40, 3600))) return back(request, "social=limit");
  const device = parseDeviceId(readCookie(request, DEVICE_COOKIE)) ?? "";
  const pricing = await getPricing();
  const farmed = (await signupsFromIp(ip, 24)) >= 30 || (device !== "" && (await signupsFromDevice(device)) >= 2);

  /* No password is set: a random one is hashed so the column is never empty, and the password
     form cannot be used to guess a way into a social account. */
  const created = await createUser({
    email,
    name: identity.name,
    passwordHash: await hashPassword(randomBytes(24).toString("base64url")),
    bonus: farmed ? 0 : pricing.signupBonus,
    ip,
    device: device || null,
  });
  if (created === "taken") {
    const raced = await getUserByEmail(email);
    if (raced) return signInAndRedirect(request, raced, kept.n, origin);
    return back(request, "social=taken");
  }
  return signInAndRedirect(request, created, kept.n, origin);
}
