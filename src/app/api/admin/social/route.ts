import { PROVIDERS, redirectUri } from "@/auth/oauth";
import { requireAdmin } from "@/auth/guard";
import { readJson } from "@/auth/respond";
import { getSocial, saveSocial, socialStatus } from "@/db/settings";

/* Social sign-in keys — Google and GitHub, two values each.

   No client id and no secret is ever written into this repository: the owner pastes them here,
   they are sealed in the settings table, and this route only ever answers with a masked hint.
   GET  → which providers are open, the mask, and the exact redirect URI to paste at the provider.
   POST { google?: { clientId?, clientSecret? }, github?: { … } } → saves what is sent; "" clears. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function originOf(request: Request): string {
  const url = new URL(request.url);
  const forwarded = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${forwarded}`;
}

async function snapshot(request: Request) {
  const social = await getSocial();
  const status = socialStatus(social);
  const origin = originOf(request);
  return {
    status,
    redirects: Object.fromEntries(PROVIDERS.map((provider) => [provider.id, redirectUri(origin, provider.id)])),
    docs: Object.fromEntries(
      PROVIDERS.map((provider) => [
        provider.id,
        {
          label: provider.label,
          console: provider.docUrl,
          scope: provider.scope,
          steps: provider.how,
        },
      ]),
    ),
  };
}

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  return Response.json(await snapshot(request));
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = await readJson(request);

  const patch: Record<string, { clientId?: string; clientSecret?: string }> = {};
  for (const provider of PROVIDERS) {
    const entry = body[provider.id];
    if (!entry || typeof entry !== "object") continue;
    const value = entry as Record<string, unknown>;
    const one: { clientId?: string; clientSecret?: string } = {};
    if (typeof value.clientId === "string") one.clientId = value.clientId.trim();
    if (typeof value.clientSecret === "string") one.clientSecret = value.clientSecret.trim();
    /* a half-filled provider is a mistake worth naming, not a silent no-op */
    const merged = {
      clientId: one.clientId ?? "",
      clientSecret: one.clientSecret ?? "",
    };
    const hasAny = Object.keys(one).length > 0;
    if (hasAny && Boolean(merged.clientId) !== Boolean(merged.clientSecret) && !(one.clientId === "" || one.clientSecret === "")) {
      return Response.json({ ok: false, error: `${provider.label} needs both a client id and a client secret.` }, { status: 400 });
    }
    patch[provider.id] = one;
  }

  if (!Object.keys(patch).length) return Response.json({ ok: false, error: "Nothing to save." }, { status: 400 });
  await saveSocial(patch);
  return Response.json({ ok: true, ...(await snapshot(request)) });
}
