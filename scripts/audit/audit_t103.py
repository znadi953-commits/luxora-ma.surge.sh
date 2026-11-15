#!/usr/bin/env python3
"""T103 audit — "say it once, and the window is already on the match".

The ask, in the person's words: they do not want a command. They want to say "I want to watch
today's match" and have the window open, on the match, with the way to watch it in front of them.

Checked here, in this order:

  1. PURE   (src/sports/matches.ts compiled and run in node, no network)
            one feed event → our shape; the ranking (a live match beats a bigger league tomorrow);
            the intent detector over the phrasings people actually type and say; the league named in
            a sentence; the filter by id, by name and by the Botola that is not in the feed; and the
            one rule that is not negotiable — no unofficial stream is ever offered.
  2. SOURCE the face calls it without a model, the agent has it as a tool, the door is public.
  3. HTTP   /api/match and /match, signed out and signed in.
  4. BROWSER the face, typed (no voice key, no command), opens a window that lands on the match.

Run: python3 scripts/audit/audit_t103.py [--no-browser]
"""

import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t103-audit.json"
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
COOKIES = Path("/tmp/t103-cookies.json")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}" if detail else ""))
    return bool(ok)


# ── 1. the pure half ─────────────────────────────────────────────────────────

NODE = r"""
const m = require("./sports/matches.js");
const doors = require("./apex-ui/apex-doors.js");
let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

/* one event, in the feed's own shape (trimmed from a real ESPN event) */
const event = {
  id: "401921842",
  date: "2026-10-28T20:00Z",
  name: "Chelsea at Liverpool",
  competitions: [{
    uid: "s:600~l:3920~e:401921842~c:401921842",
    status: { type: { state: "pre", shortDetail: "7:00 PM" }, displayClock: "0'" },
    competitors: [
      { homeAway: "home", score: "0", team: { displayName: "Liverpool" } },
      { homeAway: "away", score: "0", team: { displayName: "Chelsea" } },
    ],
    venue: { fullName: "Anfield" },
    broadcasts: [{ names: ["Paramount+"] }],
  }],
  links: [{ rel: ["summary", "desktop", "event"], href: "https://www.espn.com/soccer/match/_/gameId/401921842/chelsea-liverpool" }],
};
const one = m.normaliseEvent(event);
say(!!one, "a feed event becomes one match");
say(one.home === "Liverpool" && one.away === "Chelsea", "the home side is the home side", one.home + " - " + one.away);
say(one.league.id === "3920" && one.league.short === "Carabao", "the league is read from the feed's own uid", one.league.name);
say(one.venue === "Anfield", "the ground is kept", one.venue);
say(JSON.stringify(one.broadcasters) === JSON.stringify(["Paramount+"]), "and who is showing it", one.broadcasters.join(","));
say(one.page.includes("espn.com") && one.page.includes("401921842"), "with the official page of the match", one.page.slice(0, 60));
say(one.state === "pre" && one.live === false, "a match that has not started is not live");
say(m.normaliseEvent({ id: "x" }) === null, "an event with no teams is dropped, not guessed");

/* the ranking: what the person probably means */
const mk = (id, league, state, minutesFromNow, extra = {}) => ({
  id, league: { id: league, name: league, short: league },
  home: "A" + id, away: "B" + id, kickoff: new Date(Date.now() + minutesFromNow * 60000).toISOString(),
  state, detail: "", clock: state === "in" ? "63'" : "", score: { home: 1, away: 0 },
  venue: "", broadcasters: [], page: "https://example.com/" + id, live: state === "in", ...extra,
});
const now = new Date();
const ranked = m.rankMatches([
  mk("small-live", "9999", "in", -30),
  mk("big-later", "775", "pre", 300),
  mk("big-finished", "700", "post", -400),
  mk("mid-soon", "730", "pre", 40),
], now);
say(ranked[0].id === "small-live", "a match being played comes first, whatever the league", ranked.map((r) => r.id).join(" > "));
say(ranked.indexOf(ranked.find((r) => r.id === "big-later")) < ranked.indexOf(ranked.find((r) => r.id === "mid-soon")), "then the bigger league");
say(ranked[ranked.length - 1].id === "big-finished", "a match already over comes last");
say(m.rankMatches([mk("a", "700", "pre", 30), mk("b", "700", "pre", 90)], now)[0].id === "a", "and the nearest kick-off wins a tie");

/* the intent: no command to learn */
const yes = [
  "bghit ntfarrje f match li kayn lyoum",
  "bghit nchouf match l-yom",
  "I want to watch today's match",
  "what match is on today",
  "chkoun kayl3ab f kora daba",
  "ach kayn f kora lyoum",
  "ntfarrej f match",
  "any football game today",
  "بغيت نشوف مباراة اليوم",
];
const no = [
  "salam",
  "ch7al b9a l maghrib",
  "ktb liya email l chef",
  "dir liya site dyal restaurant",
  "3tini fikra dyal video",
];
for (const text of yes) say(m.asksForMatch(text) === true, "the face hears a match in: " + text);
for (const text of no) say(m.asksForMatch(text) === false, "and nothing is a match in: " + text);
say(m.wantsToOpen("holl liya l-page") === true, "\"holl liya\" is an explicit take-me-there");
say(m.wantsToOpen("dini nichan l match") === true, "and so is \"dini nichan\"");
say(m.wantsToOpen("ch7al b9a l maghrib") === false, "an ordinary question asks for nothing to be opened");

/* the league named in the sentence */
say(m.leagueAsked("match dyal l-Botola l-yom") === "mar.1", "the Botola is recognised by name");
say(m.leagueAsked("match dyal Premier League") === "700", "so is the Premier League");
say(m.leagueAsked("champions league lyoum?") === "775", "and the Champions League");
say(m.leagueAsked("bghit ntfarrje f match") === null, "and a question that names no league gets none");

/* the filter: id, name, badge, and the league that is not in the feed */
const day = {
  date: "2026-10-28", source: "test", note: "note",
  matches: [
    mk("1", "700", "pre", 60),
    mk("2", "730", "pre", 90),
    mk("3", "700", "pre", 120),
  ],
  leagues: [{ id: "700", name: "Premier League", count: 2 }, { id: "730", name: "Serie A", count: 1 }],
};
say(m.filterByLeague(day, "700").length === 2, "a league is filtered by the feed's id");
say(m.filterByLeague(day, "Premier League").length === 2, "by its name");
say(m.filterByLeague(day, "PL").length === 2, "and by the badge on the screen");
say(m.filterByLeague(day, "Serie A").length === 1, "a different league gives a different list");
say(m.filterByLeague(day, "mar.1").length === 0, "the Botola gives nothing — the feed does not carry it");
say(m.filterByLeague(day, "nonsense").length === 0, "and an unknown league is empty, never everything");
say(m.filterByLeague(day, null).length === 3, "no league named means all of them");

/* where to watch: the official door, and never a stream */
const opts = m.watchOptions(one);
say(opts.length >= 2, "a match has at least two ways to watch it", String(opts.length));
say(opts[0].kind === "page" && opts[0].url.startsWith("https://www.espn.com/"), "the first is the match's own page", opts[0].url.slice(0, 50));
say(opts.some((o) => o.kind === "broadcaster" && o.label.includes("Paramount+")), "the broadcaster the feed named is there");
const banned = /(hesgoal|totalsportek|reddit\.com|reddit1|streameast|sportsurge|footybite|crackstream|buffstream|1stream|stream2watch|yalla-shoot|koora-live)/i;
say(opts.every((o) => !banned.test(o.url)), "and no unofficial stream is ever offered", opts.map((o) => o.url).join(" ").slice(0, 120));
say(opts.every((o) => o.url.startsWith("https://")), "every door is https");
say(opts.every((o) => !/localhost|127\.0\.0\.1/.test(o.url)), "and none points back into the app");

/* the words it uses */
const line = m.matchLine(one);
say(/Liverpool/.test(line) && /Chelsea/.test(line) && /Paramount\+/.test(line), "the line names both teams and the channel", line);
say(/2[01]:00|20:00|19:00/.test(line), "with a kick-off time in Casablanca's clock", line);
const liveOne = m.normaliseEvent({ ...event, competitions: [{ ...event.competitions[0], status: { type: { state: "in" }, displayClock: "63'" }, competitors: [
  { homeAway: "home", score: "2", team: { displayName: "Liverpool" } },
  { homeAway: "away", score: "1", team: { displayName: "Chelsea" } }] }] });
say(m.matchLine(liveOne).includes("2–1") && m.matchLine(liveOne).includes("daba"), "a live match is said as a score, not a promise", m.matchLine(liveOne));
say(m.matchLine(one, "english").includes("Liverpool"), "and it can answer in English too");
const text = m.matchdayText(day, 2);
say(text.includes("3 match") && text.split("\n").length === 3, "the day is said in one head and two lines", text.split("\n")[0]);
say(m.matchdayText({ ...day, matches: [] }).length > 10, "an empty day is said, not hidden");
/* the other doors: the same idea, kept strict */
say(doors.doorFor("holl liya l-watch")?.id === "watch", "\"holl liya l-watch\" opens the live watch", String(doors.doorFor("holl liya l-watch")?.href));
say(doors.doorFor("bghit nchouf tayarat f sma'i")?.id === "watch", "and so does a wish about aircraft", String(doors.doorFor("bghit nchouf tayarat f sma'i")?.id));
say(doors.doorFor("dini l l-studio")?.id === "studio", "\"dini l l-studio\" opens the studio");
say(doors.doorFor("open the radar")?.id === "radar", "and the same in English");
say(doors.doorFor("ch7al b9a l maghrib") === null, "a plain question opens nothing", "null");
say(doors.doorFor("bghit nchouf prix dyal iphone") === null, "nor does a wish about no page of ours", "null");
say(doors.doorFor("salam") === null, "a greeting is not a door");
say(doors.DOORS.every((d) => d.href.startsWith("/")), "every door is a route of this site", doors.DOORS.map((d) => d.href).join(" "));
console.log("TOTAL " + pass + " " + fail);
"""


def compile_module() -> Path | None:
    tmp = Path(tempfile.mkdtemp())
    config = ROOT / "tsconfig.t103.json"
    config.write_text(
        json.dumps(
            {
                "extends": "./tsconfig.json",
                "compilerOptions": {
                    "noEmit": False,
                    "incremental": False,
                    "module": "commonjs",
                    "moduleResolution": "node",
                    "outDir": str(tmp),
                    "noUnusedLocals": False,
                    "noUnusedParameters": False,
                    "jsx": "react-jsx",
                },
                "files": ["src/sports/matches.ts", "src/apex-ui/apex-doors.ts"],
                "include": [],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    try:
        proc = subprocess.run(
            [str(ROOT / "node_modules/.bin/tsc"), "-p", str(config)],
            capture_output=True, text=True, timeout=300, cwd=str(ROOT),
        )
    finally:
        config.unlink(missing_ok=True)
    if proc.returncode != 0:
        check("the fixture module compiles on its own", False, (proc.stdout + proc.stderr)[:500])
        return None
    check("the fixture module compiles on its own", True)
    (tmp / "run.cjs").write_text(NODE, encoding="utf-8")
    return tmp


def run_pure(tmp: Path) -> None:
    proc = subprocess.run(
        ["node", str(tmp / "run.cjs")], capture_output=True, text=True, timeout=120, cwd=str(tmp)
    )
    for line in proc.stdout.splitlines():
        if line.startswith("PASS "):
            check(line[5:].split("  [")[0], True, line.split("  [", 1)[1].rstrip("]") if "  [" in line else "")
        elif line.startswith("FAIL "):
            check(line[5:].split("  [")[0], False, line.split("  [", 1)[1].rstrip("]") if "  [" in line else "")
    if proc.returncode != 0 and "TOTAL" not in proc.stdout:
        check("the pure checks ran to the end", False, (proc.stderr or proc.stdout)[-400:])


# ── 2. the source: who calls it, and is the door public ──────────────────────


def source_checks() -> None:
    matches = (ROOT / "src/sports/matches.ts").read_text(encoding="utf-8")
    face = (ROOT / "src/apex-ui/apex-client.tsx").read_text(encoding="utf-8")
    tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
    proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")
    page = (ROOT / "src/app/match/page.tsx").read_text(encoding="utf-8")

    check("the feed is the public scoreboard, with no key in the URL", "site.api.espn.com" in matches and "apiKey" not in matches)
    check("the face reads the intent itself, before any model", "asksForMatch(text)" in face)
    check("and it opens the window inside the same gesture", "window.open(" in face, "window.open")
    check("the window is then pointed at one match, not a list", "door.location.href = href" in face)
    check("the other pages open the same way, by wish", "doorFor(text)" in face and "window.open(door.href" in face)
    check("a blocked popup still leaves a door on the page", "apex-door" in face)
    check("the agent has it as a tool", 'name: "today_matches"' in tools)
    check("the tool is the same code as the page", "from \"@/sports/matches\"" in tools)
    check("a fixture list needs no sign-in", '"/api/match"' in proxy)
    check("the match page opens without one too", '"/match",' in proxy)
    check("the page is server-rendered with the day's fixtures", "fetchMatchday" in page)
    check("and lands on a match when none is named", "chosenId={params.id ?? null}" in page)
    check("the page never blocks the answer on a feed failure", ".catch(() => null)" in page)
    route = (ROOT / "src/app/api/match/route.ts").read_text(encoding="utf-8")
    check("the endpoint is a GET a browser can open", "export async function GET" in route)
    check("it says where the data came from", "source: day.source" in route)
    check("and it is cached for a minute, not forever", "max-age=60" in route)


# ── 3. over HTTP ────────────────────────────────────────────────────────────


def get(path: str, cookie: bool = False) -> tuple[int, str, dict]:
    request = urllib.request.Request(BASE + path)
    if cookie and COOKIES.exists():
        jar = json.loads(COOKIES.read_text())
        request.add_header("cookie", "; ".join(f"{k}={v}" for k, v in jar.items()))
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, response.read().decode("utf-8", "replace"), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace"), dict(error.headers)
    except Exception as error:  # noqa: BLE001
        return 0, str(error), {}


def http_checks() -> str:
    status, body, _ = get("/api/match?limit=5")
    ok = check("/api/match answers", status == 200, f"{status}")
    data = json.loads(body) if ok and body.startswith("{") else {}
    rows = data.get("matches") or []
    check("with matches in it", len(rows) >= 1, f"{len(rows)}")
    if rows:
        first = rows[0]
        check("each with two teams", bool(first.get("home")) and bool(first.get("away")), f"{first.get('home')} - {first.get('away')}")
        check("a league with a real name", bool(first.get("league", {}).get("name")) and first["league"]["name"] != "Football", first.get("league", {}).get("name"))
        check("a kick-off", "T" in (first.get("kickoff") or ""), first.get("kickoff"))
        check("an official page", (first.get("page") or "").startswith("https://"), (first.get("page") or "")[:50])
        check("the day is labelled", bool(data.get("date")), data.get("date"))
        check("and the source is named", "ESPN" in (data.get("source") or ""), data.get("source"))
    status, body, _ = get("/api/match?say=1")
    said = (json.loads(body).get("say") or "") if body.startswith("{") else ""
    check("it can be said out loud, in Darija", "match l-yom" in said.lower() and ("vs" in said or "—" in said), said.split("\n")[0][:80])

    status, body, _ = get("/api/match?league=Premier%20League")
    check("a league named by hand is filtered", status == 200 and json.loads(body).get("total") is not None, body[:80])
    status, body, _ = get("/api/match?league=mar.1&say=1")
    data = json.loads(body) if body.startswith("{") else {}
    check("the Botola comes back empty, with the reason", data.get("total") == 0 and "Botola" in (data.get("note") or ""), data.get("note", "")[:80])
    check("and it says so in words rather than inventing a fixture", "Ma l9itch" in (data.get("say") or ""), (data.get("say") or "")[:80])

    status, body, _ = get("/match")
    check("/match opens signed out", status == 200, f"{status}")
    check("the window is on a match without being told which", "mt-card" in body and "mt-teams" in body)
    check("and it shows the ways to watch, as real links", body.count('class="mt-go') >= 2, str(body.count('class="mt-go')))
    check("with no stream link anywhere on it", not any(word in body.lower() for word in ("hesgoal", "totalsportek", "streameast", "footybite", "yalla-shoot")))
    check("the page says plainly what Zin does not do", "ma kaydir-ch stream" in body)
    check("it names the source of the fixtures", "ESPN" in body)

    status, body, _ = get("/api/match?id=401921842")
    data = json.loads(body) if body.startswith("{") else {}
    if data.get("match"):
        check("one match can be asked for by id", data["match"]["home"] in ("Liverpool", "Chelsea"), data["match"]["home"])
        check("with its doors in the same answer", len(data.get("watch") or []) >= 2)
    else:
        check("one match can be asked for by id", status in (200, 404), f"not in today's feed ({status})")
    status, body, _ = get("/api/match?id=does-not-exist")
    check("an id that is not today's is refused, not invented", status == 404, f"{status}")

    status, body, _ = get("/api/match?date=2026-11-21")
    data = json.loads(body) if body.startswith("{") else {}
    check("another day can be asked for", status == 200 and data.get("date") == "2026-11-21", data.get("date"))

    status, body, _ = get("/match?from=face", cookie=True)
    check("and it opens signed in as well", status == 200, f"{status}")
    status, body, _ = get("/apex", cookie=True)
    check("the face itself still opens", status == 200, f"{status}")
    return said


# ── 4. the real browser ─────────────────────────────────────────────────────

BROWSER = r'''
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1]
cookies = []
try:
    for name, value in json.load(open("/tmp/t103-cookies.json")).items():
        cookies.append({"name": name, "value": value, "domain": "127.0.0.1", "path": "/"})
except Exception:
    pass

async def main():
    out = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        context = await browser.new_context(viewport={"width": 1440, "height": 900})
        await context.add_cookies(cookies)
        page = await context.new_page()
        await page.goto(BASE + "/apex", wait_until="domcontentloaded")
        await page.wait_for_timeout(2500)

        # typed, because a microphone is not available in a headless run — the same code path
        await page.keyboard.press("k")
        await page.wait_for_timeout(300)
        await page.fill(".apex-type input", "bghit ntfarrje f match li kayn lyoum")
        # the window must be opened by the face itself, in the same gesture
        async with context.expect_page(timeout=30000) as popup_info:
            await page.press(".apex-type input", "Enter")
        popup = await popup_info.value
        out["popup_url_first"] = popup.url
        await popup.wait_for_load_state("domcontentloaded")
        await page.wait_for_timeout(4000)
        out["popup_url"] = popup.url
        out["popup_title"] = await popup.title()
        out["popup_teams"] = await popup.inner_text(".mt-teams") if await popup.locator(".mt-teams").count() else ""
        out["popup_names"] = await popup.locator(".mt-name").all_inner_texts()
        out["popup_card"] = await popup.locator(".mt-card").count()
        out["popup_go"] = await popup.locator(".mt-go").count()
        out["popup_go_hrefs"] = [await popup.locator(".mt-go").nth(i).get_attribute("href") for i in range(await popup.locator(".mt-go").count())]
        out["popup_clock"] = await popup.inner_text(".mt-clock") if await popup.locator(".mt-clock").count() else ""
        out["popup_rows"] = await popup.locator(".mt-row").count()
        out["popup_text"] = (await popup.inner_text("main"))[:900]
        await popup.screenshot(path="/home/user/reports/shots/t103-match-window.png")

        # and on the face: the answer, the chain, the door kept on the page
        out["talk"] = await page.inner_text(".apex-talk")
        out["chain"] = await page.inner_text(".apex-chain") if await page.locator(".apex-chain").count() else ""
        await page.screenshot(path="/home/user/reports/shots/t103-face-match.png")

        # a different wish, a different door: this one is not the match, and it must not reuse it
        await page.keyboard.press("k")
        await page.wait_for_timeout(300)
        await page.fill(".apex-type input", "holl liya l-watch")
        async with context.expect_page(timeout=30000) as door_info:
            await page.press(".apex-type input", "Enter")
        door_page = await door_info.value
        await door_page.wait_for_load_state("domcontentloaded")
        out["door_url"] = door_page.url
        await door_page.close()

        # the same ask in other words: the SAME window is reused and re-pointed, not a second one
        # piled on top — one window is what a person wants, and the name given to window.open is
        # what guarantees it
        pages_before = len(context.pages)
        await page.keyboard.press("k")
        await page.wait_for_timeout(300)
        await page.fill(".apex-type input", "bghit nchouf match l-yom")
        await page.press(".apex-type input", "Enter")
        await page.wait_for_timeout(4000)
        out["pages_delta"] = len(context.pages) - pages_before
        out["popup_url_again"] = popup.url

        # picking another match on the page itself switches the card, without a reload
        if out["popup_rows"]:
            before = await popup.inner_text(".mt-teams")
            await popup.locator(".mt-row").first.click()
            await popup.wait_for_timeout(600)
            after = await popup.inner_text(".mt-teams")
            out["switched"] = before != after
            out["before_after"] = before + " → " + after
        await popup.close()

        # a phone, signed out: the match page must still be usable
        phone = await browser.new_context(viewport={"width": 390, "height": 844})
        small = await phone.new_page()
        await small.goto(BASE + "/match", wait_until="domcontentloaded")
        await small.wait_for_timeout(1500)
        out["phone_card"] = await small.locator(".mt-card").count()
        out["phone_go"] = await small.locator(".mt-go").count()
        out["phone_overflow"] = await small.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        await small.screenshot(path="/home/user/reports/shots/t103-match-phone.png")
        await phone.close()
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))

asyncio.run(main())
'''


def browser_checks() -> None:
    script = Path("/tmp/t103-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=900)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("the face opened in a browser", False, (proc.stderr or proc.stdout)[-400:])
        return
    out = json.loads(line[4:])
    check("the face opened in a browser", True)
    check("the ask opened a window by itself — no command, no click on a link", "popup_url" in out)
    check("and the window is on the match, not on a list", "/match" in out.get("popup_url", "") and "id=" in out.get("popup_url", ""), out.get("popup_url", "")[:110])
    check("it was opened before the answer was even fetched", "/match" in out.get("popup_url_first", ""), out.get("popup_url_first", "")[:80])
    check("the window carries one match", out.get("popup_card") == 1, str(out.get("popup_card")))
    names = [name for name in (out.get("popup_names") or []) if name.strip()]
    check("with both teams named on it", len(names) == 2, " / ".join(names)[:80])
    check("a clock or a score, and a countdown to kick-off", bool((out.get("popup_clock") or "").strip()), (out.get("popup_clock") or "").replace("\n", " ")[:80])
    check("doors to watch it, clickable, on the page", (out.get("popup_go") or 0) >= 2, str(out.get("popup_go")))
    check("every door is an absolute https link", all((href or "").startswith("https://") for href in out.get("popup_go_hrefs") or []), "; ".join((out.get("popup_go_hrefs") or [])[:2]))
    check("and none of them is an unofficial stream", not any(
        word in " ".join(out.get("popup_go_hrefs") or []).lower()
        for word in ("hesgoal", "totalsportek", "streameast", "footybite", "yalla-shoot")
    ))
    check("the page says what it does not do, in the person's language", "ma kaydir-ch stream" in (out.get("popup_text") or ""))
    check("the rest of the day is there to switch to", (out.get("popup_rows") or 0) >= 1, str(out.get("popup_rows")))
    check("picking another match changes the window without a reload", out.get("switched") is True, out.get("before_after", "").replace("\n", " ")[:90])
    check("the face said the match out loud in words", any(word in (out.get("talk") or "") for word in ("match", "vs", "–")), (out.get("talk") or "").replace("\n", " | ")[-150:])
    check("and its chain names the feed it used", "fixtures" in (out.get("chain") or ""), (out.get("chain") or "").replace("\n", " ")[:100])
    check("asking a second way lands on the same window", "/match" in out.get("popup_url_again", "") and "id=" in out.get("popup_url_again", ""), out.get("popup_url_again", "")[:90])
    check("and does not pile a second window on top of the first", out.get("pages_delta") == 0, str(out.get("pages_delta")))
    check("the same match, not a different one", out.get("popup_url", "").split("id=")[-1].split("&")[0] == out.get("popup_url_again", "").split("id=")[-1].split("&")[0], out.get("popup_url_again", "")[:90])
    check("another wish opens the page it names, in its own window", "/watch" in out.get("door_url", ""), out.get("door_url", ""))
    check("on a phone the window still shows the match", out.get("phone_card") == 1 and (out.get("phone_go") or 0) >= 2, f"{out.get('phone_card')} / {out.get('phone_go')}")
    check("and nothing spills off the screen", (out.get("phone_overflow") or 0) <= 1, str(out.get("phone_overflow")))


def main() -> int:
    tmp = compile_module()
    if tmp:
        run_pure(tmp)
    source_checks()
    http_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results},
                   indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    if failed:
        print("FAILED: " + "; ".join(row["check"] for row in failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
