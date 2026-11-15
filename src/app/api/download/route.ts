import { INSTALLER_VERSION, INSTALLERS, installer } from "@/download/catalog";

export const runtime = "nodejs";

/* /api/download?platform=windows|mac
 *
 * One door for both builds, so a link can be written once and a page can hand out either without
 * linking a filename that might change. The bytes themselves are static files under /download —
 * this route only decides which one you meant, and says what it is doing in the headers.
 *
 *   /api/download?platform=windows   → 307 to /download/zin-copilot-windows.zip
 *   /api/download?platform=mac       → 307 to /download/zin-copilot-mac.zip
 *   /api/download                    → 400 JSON, with the two platforms listed
 */

export async function GET(request: Request) {
  const url = new URL(request.url);
  const platform = url.searchParams.get("platform");

  if (!platform) {
    return Response.json(
      {
        error: "goul liya l-platform: windows wla mac",
        version: INSTALLER_VERSION,
        platforms: INSTALLERS.map((row) => ({ platform: row.platform, api: row.api, href: row.href, bytes: row.bytes, sha256: row.sha256 })),
      },
      { status: 400 },
    );
  }

  const row = installer(platform);
  if (!row) {
    return Response.json({ error: `ma kaynch ${platform} — 3andna windows w mac`, platforms: INSTALLERS.map((item) => item.platform) }, { status: 404 });
  }

  const target = new URL(row.href, url.origin);
  return new Response(null, {
    status: 307,
    headers: {
      location: target.toString(),
      "cache-control": "public, max-age=300",
      "x-zin-download": row.file,
      "x-zin-download-bytes": String(row.bytes),
      "x-zin-download-sha256": row.sha256,
    },
  });
}
