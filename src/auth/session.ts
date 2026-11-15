/* Sign-in sessions: a signed cookie (HMAC-SHA256 with AUTH_SECRET) holding the user id, a
   session version (bumped to sign every device out) and an expiry. Uses Web Crypto only, so
   the proxy can check it without the database; route handlers then load the user to check the
   version and the ban flag. */

export const SESSION_COOKIE = "zin_session";
export const SESSION_DAYS = 30;

/* `secure` means "only over https". That is right on Vercel and wrong on the free http tunnel the
   studio is demoed through, where a Secure cookie is dropped by the browser and every sign-in
   silently fails. ALLOW_INSECURE_COOKIE exists for exactly that case: a preview served over http,
   never set in production. */
const INSECURE_PREVIEW = process.env.ALLOW_INSECURE_COOKIE === "1";

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" && !INSECURE_PREVIEW,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * SESSION_DAYS,
};

export type Session = { uid: string; sv: number; exp: number };

function secret(): string {
  const value = process.env.AUTH_SECRET?.trim() || process.env.ROUTER_SECRET?.trim() || "";
  if (!value) throw new Error("AUTH_SECRET is not set.");
  return value;
}

const encoder = new TextEncoder();
let keyPromise: Promise<CryptoKey> | null = null;
let keyFor = "";

function key(): Promise<CryptoKey> {
  const value = secret();
  if (!keyPromise || keyFor !== value) {
    keyFor = value;
    keyPromise = crypto.subtle.importKey("raw", encoder.encode(`zin-session:${value}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  }
  return keyPromise;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function signSession(uid: string, sv: number): Promise<string> {
  const payload: Session = { uid, sv, exp: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await key(), encoder.encode(body)));
  return `${body}.${toBase64Url(signature)}`;
}

export async function readSession(token: string | undefined | null): Promise<Session | null> {
  if (!token || token.length > 1000) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  try {
    const sigBytes = fromBase64Url(signature);
    const ok = await crypto.subtle.verify("HMAC", await key(), sigBytes as BufferSource, encoder.encode(body));
    if (!ok) return null;
    const session = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as Session;
    if (typeof session.uid !== "string" || typeof session.sv !== "number" || typeof session.exp !== "number") return null;
    if (session.exp * 1000 < Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

/** The session cookie's value from a request's Cookie header. */
export function sessionFromCookieHeader(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === SESSION_COOKIE) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return undefined;
}
