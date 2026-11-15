import { clientIp } from "@/auth/current";
import { hashPassword, passwordProblem } from "@/auth/password";
import { jsonError, readCookie, readJson, signedIn } from "@/auth/respond";
import { allowAttempt, createUser, emailProblem, normalizeEmail, signupsFromDevice, signupsFromIp } from "@/auth/users";
import { dbConfigured } from "@/db";
import { getPricing } from "@/db/settings";
import { DEVICE_COOKIE, parseDeviceId } from "@/generation/device";

export const runtime = "nodejs";

/* New account: e-mail + password, the welcome bonus from the price list (7,000 tokens by
   default). The bonus is limited per network and per browser so it can't be farmed. */
export async function POST(request: Request) {
  if (!dbConfigured()) return jsonError("Accounts are not set up yet (no database).", 503);
  const body = await readJson(request);
  const email = normalizeEmail(String(body.email ?? ""));
  const password = String(body.password ?? "");
  const name = String(body.name ?? "").trim().slice(0, 80);
  const problem = emailProblem(email) ?? passwordProblem(password);
  if (problem) return jsonError(problem);
  if (body.terms !== true) return jsonError("Please accept the Terms and Privacy Policy.");

  const ip = clientIp(request);
  const device = parseDeviceId(readCookie(request, DEVICE_COOKIE)) ?? "";
  /* 40 an hour per network (a shared carrier address is not an attack), 2 per browser. */
  if (!(await allowAttempt(`signup-ip:${ip}`, 40, 3600))) return jsonError("Too many sign-ups from this network. Try again in an hour.", 429);

  const pricing = await getPricing();
  /* Farming looks like many accounts from one browser or one address in a day. The browser
     check stays strict; the address check is loose on purpose, since whole neighbourhoods
     share a mobile-carrier address in Morocco and abroad. */
  const farmed = (await signupsFromIp(ip, 24)) >= 30 || (device !== "" && (await signupsFromDevice(device)) >= 2);
  const bonus = farmed ? 0 : pricing.signupBonus;

  const user = await createUser({ email, name, passwordHash: await hashPassword(password), bonus, ip, device: device || null });
  if (user === "taken") return jsonError("An account with this e-mail already exists. Sign in instead.", 409);
  return signedIn(request, user, {
    notice: farmed ? "Your account is ready. The free welcome tokens were already claimed from this device or network." : undefined,
  });
}
