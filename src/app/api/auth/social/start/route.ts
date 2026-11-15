import { cookies } from "next/headers";

import { authorizeUrl, providerById, randomToken, safeNext, stateCookie, type ProviderId } from "@/auth/oauth";
import { getSocial } from "@/db/settings";
import { SITE_URL } from "@/site";

/* The first half of a social sign-in: mint a state and a PKCE verifier, keep them in a short cookie,
 * and send the browser to the provider. Nothing about the visitor is stored yet. */

export const dynamic = "force-dynamic";

export const SOCIAL_COOKIE = "zin_oauth";
const TEN_MINUTES = 60 * 10;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const provider = providerById(url.searchParams.get("provider") ?? "");
  const origin = url.origin || SITE_URL;
  if (!provider) {
    return Response.json({ error: "Unknown provider. Use google or github." }, { status: 400 });
  }

  const social = await getSocial();
  const config = social[provider.id as ProviderId];
  if (!config.clientId || !config.clientSecret) {
    /* an honest answer instead of a silent bounce: the owner has one step left to do */
    return Response.redirect(`${origin}/login?social=unconfigured&provider=${provider.id}`, 302);
  }

  const state = randomToken(24);
  const verifier = randomToken(48);
  const next = safeNext(url.searchParams.get("next") ?? "/home");

  const store = await cookies();
  store.set(SOCIAL_COOKIE, stateCookie(state, verifier, next), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TEN_MINUTES,
  });

  return Response.redirect(authorizeUrl({ provider, clientId: config.clientId, origin, state, verifier, next }), 302);
}
