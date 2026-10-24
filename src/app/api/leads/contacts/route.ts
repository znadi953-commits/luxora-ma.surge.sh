import { siteContacts } from "@/leads/enrich";

/* E-mails and social links found on a business's own website. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { website?: unknown };
  const website = typeof body.website === "string" ? body.website.trim().slice(0, 300) : "";
  if (!website) return Response.json({ error: "Missing the website" }, { status: 400 });
  /* only public web addresses — never this server's own network */
  if (/^(https?:\/\/)?(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[|0\.0\.0\.0|metadata)/i.test(website)) {
    return Response.json({ error: "Not a public website" }, { status: 400 });
  }
  return Response.json(await siteContacts(website));
}
