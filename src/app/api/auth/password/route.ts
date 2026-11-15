import { NextResponse } from "next/server";

import { unauthorized, userFromRequest } from "@/auth/current";
import { hashPassword, passwordProblem, verifyPassword } from "@/auth/password";
import { jsonError, readJson } from "@/auth/respond";
import { SESSION_COOKIE, SESSION_COOKIE_OPTIONS, signSession } from "@/auth/session";
import { setPasswordHash } from "@/auth/users";

export const runtime = "nodejs";

/** Change password (signs out every other device). */
export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const body = await readJson(request);
  const current = String(body.current ?? "");
  const next = String(body.next ?? "");
  if (!(await verifyPassword(current, user.password_hash))) return jsonError("Your current password is not right.", 400);
  const problem = passwordProblem(next);
  if (problem) return jsonError(problem);
  const version = await setPasswordHash(user.id, await hashPassword(next));
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, await signSession(user.id, version), SESSION_COOKIE_OPTIONS);
  return response;
}
