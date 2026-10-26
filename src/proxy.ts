import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { readSession, SESSION_COOKIE } from "./auth/session";
import { DEVICE_COOKIE, DEVICE_COOKIE_OPTIONS, resolveDeviceId } from "./generation/device";

const SITES_HOST = (() => {
  try {
    return process.env.SITES_ORIGIN ? new URL(process.env.SITES_ORIGIN).host : "";
  } catch {
    return "";
  }
})();

/* Pages anyone can open: the landing page, sign-in/up, legal pages and public metadata. */
const PUBLIC_PAGES = new Set([
  "/",
  "/login",
  "/signup",
  "/terms",
  "/privacy",
  "/refunds",
  "/support",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
]);

/* API routes that do their own checks: sign-in/up, payment webhooks (signed by the payment
   provider) and the OpenAI-compatible endpoint (its own API keys). */
const PUBLIC_API = [
  "/api/auth/",
  "/api/billing/webhook/",
  "/api/v1/",
  "/api/health",
  /* a media pipe with a host allowlist: a <video> tag inside the app asks for it
     without a session when the page is a shared link, so it cannot sit behind one */
  "/api/stock/file",
  /* Zin Data: a page published on another origin calls this with fetch, so it cannot sit behind a
     session. The project key and the project's own mode are the check, inside the route. */
  "/api/data/",
];

/* Routes that take something other than JSON on purpose: audio and file uploads (multipart), the
   OpenAI-compatible endpoint (its clients send what they like) and the payment webhooks
   (raw bodies signed by the provider). */
const NOT_JSON = ["/api/v1/", "/api/billing/webhook/", "/api/voice/transcribe", "/api/rea"];

function isPublic(pathname: string): boolean {
  if (PUBLIC_PAGES.has(pathname)) return true;
  if (pathname === "/api/v1") return true;
  return PUBLIC_API.some((prefix) => pathname.startsWith(prefix));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  /* Pages published from the chat are public links. Their own domain
     (SITES_ORIGIN) serves nothing else, so the app never runs there. */
  if (pathname.startsWith("/p/")) return NextResponse.next();
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  if (SITES_HOST && host === SITES_HOST) return new NextResponse("Not found", { status: 404 });

  if (!isPublic(pathname)) {
    /* Everything else needs an account. The signature is checked here; the route handlers
       then check the account itself (ban, signed out everywhere). */
    const session = await readSession(request.cookies.get(SESSION_COOKIE)?.value).catch(() => null);
    if (!session) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Sign in to continue.", code: "auth" }, { status: 401 });
      }
      if (request.method === "GET") {
        const url = request.nextUrl.clone();
        url.pathname = "/login";
        url.search = "";
        if (pathname !== "/home") url.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
        return NextResponse.redirect(url);
      }
      return new NextResponse("Sign in first", { status: 401 });
    }
  }

  /* A body means JSON: form-encoded and text/plain posts are refused, so a page on another
     site cannot quietly drive our write endpoints. Bodyless POSTs (sign-out) still pass. */
  if (pathname.startsWith("/api/") && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    const hasBody = Number(request.headers.get("content-length") ?? "0") > 0 || Boolean(request.headers.get("transfer-encoding"));
    const type = request.headers.get("content-type") ?? "";
    if (hasBody && !NOT_JSON.some((prefix) => pathname.startsWith(prefix)) && !/^application\/(json|[\w.+-]+\+json)\b/i.test(type)) {
      return NextResponse.json({ error: "Send JSON: Content-Type application/json.", code: "content-type" }, { status: 415 });
    }
  }

  /* Old links: the studio used to be the home page and /router the dashboard. */
  if (pathname === "/studio/") return NextResponse.redirect(new URL("/studio", request.url));

  /* API routes mint their own device cookie where they need one. */
  if (pathname.startsWith("/api/")) return NextResponse.next();
  const { deviceId, minted } = resolveDeviceId(request.cookies.get(DEVICE_COOKIE)?.value);
  if (!minted) return NextResponse.next();
  const response = NextResponse.next();
  response.cookies.set(DEVICE_COOKIE, deviceId, DEVICE_COOKIE_OPTIONS);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|json|txt|xml)$).*)"],
};
