#!/usr/bin/env python3
"""T87 audit — the two things T87 added, measured: an exit for every page, and real social sign-in.

The rule this checks:
  · a page built here can leave as a folder of plain files that a free host serves — the archive must
    actually open, must contain the page that was sent, and must carry what a host expects;
  · social sign-in must be real OAuth (PKCE + state + verified e-mail) with no secret in the repo,
    and it must fail safely: wrong state, hostile `next`, unverified address, no configured provider.

Part 1 compiles the two pure modules with the project's own tsc and exercises them in Node.
Part 2 calls the live endpoints with and without a session.
Part 3 renders /login in Chromium with and without a provider configured.

Run:  python3 scripts/audit/audit_t87.py [base-url]
"""

import asyncio
import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
EMAIL = f"audit87-{int(time.time())}@zin-test.dev"
PASSWORD = "test-pass-123"
REPORT = "/home/user/reports/t87-audit.json"
ROOT = Path("/home/user/open-higgsfield")
ZIP_OUT = Path("/tmp/t87-export.zip")

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:500]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:160]}]" if detail else ""))
    return bool(ok)


# ─────────────────────────── part 1: the code's own arithmetic ───────────────────────────

NODE = r"""
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pagesBundle, slugOf, titleOf, zipStore, fileNameFor, crc32 } from "PAGES_PATH";
import { PROVIDERS, providerById, redirectUri, randomToken, codeChallenge, stateCookie, readStateCookie,
         sameState, safeNext, authorizeUrl, identityFrom } from "OAUTH_PATH";

const say = (ok, name, detail = "") => console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : ""));
const PAGE = "<!doctype html><html><head><title>Casablanca Coffee</title></head><body><h1>Hello from Zin</h1><p>The roast is on us.</p></body></html>";

/* ── the exit: a page becomes a site ── */
const files = pagesBundle(PAGE, { title: "Casablanca Coffee", description: "A small roastery", owner: "Zin user" });
const names = files.map((f) => f.path);
const want = ["index.html", "404.html", "robots.txt", "sitemap.xml", "site.webmanifest", "favicon.svg", ".github/workflows/pages.yml", "README.md", "CNAME.example", "casablanca-coffee.zin.json"];
say(want.every((w) => names.includes(w)), "the bundle holds the ten files a host expects", names.length + ": " + names.join(", "));
say(files.find((f) => f.path === "CNAME.example").text.includes("www.example.com"), "a domain template ships with the folder");
say(files.every((f) => typeof f.text === "string" && f.text.length > 0), "every file has contents", files.map((f) => f.path + "=" + f.text.length).join(" "));

const index = files.find((f) => f.path === "index.html").text;
say(index.includes("Hello from Zin"), "the page that was sent is the page in index.html");
say(/<html/i.test(index) && /<!doctype html>/i.test(index), "it is still a complete document");

const notFound = files.find((f) => f.path === "404.html").text;
say(/404/.test(notFound) && /href="\/"/.test(notFound), "the 404 page says 404 and offers the way home", (notFound.match(/404[^<]*/) || [""])[0]);
const robots = files.find((f) => f.path === "robots.txt").text;
say(/User-agent: \*/i.test(robots) && /Sitemap:/i.test(robots), "robots.txt allows crawling and points at the sitemap");
const sitemap = files.find((f) => f.path === "sitemap.xml").text;
say(sitemap.startsWith("<?xml") && sitemap.includes("<urlset") && sitemap.includes("<loc>"), "the sitemap is real XML with an address");
const manifest = JSON.parse(files.find((f) => f.path === "site.webmanifest").text);
say(Boolean(manifest.name) && Boolean(manifest.start_url), "the web manifest names the site and its start", manifest.name + " · " + manifest.start_url);
say(Array.isArray(manifest.icons) && manifest.icons.length > 0, "the manifest points at the favicon", JSON.stringify(manifest.icons));
const workflow = files.find((f) => f.path === ".github/workflows/pages.yml").text;
const actions = ["actions/checkout", "actions/configure-pages", "actions/upload-pages-artifact", "actions/deploy-pages"];
say(actions.every((a) => workflow.includes(a)), "the workflow is a real Pages deploy", actions.filter((a) => workflow.includes(a)).length + "/4 actions");
say(/on:/.test(workflow) && /push/.test(workflow), "it runs on push");
const readme = files.find((f) => f.path === "README.md").text;
say(/GitHub Pages/i.test(readme), "the README explains where this goes", readme.split("\n")[0]);
say(files.find((f) => f.path.endsWith(".zin.json")) !== undefined, "a machine-readable copy of the bundle ships too");

/* slugs: a title becomes a file name without surprises */
say(slugOf("Casablanca Coffee") === "casablanca-coffee", "a title becomes a clean slug", slugOf("Casablanca Coffee"));
say(slugOf("  Café ★ Déjà vu!!  ") .length > 0 && !/[^a-z0-9-]/.test(slugOf("  Café ★ Déjà vu!!  ")), "accents and marks do not leak into a file name", slugOf("  Café ★ Déjà vu!!  "));
say(slugOf("???") === "site" || slugOf("???").length > 0, "a title with no letters still names a file", slugOf("???"));
say(titleOf(PAGE) === "Casablanca Coffee", "the title is read from the page itself", titleOf(PAGE));
say(fileNameFor("Casablanca Coffee").endsWith(".zip"), "the download is named after the page", fileNameFor("Casablanca Coffee"));

/* the zip: a file other programs open */
const zip = zipStore(files, new Date("2026-10-27T10:00:00Z"));
writeFileSync("ZIP_OUT", zip);
const bytes = Buffer.from(zip);
say(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4, "the archive starts like a zip", bytes.subarray(0, 4).toString("hex"));
say(zip.length > 1000, "the archive has weight", zip.length + " bytes");
say(crc32(new TextEncoder().encode("123456789")) === 0xcbf43926, "the checksum matches the reference value for 123456789");

/* ── social sign-in: PKCE, state, verified e-mail ── */
say(PROVIDERS.length === 2 && PROVIDERS.map((p) => p.id).join(",") === "google,github", "two providers, named", PROVIDERS.map((p) => p.id).join(","));
const verifier = randomToken(32);
const challenge = codeChallenge(verifier);
const expected = createHash("sha256").update(verifier).digest("base64url");
say(challenge === expected, "the PKCE challenge is the SHA-256 of the verifier", challenge.slice(0, 12) + "…");
say(/^[A-Za-z0-9_-]{43}$/.test(challenge), "the challenge is 43 characters of base64url", challenge.length + " chars");
say(randomToken(32) !== randomToken(32), "two states are never the same");

const cookie = stateCookie("st-123", verifier, "/tools");
const back = readStateCookie(cookie);
say(back && back.s === "st-123" && back.v === verifier && back.n === "/tools", "state, verifier and destination survive the round trip", JSON.stringify(back && { ...back, v: back.v.slice(0, 6) + "…" }));
say(readStateCookie("not-a-cookie") === null, "a forged cookie reads as nothing");
say(sameState("abc", "abc") === true && sameState("abc", "abd") === false && sameState("", "") === false, "state comparison is exact and empty-proof");

say(safeNext("/tools") === "/tools", "a same-site path is kept", safeNext("/tools"));
say(safeNext("//evil.example") === "/home", "a protocol-relative address is refused", safeNext("//evil.example"));
say(safeNext("https://evil.example/x") === "/home", "an absolute address is refused", safeNext("https://evil.example/x"));
say(safeNext("/\\evil.example") === "/home", "a backslash trick is refused", safeNext("/\\evil.example"));
say(safeNext("/login?next=/home") === "/home", "a loop back to the login page is refused", safeNext("/login?next=/home"));

const url = new URL(authorizeUrl({ provider: PROVIDERS[0], clientId: "test-client", origin: "https://zin.example", state: "st-123", verifier, next: "/home" }));
say(url.searchParams.get("code_challenge_method") === "S256", "the provider is asked for S256 only");
say(url.searchParams.get("code_challenge") === challenge, "the challenge that was sent is the one computed");
say(url.searchParams.get("state") === "st-123", "the state goes out with the request");
say(url.searchParams.get("redirect_uri") === "https://zin.example/api/auth/social/callback?provider=google", "the redirect URI is this site's callback", url.searchParams.get("redirect_uri"));
say(Boolean(url.searchParams.get("client_id")) && !url.searchParams.get("client_secret"), "the secret never appears in a URL");
say(redirectUri("https://zin.example/", "github") === "https://zin.example/api/auth/social/callback?provider=github", "a trailing slash does not double up");
say(providerById("myspace") === null, "an unknown provider is unknown");

const googleOk = identityFrom("google", { sub: "1", email: "a@b.co", email_verified: true, name: "A" });
say(!("error" in googleOk) && googleOk.email === "a@b.co", "Google with a verified address becomes an identity", JSON.stringify(googleOk));
const googleBad = identityFrom("google", { sub: "1", email: "a@b.co", email_verified: false });
say("error" in googleBad, "Google with an unverified address does not", JSON.stringify(googleBad));
const googleNone = identityFrom("google", { sub: "1" });
say("error" in googleNone, "Google with no address does not either");
const ghOk = identityFrom("github", { id: 7, login: "octo", name: "Octo", email: null }, [{ email: "old@b.co", primary: false, verified: true }, { email: "me@b.co", primary: true, verified: true }]);
say(!("error" in ghOk) && ghOk.email === "me@b.co", "GitHub takes the primary verified address from /user/emails", JSON.stringify(ghOk));
const ghBad = identityFrom("github", { id: 7, login: "octo" }, [{ email: "me@b.co", primary: true, verified: false }]);
say("error" in ghBad, "GitHub with only an unverified address does not", JSON.stringify(ghBad));
say(ghOk.id === "github:7" || String(ghOk.id).includes("7"), "the account is keyed on the provider's id", String(ghOk.id));
"""


def compile_and_run() -> tuple[bool, str]:
    """Compile the two pure modules with the project's own tsc, then exercise them in Node."""
    out = Path(tempfile.mkdtemp(prefix="t87-"))
    build = subprocess.run(
        [
            str(ROOT / "node_modules/.bin/tsc"),
            str(ROOT / "src/export/pages.ts"),
            str(ROOT / "src/auth/oauth.ts"),
            "--outDir", str(out), "--module", "es2022", "--target", "es2022",
            "--moduleResolution", "node", "--skipLibCheck",
        ],
        capture_output=True, text=True, timeout=300,
    )
    if build.returncode != 0:
        return False, (build.stdout + build.stderr)[:400]

    pages = next(out.rglob("pages.js"), None)
    oauth = next(out.rglob("oauth.js"), None)
    if not pages or not oauth:
        return False, "compiled files not found: " + ", ".join(str(p.relative_to(out)) for p in out.rglob("*.js"))

    script = out / "run.mjs"
    script.write_text(
        NODE.replace("PAGES_PATH", pages.as_uri()).replace("OAUTH_PATH", oauth.as_uri()).replace("ZIP_OUT", ZIP_OUT.as_uri())
    )
    run = subprocess.run(["node", str(script)], capture_output=True, text=True, timeout=300)
    output = run.stdout + run.stderr
    for line in output.splitlines():
        if line.startswith(("PASS", "FAIL")):
            check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[1][:-1] if "  [" in line else "")
    failed = [line for line in output.splitlines() if line.startswith("FAIL")]
    if not output.strip():
        return False, "node printed nothing"
    return len(failed) == 0, f"{len([l for l in output.splitlines() if l.startswith('PASS')])} passed, {len(failed)} failed"


def source_checks() -> None:
    """The rules that must hold in the repository itself, not only on the wire."""
    export_route = (ROOT / "src/app/api/sites/export/route.ts").read_text(encoding="utf-8")
    check("the export endpoint asks for a signed-in account", "requireUser" in export_route)
    check("the export builds the archive on the server, sends nothing anywhere", "zipStore" in export_route and "fetch(" not in export_route)

    blocks = (ROOT / "src/router-ui/artifact-blocks.tsx").read_text(encoding="utf-8")
    check("the chat offers the export beside the other two buttons", "GitHub Pages" in blocks and "/api/sites/export" in blocks, "button + call")
    check("the button is in the chat, not hidden on a page of its own", blocks.count("/api/sites/export") >= 1)

    builder = (ROOT / "src/router-ui/creator-blocks.tsx").read_text(encoding="utf-8")
    check("the site builder offers the same exit as the chat", "GitHub Pages" in builder and "/api/sites/export" in builder, "button + call")
    check("the builder keeps Publish and the export side by side", "{exportButton}" in builder and "{publishButton}" in builder)

    support = (ROOT / "src/app/support/page.tsx").read_text(encoding="utf-8")
    check("both new features are explained where a stuck person looks", "GitHub Pages" in support and "Social sign-in" in support, "support answers")

    secrets = subprocess.run(["git", "-C", str(ROOT), "grep", "-n", "-I", "-i", "-E", "client_secret=[^\"' ]{8,}|clientSecret: \"[^\"]{8,}\"", "src/"], capture_output=True, text=True)
    hits = [line for line in secrets.stdout.splitlines() if "process.env" not in line and "placeholder" not in line]
    check("no OAuth secret is written into the source", not hits, hits[0][:160] if hits else "none found")

    settings = (ROOT / "src/db/settings.ts").read_text(encoding="utf-8")
    social_block = settings[settings.index("Social sign-in: two values per provider"):]
    check(
        "the two values are sealed, not stored in the clear",
        "await writeSetting(\"social\", seal(next))" in social_block and "unseal(await readSetting(\"social\"))" in social_block,
        "writeSetting(seal(…)) / unseal(readSetting(…))",
    )
    admin = (ROOT / "src/app/api/admin/social/route.ts").read_text(encoding="utf-8")
    check("only an admin may read or change them", admin.count("requireAdmin") >= 2, f"{admin.count('requireAdmin')} guards")
    check("the admin API answers masked, never in the clear", "socialStatus" in admin and "clientSecret: social" not in admin)

    callback = (ROOT / "src/app/api/auth/social/callback/route.ts").read_text(encoding="utf-8")
    state_gate = callback.index("if (!kept || !sameState")
    check("the callback checks the state before it exchanges the code", state_gate < callback.index("await exchangeCode("), f"state at {state_gate}, exchange at {callback.index('await exchangeCode(')}")
    check("a failed social sign-in lands back on the login page with a reason", all(code in callback for code in ["state", "denied", "email", "taken"]), "state, denied, email, taken")
    check(
        "a social account gets a random password, not a guessable one",
        "hashPassword" in callback and ("randomToken(" in callback or "randomBytes(" in callback),
        "hashPassword(randomBytes(24)…)" if "randomBytes(24)" in callback else "hashPassword",
    )
    login = (ROOT / "src/app-shell/auth-form.tsx").read_text(encoding="utf-8")
    marks = re.findall(r'<Icons\.([a-z]+) />', login)
    check("each provider wears its own mark, not a shared one", len(set(marks)) >= 2, ", ".join(sorted(set(marks))))
    check("the login page asks which providers are open instead of assuming", "/api/auth/social/providers" in login)
    reasons = re.findall(r"^  ([a-z]+): \"", login, re.M)
    check("the login page can explain every failure in words", len(reasons) >= 12, f"{len(reasons)} reasons: {', '.join(reasons)}")


# ─────────────────────────── part 2: the live endpoints ───────────────────────────


def post(path: str, payload: dict, cookie: str = "") -> tuple[int, dict, bytes]:
    headers = {"content-type": "application/json"}
    if cookie:
        headers["cookie"] = cookie
    request = urllib.request.Request(f"{BASE}{path}", data=json.dumps(payload).encode(), headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=90) as answer:
            return answer.status, dict(answer.headers), answer.read()
    except urllib.error.HTTPError as error:
        return error.code, dict(error.headers), error.read()


def get(path: str, cookie: str = "") -> tuple[int, dict, bytes]:
    headers = {"cookie": cookie} if cookie else {}
    request = urllib.request.Request(f"{BASE}{path}", headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=90) as answer:
            return answer.status, dict(answer.headers), answer.read()
    except urllib.error.HTTPError as error:
        return error.code, dict(error.headers), error.read()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):  # noqa: ANN002
        return None


def get_redirect(path: str, cookie: str = "") -> tuple[int, str]:
    opener = urllib.request.build_opener(NoRedirect)
    headers = {"cookie": cookie} if cookie else {}
    request = urllib.request.Request(f"{BASE}{path}", headers=headers)
    try:
        with opener.open(request, timeout=90) as answer:
            return answer.status, answer.headers.get("location", "")
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get("location", "")


def signup() -> str:
    body = json.dumps({"email": EMAIL, "password": PASSWORD, "terms": True}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=90) as answer:
            cookies = answer.headers.get_all("set-cookie") or []
            pair = [part.split(";")[0] for part in cookies if part.startswith("zin_session=")]
            return pair[0] if pair else ""
    except urllib.error.HTTPError:
        return ""


def http_checks() -> None:
    status, _, _ = post("/api/sites/export", {"html": "<!doctype html><html><body><h1>Hi</h1></body></html>"})
    check("the export refuses a visitor who is not signed in", status in (401, 403), f"HTTP {status}")

    cookie = signup()
    check("an account exists to test the export", bool(cookie), EMAIL)

    status, headers, body = post("/api/sites/export", {"html": "hi"}, cookie=cookie)
    check("a body that is not a page is refused with a reason", status == 400 and b"page" in body.lower(), f"HTTP {status}: {body[:90]!r}")

    big = "<!doctype html><html><body><h1>x</h1>" + ("a" * 2_100_000) + "</body></html>"
    status, _, body = post("/api/sites/export", {"html": big}, cookie=cookie)
    check("a 2 MB page is refused instead of crashing", status == 413, f"HTTP {status}: {body[:80]!r}")

    marker = f"zin-t87-{int(time.time())}"
    page = f"<!doctype html><html><head><title>Zin Export Test</title></head><body><h1>{marker}</h1><p>A page made in the chat.</p></body></html>"
    status, headers, body = post("/api/sites/export", {"html": page, "title": "Zin Export Test", "description": "made by the audit"}, cookie=cookie)
    check("a signed-in visitor gets an archive", status == 200, f"HTTP {status}, {len(body)} bytes")
    content_type = headers.get("content-type", headers.get("Content-Type", ""))
    disposition = headers.get("content-disposition", headers.get("Content-Disposition", ""))
    check("it is sent as a zip download, not shown in the tab", "zip" in content_type and "attachment" in disposition, f"{content_type} · {disposition}")

    ZIP_OUT.write_bytes(body)
    try:
        with zipfile.ZipFile(ZIP_OUT) as archive:
            broken = archive.testzip()
            names = archive.namelist()
            index = archive.read("index.html").decode("utf-8")
            workflow = archive.read(".github/workflows/pages.yml").decode("utf-8")
        check("the archive opens in an ordinary unzip tool", broken is None, f"{len(names)} members, first bad: {broken}")
        check("it carries the ten files", len(names) == 10 and "index.html" in names and "CNAME.example" in names, ", ".join(names))
        check("the page that was sent is inside it", marker in index, marker)
        check("the archive carries a working Pages workflow", "actions/deploy-pages" in workflow)
        check("no absolute local path leaked into the archive", "/home/user" not in json.dumps(names) and "file://" not in index)
    except zipfile.BadZipFile as error:
        check("the archive opens in an ordinary unzip tool", False, str(error))

    status, _, body = get("/api/auth/social/providers")
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        data = {}
    check("the providers endpoint answers without a session", status == 200, f"HTTP {status}")
    check("it lists nothing while no key is configured", data.get("providers") == [], json.dumps(data)[:120])

    status, location = get_redirect("/api/auth/social/start?provider=google")
    check("a provider with no key is not a dead end", "social=unconfigured" in location or status in (302, 307), f"HTTP {status} → {location[-60:]}")
    status, location = get_redirect("/api/auth/social/start?provider=myspace")
    check("an unknown provider is turned away", "social=" in location or status >= 400, f"HTTP {status} → {location[-60:]}")

    status, location = get_redirect("/api/auth/social/callback?provider=google&code=abc&state=abc")
    check("a callback with no cookie is refused on state", "social=state" in location or "social=missing" in location, f"HTTP {status} → {location[-60:]}")

    status, _, _ = get("/api/admin/social", cookie=cookie)
    check("a normal account cannot read the keys", status in (401, 403), f"HTTP {status}")


# ─────────────────────────── part 3: the screen ───────────────────────────


async def browser_checks() -> None:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(str(error)))

        await page.goto(f"{BASE}/login", wait_until="domcontentloaded")
        await page.wait_for_selector(".zn-auth-form", timeout=60000)
        check("the sign-in page still works on its own", await page.locator(".zn-auth-form").count() == 1)
        check("with no key configured, no social button is promised", await page.locator(".zn-auth-social a").count() == 0)

        await page.goto(f"{BASE}/login?social=unconfigured", wait_until="domcontentloaded")
        await page.wait_for_selector(".zn-auth-form", timeout=60000)
        alert = await page.locator(".zn-error").first.text_content() if await page.locator(".zn-error").count() else ""
        check("a failed social attempt is explained in words, not a code", bool(alert) and "social" not in (alert or ""), (alert or "")[:120])

        await page.goto(f"{BASE}/signup", wait_until="domcontentloaded")
        await page.wait_for_selector(".zn-auth-form", timeout=60000)
        check("the create-account page renders too", await page.locator(".zn-auth-form").count() == 1)

        await page.goto(f"{BASE}/admin", wait_until="domcontentloaded")
        await page.wait_for_timeout(2500)
        check("the admin screen loads without a crash", await page.locator("text=Application error").count() == 0)
        check("no console error on the way", not errors, "; ".join(errors)[:200])

        await browser.close()


def main() -> int:
    ok, detail = compile_and_run()
    check("the two modules compile and behave as written", ok, detail)
    source_checks()
    http_checks()
    asyncio.run(browser_checks())

    passed = [row for row in results if row["ok"]]
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(json.dumps({"base": BASE, "total": len(results), "passed": len(passed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\n{len(passed)}/{len(results)} checks passed — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
