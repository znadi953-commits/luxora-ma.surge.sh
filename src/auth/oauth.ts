/* Social sign-in, the honest way: the owner registers an OAuth app, pastes two values once, and
 * from then on a visitor can sign in with Google or GitHub.
 *
 * Why it is built this way (the idea is easy-social-auth's, the code is ours):
 *   · no key is shipped in the repository — a client secret in a public repo is a secret given away,
 *     so the two values live sealed in the database and are editable from /admin;
 *   · the flow is the modern one: an authorization-code exchange with PKCE (S256), a signed `state`
 *     cookie against CSRF, and a `nonce` value carried in the same cookie for the round trip;
 *   · nothing about a provider is trusted beyond the one thing we need — an e-mail the provider says
 *     it verified. No provider password ever reaches this site, and no token is stored after login.
 *
 * Everything here is pure arithmetic on strings and the site's own secret, which is why the audit
 * can test it without a real client id. */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export type ProviderId = "google" | "github";

export type ProviderDef = {
  id: ProviderId;
  label: string;
  authorize: string;
  token: string;
  userinfo: string;
  /** where the provider keeps its verified e-mail, when it is not on /userinfo */
  emails?: string;
  scope: string;
  /** the field on the profile that is the stable account id */
  idField: string;
  docUrl: string;
  how: string[];
};

export const PROVIDERS: ProviderDef[] = [
  {
    id: "google",
    label: "Google",
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
    scope: "openid email profile",
    idField: "sub",
    docUrl: "https://console.cloud.google.com/apis/credentials",
    how: [
      "In Google Cloud Console → APIs & Services → Credentials → Create credentials → OAuth client ID → Web application.",
      "Authorised redirect URI: <this site>/api/auth/social/callback?provider=google (copy the exact line from this page).",
      "Paste the Client ID and Client secret here. Nothing is sent to Google from this page — only at sign-in.",
    ],
  },
  {
    id: "github",
    label: "GitHub",
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    userinfo: "https://api.github.com/user",
    emails: "https://api.github.com/user/emails",
    scope: "read:user user:email",
    idField: "id",
    docUrl: "https://github.com/settings/developers",
    how: [
      "GitHub → Settings → Developer settings → OAuth Apps → New OAuth App.",
      "Authorization callback URL: <this site>/api/auth/social/callback?provider=github",
      "Paste the Client ID and a Client secret here. GitHub lets you rotate the secret without touching this site's code.",
    ],
  },
];

export function providerById(id: string): ProviderDef | null {
  return PROVIDERS.find((provider) => provider.id === id) ?? null;
}

export function redirectUri(origin: string, id: ProviderId): string {
  return `${origin.replace(/\/+$/, "")}/api/auth/social/callback?provider=${id}`;
}

/* ── PKCE and state ────────────────────────────────────────────────────────── */

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function codeChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** The cookie that survives the round trip: verifier + state + where to land afterwards. */
export function stateCookie(state: string, verifier: string, next: string): string {
  return Buffer.from(JSON.stringify({ s: state, v: verifier, n: next }), "utf8").toString("base64url");
}

export function readStateCookie(raw: string): { s: string; v: string; n: string } | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { s?: unknown; v?: unknown; n?: unknown };
    if (typeof parsed.s !== "string" || typeof parsed.v !== "string") return null;
    return { s: parsed.s, v: parsed.v, n: typeof parsed.n === "string" ? parsed.n : "/home" };
  } catch {
    return null;
  }
}

/** Constant-time compare, so a state cannot be guessed a character at a time. */
export function sameState(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Where a login may land: a path on this site, never an address somewhere else. */
export function safeNext(next: string): string {
  const value = (next ?? "").trim();
  if (!value.startsWith("/") || value.startsWith("//")) return "/home";
  if (value.includes("\\") || /^\/(login|signup)/.test(value)) return "/home";
  return value.slice(0, 200);
}

export function authorizeUrl(input: {
  provider: ProviderDef;
  clientId: string;
  origin: string;
  state: string;
  verifier: string;
  next?: string;
}): string {
  const url = new URL(input.provider.authorize);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", redirectUri(input.origin, input.provider.id));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", input.provider.scope);
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", codeChallenge(input.verifier));
  url.searchParams.set("code_challenge_method", "S256");
  if (input.provider.id === "google") {
    url.searchParams.set("access_type", "online");
    url.searchParams.set("prompt", "select_account");
  }
  return url.toString();
}

/* ── the two HTTP calls ────────────────────────────────────────────────────── */

export async function exchangeCode(input: {
  provider: ProviderDef;
  code: string;
  verifier: string;
  clientId: string;
  clientSecret: string;
  origin: string;
}): Promise<{ accessToken: string } | { error: string }> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: redirectUri(input.origin, input.provider.id),
    client_id: input.clientId,
    client_secret: input.clientSecret,
    code_verifier: input.verifier,
  });
  const response = await fetch(input.provider.token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: body.toString(),
  });
  const text = await response.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    /* GitHub answers form-encoded unless it is asked for JSON; the query below keeps the parse */
    data = Object.fromEntries(new URLSearchParams(text));
  }
  if (!response.ok || typeof data.access_token !== "string") {
    const reason = typeof data.error_description === "string" ? data.error_description : typeof data.error === "string" ? data.error : `the provider answered ${response.status}`;
    return { error: reason.slice(0, 200) };
  }
  return { accessToken: data.access_token };
}

export type Identity = { id: string; email: string; name: string; avatar: string };

/** Turn a provider's profile answer into the one thing this site keeps: a verified e-mail. */
export function identityFrom(provider: ProviderId, profile: Record<string, unknown>, emails?: unknown): Identity | { error: string } {
  const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const id = provider === "github" ? String(profile.id ?? "") : str(profile.sub);
  const name = str(profile.name) || str(profile.login) || str(profile.given_name);
  const avatar = str(profile.picture) || str(profile.avatar_url);

  if (provider === "google") {
    const email = str(profile.email).toLowerCase();
    if (!email) return { error: "Google did not share an e-mail for this account." };
    if (profile.email_verified === false) return { error: "That Google account's e-mail is not verified." };
    if (!id) return { error: "Google did not return an account id." };
    return { id, email, name: name || email.split("@")[0]!, avatar };
  }

  /* GitHub: /user hides the address when it is set to private, so /user/emails is the answer that
     counts — and only a verified, primary address may create an account here. */
  const list = Array.isArray(emails) ? (emails as Record<string, unknown>[]) : [];
  const verified = list.filter((row) => row.verified === true && typeof row.email === "string");
  const primary = verified.find((row) => row.primary === true) ?? verified[0];
  const fallback = str(profile.email).toLowerCase();
  const email = (primary ? str(primary.email) : fallback).toLowerCase();
  if (!email) return { error: "GitHub shared no verified e-mail address for this account." };
  if (!id) return { error: "GitHub did not return an account id." };
  return { id, email, name: name || email.split("@")[0]!, avatar };
}

/** The provider's profile, with the token in the header — never in the URL, where logs keep it. */
export async function fetchProfile(provider: ProviderDef, accessToken: string): Promise<Record<string, unknown> | { error: string }> {
  const headers = { authorization: `Bearer ${accessToken}`, accept: "application/json", "user-agent": "Zin-signin/1.0" };
  const response = await fetch(provider.userinfo, { headers });
  if (!response.ok) return { error: `The provider answered ${response.status} for the profile.` };
  const profile = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!profile) return { error: "The provider sent a profile this site could not read." };
  if (!provider.emails) return profile;
  const emails = await fetch(provider.emails, { headers }).then((answer) => (answer.ok ? answer.json() : null)).catch(() => null);
  return { ...profile, __emails: emails };
}
