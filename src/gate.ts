/* Optional password gate for a public deployment. Set APP_PASSWORD and every
   page, server action and upload route asks for it once per browser (a
   one-year cookie); leave it unset and the studio stays open, as upstream.
   The cookie holds a hash of the password, so changing APP_PASSWORD signs
   every browser out. Works in the proxy and in server actions alike. */

export const GATE_COOKIE = "ohf_gate";

export const GATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

/** Paths reachable without the password: the sign-in page and public metadata. */
export const GATE_OPEN_PATHS = new Set([
  "/login",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
]);

export function gatePassword(): string {
  return process.env.APP_PASSWORD?.trim() ?? "";
}

/** The owner's password for the pages that are the owner's alone (T118 /linux).
 *
 *  It is a separate secret on purpose: APP_PASSWORD gates the whole deployment, so rotating it to
 *  keep somebody out of one page would sign every browser out of the site. `ADMIN_PASS` unlocks the
 *  owner pages only, and `/api/admin/claim` accepts either — a person who knows either one and has
 *  an account can become the owner. Both are write-only secrets on Vercel: nobody, including this
 *  code, can read them back. */
export function ownerPassword(): string {
  return process.env.ADMIN_PASS?.trim() || gatePassword();
}

export async function gateToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`openhiggsfield-gate:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function gateAccepts(cookie: string | undefined): Promise<boolean> {
  const password = gatePassword();
  if (!password) return true;
  return typeof cookie === "string" && sameText(cookie, await gateToken(password));
}

export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index++) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}
