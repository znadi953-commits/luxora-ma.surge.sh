import { clientIp, unauthorized, userFromRequest } from "@/auth/current";
import { jsonError, readJson } from "@/auth/respond";
import { allowAttempt, updateUserAdmin } from "@/auth/users";
import { ownerPassword, sameText } from "@/gate";

export const runtime = "nodejs";

/* The site owner becomes admin by typing the site's admin password (APP_PASSWORD on Vercel)
   once while signed in. Admin e-mails can also be listed in ADMIN_EMAILS. */
export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!(await allowAttempt(`claim:${clientIp(request)}`, 8, 3600))) return jsonError("Too many attempts. Try again later.", 429);
  /* either secret works: the site gate password, or the owner password set for the owner pages */
  const password = ownerPassword();
  if (!password) return jsonError("No admin password is set on the server (APP_PASSWORD or ADMIN_PASS).", 400);
  const body = await readJson(request);
  if (!sameText(String(body.password ?? ""), password)) return jsonError("That is not the admin password.", 403);
  await updateUserAdmin(user.id, { role: "admin" });
  return Response.json({ ok: true });
}
