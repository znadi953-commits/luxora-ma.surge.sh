import { clientIp } from "@/auth/current";
import { hashPassword, verifyPassword } from "@/auth/password";
import { jsonError, readJson, signedIn } from "@/auth/respond";
import { adminEmails, allowAttempt, getUserByEmail, normalizeEmail, updateUserAdmin } from "@/auth/users";
import { dbConfigured } from "@/db";

export const runtime = "nodejs";

let dummyHash: Promise<string> | null = null;

export async function POST(request: Request) {
  if (!dbConfigured()) return jsonError("Accounts are not set up yet (no database).", 503);
  const body = await readJson(request);
  const email = normalizeEmail(String(body.email ?? ""));
  const password = String(body.password ?? "");
  if (!email || !password) return jsonError("Enter your e-mail and password.");

  const ip = clientIp(request);
  /* Per address: 10 tries in 15 minutes (that is the real lock). Per network: a high ceiling,
     because mobile carriers and cafés put many people behind one address — a low one there
     locks out innocent users, not attackers. */
  if (!(await allowAttempt(`login-email:${email}`, 10, 900)) || !(await allowAttempt(`login-ip:${ip}`, 150, 900))) {
    return jsonError("Too many attempts. Wait 15 minutes and try again.", 429);
  }

  const user = await getUserByEmail(email);
  if (!user) {
    /* Same work as a real check, so the reply time doesn't reveal which e-mails exist. */
    dummyHash ??= hashPassword("not-a-real-password");
    await verifyPassword(password, await dummyHash);
    return jsonError("Wrong e-mail or password.", 401);
  }
  if (!(await verifyPassword(password, user.password_hash))) return jsonError("Wrong e-mail or password.", 401);
  if (user.banned) return jsonError("This account is suspended. Contact support.", 403);
  if (user.role !== "admin" && adminEmails().includes(user.email)) {
    await updateUserAdmin(user.id, { role: "admin" });
    user.role = "admin";
  }
  return signedIn(request, user);
}
