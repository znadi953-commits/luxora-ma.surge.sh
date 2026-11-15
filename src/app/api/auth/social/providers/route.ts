import { socialStatus, getSocial } from "@/db/settings";
import { PROVIDERS } from "@/auth/oauth";

/* Which social buttons may appear on the sign-in page. A provider with no client id here has no
 * button — the page never offers a door that would answer "not configured". */

export const dynamic = "force-dynamic";

export async function GET() {
  const status = socialStatus(await getSocial());
  return Response.json({
    providers: PROVIDERS.filter((provider) => status[provider.id]).map((provider) => ({ id: provider.id, label: provider.label })),
  });
}
