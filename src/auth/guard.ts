import { forbidden, isAdmin, unauthorized, userFromRequest } from "./current";
import type { UserRow } from "./users";

/** For API routes: the signed-in user, or a 401 reply. */
export async function requireUser(request: Request): Promise<UserRow | Response> {
  const user = await userFromRequest(request);
  return user ?? unauthorized();
}

/** For admin-only API routes: the signed-in admin, or a 401/403 reply. */
export async function requireAdmin(request: Request): Promise<UserRow | Response> {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  return isAdmin(user) ? user : forbidden();
}
