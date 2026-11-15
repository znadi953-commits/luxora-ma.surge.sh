import { userFromRequest } from "@/auth/current";
import { publicUser } from "@/auth/users";
import { getPricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in user (balance, plan, role) and the current prices — or user: null. */
export async function GET(request: Request) {
  const user = await userFromRequest(request).catch(() => null);
  const pricing = await getPricing();
  return Response.json(
    { user: user ? publicUser(user) : null, costs: pricing.costs },
    { headers: { "Cache-Control": "no-store", ...(user ? { "X-Tokens-Balance": String(Number(user.tokens)) } : {}) } },
  );
}
