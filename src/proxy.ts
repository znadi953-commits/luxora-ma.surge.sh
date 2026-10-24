import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { GATE_COOKIE, GATE_OPEN_PATHS, gateAccepts } from "./gate";
import { DEVICE_COOKIE, DEVICE_COOKIE_OPTIONS, resolveDeviceId } from "./generation/device";

const SITES_HOST = (() => {
  try {
    return process.env.SITES_ORIGIN ? new URL(process.env.SITES_ORIGIN).host : "";
  } catch {
    return "";
  }
})();

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  /* Pages published from the chat are public links. Their own domain
     (SITES_ORIGIN) serves nothing else, so the studio never runs there. */
  if (pathname.startsWith("/p/")) return NextResponse.next();
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  if (SITES_HOST && host === SITES_HOST) return new NextResponse("Not found", { status: 404 });

  /* The AI Router's OpenAI-compatible endpoint is called by other apps, not
     browsers: it checks its own API keys (created in /router) instead of the
     password cookie. */
  if (pathname === "/api/v1" || pathname.startsWith("/api/v1/")) return NextResponse.next();

  /* Password gate (only when APP_PASSWORD is set). Pages send the visitor to
     the sign-in page; actions and API calls just answer 401. */
  if (!GATE_OPEN_PATHS.has(pathname) && !(await gateAccepts(request.cookies.get(GATE_COOKIE)?.value))) {
    if (request.method === "GET" && !pathname.startsWith("/api/")) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
    return new NextResponse("Sign in first", { status: 401 });
  }

  /* API routes mint their own device cookie where they need one. */
  if (pathname.startsWith("/api/")) return NextResponse.next();
  const { deviceId, minted } = resolveDeviceId(request.cookies.get(DEVICE_COOKIE)?.value);
  if (!minted) return NextResponse.next();
  const response = NextResponse.next();
  response.cookies.set(DEVICE_COOKIE, deviceId, DEVICE_COOKIE_OPTIONS);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
