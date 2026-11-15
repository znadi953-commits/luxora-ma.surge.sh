import { cookies } from "next/headers";

import { dbConfigured } from "@/db";

import { readSession, SESSION_COOKIE, sessionFromCookieHeader } from "./session";
import { getUserById, publicUser, type PublicUser, type UserRow } from "./users";

/* Who is calling: the signed session cookie, checked against the database (session version and
   ban flag), so "sign out everywhere", password changes and bans take effect at once. */

async function userFromToken(token: string | undefined): Promise<UserRow | null> {
  if (!dbConfigured()) return null;
  const session = await readSession(token);
  if (!session) return null;
  const user = await getUserById(session.uid);
  if (!user || user.banned || user.session_version !== session.sv) return null;
  return user;
}

/** For route handlers: the signed-in user behind a request, or null. */
export async function userFromRequest(request: Request): Promise<UserRow | null> {
  return userFromToken(sessionFromCookieHeader(request.headers.get("cookie")));
}

/** For server components and server actions. */
export async function currentUser(): Promise<UserRow | null> {
  const store = await cookies();
  return userFromToken(store.get(SESSION_COOKIE)?.value);
}

export async function currentPublicUser(): Promise<PublicUser | null> {
  const user = await currentUser();
  return user ? publicUser(user) : null;
}

export function isAdmin(user: Pick<UserRow, "role"> | null | undefined): boolean {
  return user?.role === "admin";
}

export function unauthorized(message = "Sign in to continue."): Response {
  return Response.json({ error: message, code: "auth" }, { status: 401 });
}

export function forbidden(message = "Only the site admin can do that."): Response {
  return Response.json({ error: message, code: "admin" }, { status: 403 });
}

/** The request's client IP as Vercel reports it. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return (forwarded.split(",")[0] ?? "").trim() || request.headers.get("x-real-ip")?.trim() || "unknown";
}
