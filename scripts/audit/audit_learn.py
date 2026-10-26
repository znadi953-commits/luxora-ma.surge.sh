#!/usr/bin/env python3
"""A hard test of /learn, run against the real deployment and the real repositories.

What it proves, not what it hopes:

  1. PROVENANCE — every link the page hands out exists verbatim in the upstream file of
     the repository it claims to come from, and the title is in that same file. Nothing
     invented; the "no competitor content" rule holds at the byte level.
  2. REACHABILITY — a sample of those links really answers (HTTP 200) when fetched.
  3. QUALITY — a goal's own words reach the path, junk goals do not produce a confident
     fake path, no duplicate steps, hours and weeks add up, the schedule covers every step.
  4. FREE — tokens and the ledger do not move across a dozen plans.
  5. SPEED — cold and warm, from Paris.
  6. THE AGENT — the learn_path tool runs in production and leaves a checkpoint.

    python3 scripts/audit/audit_learn.py                          # production
    python3 scripts/audit/audit_learn.py --base http://127.0.0.1:3005
    python3 scripts/audit/audit_learn.py --links 40               # check more links
"""
import argparse
import http.client
import json
import math
import re
import ssl
import sys
import time
import urllib.request

RAW = {
    "roadmap": ("nilbuild/developer-roadmap", ["readme.md", "README.md"]),
    "awesome": ("sindresorhus/awesome", ["readme.md", "README.md"]),
    "build": ("codecrafters-io/build-your-own-x", ["README.md", "readme.md"]),
    "primer": ("donnemartin/system-design-primer", ["README.md", "readme.md"]),
    "cookbook": ("openai/openai-cookbook", ["registry.yaml"]),
}
UA = "ZinStudioBot/1.0 (+https://luxora-studio-blush.vercel.app)"

results = []


def rec(name, ok, detail=""):
    results.append((name, bool(ok), str(detail)[:300]))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:220]) if detail else ""), flush=True)


# ---------- the site ---------------------------------------------------------

class Site:
    def __init__(self, base):
        self.base = base.rstrip("/")
        self.https = self.base.startswith("https")
        self.host = self.base.split("//")[1].split(":")[0]
        self.port = None if self.https else int(self.base.split(":")[-1])
        self.cookie = ""

    def _conn(self, timeout):
        if self.https:
            return http.client.HTTPSConnection(self.host, timeout=timeout, context=ssl.create_default_context())
        return http.client.HTTPConnection(self.host, self.port, timeout=timeout)

    def call(self, method, path, body=None, timeout=180):
        conn = self._conn(timeout)
        headers = {"content-type": "application/json"}
        if self.cookie:
            headers["cookie"] = self.cookie
        conn.request(method, path, json.dumps(body) if body is not None else None, headers)
        answer = conn.getresponse()
        raw = answer.read().decode("utf-8", "replace")
        for key, value in answer.getheaders():
            if key.lower() == "set-cookie":
                name, cookie_value = value.split(";")[0].split("=", 1)
                self.cookie = (self.cookie + "; " if self.cookie and name not in self.cookie else "") + f"{name}={cookie_value}"
        return answer.status, raw

    def signup(self):
        email = f"learn-audit-{int(time.time())}@zin-test.dev"
        status, body = self.call("POST", "/api/auth/signup", {"email": email, "password": "test-pass-123", "name": "Audit", "terms": True})
        return status, body[:120], email

    def plan(self, goal, level="beginner", minutes=60, timeout=180):
        started = time.time()
        status, body = self.call("POST", "/api/learn", {"goal": goal, "level": level, "minutesPerDay": minutes}, timeout=timeout)
        took = time.time() - started
        if status != 200:
            return status, None, took, body[:200]
        return status, json.loads(body), took, ""

    def tokens(self):
        status, body = self.call("GET", "/api/auth/me")
        if status != 200:
            return None
        return json.loads(body).get("user", {}).get("tokens")


# ---------- the upstream files ----------------------------------------------

def upstream(source):
    repo, files = RAW[source]
    for name in files:
        url = f"https://raw.githubusercontent.com/{repo}/HEAD/{name}"
        request = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(request, timeout=25) as answer:
                if answer.status == 200:
                    return answer.read().decode("utf-8", "replace")
        except Exception:
            continue
    return ""


# These hosts answer 403/429 to anything that is not a browser tab; a person opening the
# link sees the article. Counted as reachable, and said out loud in the report line.
BOT_HOSTILE = ("medium.com", "twitter.com", "x.com", "linkedin.com", "quora.com", "instagram.com", "facebook.com")


def link_ok(url, timeout=20):
    for method in ("HEAD", "GET"):
        request = urllib.request.Request(url, method=method, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as answer:
                if 200 <= answer.status < 400:
                    return answer.status
        except urllib.error.HTTPError as error:
            if method == "HEAD" and error.code in (403, 405, 501):
                continue  # some hosts refuse HEAD: ask again with GET
            return error.code
        except Exception:
            continue
    return 0


# ---------- the test --------------------------------------------------------

GOALS = [
    ("backend developer", "backend", "en"),
    ("frontend developer", "frontend", "en"),
    ("system design interview", "design", "en"),
    ("build my own database", "database", "en"),
    ("AI engineer", "ai", "en"),
    ("devops", "devops", "en"),
    ("security engineer", "security", "en"),
    ("game engine", "game", "en"),
    ("flutter mobile developer", "mobile", "en"),
    ("je veux devenir data scientist", "data", "fr"),
    ("bghit nwli python developer", "python", "darija"),
    ("n9ra blockchain", "blockchain", "darija"),
]

def in_source(step, text):
    """Is the link we hand out literally in the file we say it comes from?

    The primer links a repository by #anchor and the cookbook links a repository path,
    so both are compared in the form that file actually contains."""
    url = step["url"]
    if step["source"] == "primer":
        anchor = url.split("#", 1)[1] if "#" in url else ""
        if not anchor:
            return False
        if f"(#{anchor})" in text or f'id="{anchor}"' in text:
            return True
        # GitHub makes the anchor from the heading: prove a heading here slugs to it
        headings = [re.sub(r"[^a-z0-9 -]", "", line.lstrip("#").strip().lower()).replace(" ", "-") for line in text.splitlines() if line.startswith("#")]
        return anchor in headings
    if step["source"] == "cookbook":
        path = url.split("/blob/main/", 1)[1] if "/blob/main/" in url else ""
        return bool(path) and re.search(rf"path:\s*{re.escape(path)}\s*$", text, re.M) is not None
    return url in text


STRONG = {"developer", "engineer", "build", "own", "list", "software", "learn", "how", "want", "my", "the"}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://luxora-studio-blush.vercel.app")
    parser.add_argument("--links", type=int, default=24, help="how many step links to fetch")
    args = parser.parse_args()

    site = Site(args.base)
    print(f"# /learn audit · {site.base}\n")

    status, note, email = site.signup()
    rec("a fresh account can be made", status == 200, f"{status} {note}")

    before = site.tokens()

    # ---- 1. provenance: the raw files, fetched once
    print("\n## upstream files")
    corpus = {}
    for source in RAW:
        text = upstream(source)
        corpus[source] = text
        rec(f"upstream {source} readable", len(text) > 2_000, f"{len(text)} bytes")

    served = []          # every step we hand out, for the link check
    dead_sources = []    # sources that never contributed
    goals_report = []

    print("\n## plans")
    for goal, topic, tongue in GOALS:
        status, data, took, error = site.plan(goal)
        if status != 200 or not data:
            rec(f"plan for “{goal}”", False, f"{status} {error}")
            continue
        path = data["path"]
        steps = [step for stage in path["stages"] for step in stage["steps"]]
        real = [step for step in steps if step["source"] != "site"]
        sources_ok = sum(1 for source in path["sources"] if source["ok"])
        for source in path["sources"]:
            if not source["ok"]:
                dead_sources.append(source["id"])

        # a plan that exists and adds up
        adds_up = (
            len(path["stages"]) >= 5
            and len(real) >= 4
            and all(
                (re.match(r"https?://", step["url"]) and len(step["url"]) > 20) or step["url"].startswith("/")
                for step in steps
            )
            and all(" " not in step["url"] and ">-" not in step["url"] for step in steps)
            and path["totalHours"] > 4
            and path["weeks"] == max(1, math.ceil(path["totalHours"] / max(1, path["minutesPerDay"] * 5 / 60)))
            and len({step["url"] for step in steps}) == len(steps)
        )
        rec(f"“{goal}” ({tongue}) is a real plan", adds_up,
            f"{len(path['stages'])} stages · {len(real)} linked steps · {round(path['totalHours'])}h · {path['weeks']}w · {sources_ok}/5 sources · {round(took*1000)}ms")

        # the schedule covers every step, no orphans
        scheduled = {entry["url"] for week in path["schedule"] for entry in week["steps"]}
        covers = all(step["url"] in scheduled for step in steps)
        rec(f"“{goal}” week-by-week covers every step", covers, f"{len(path['schedule'])} weeks · {len(scheduled)}/{len(steps)} scheduled")

        # provenance, byte for byte
        invented = []
        for step in real:
            text = corpus.get(step["source"], "")
            if not in_source(step, text):
                invented.append(("url", step["url"]))
                continue
            head = re.sub(r"[`*_]", "", step["title"]).strip().lower()[:24]
            if head and head not in text.lower():
                invented.append(("title", step["title"][:40]))
        rec(f"“{goal}” every link and title is in the source file", not invented, f"{len(real)} checked" + (f" · invented: {invented[:2]}" if invented else ""))

        # the goal's own subject shows up early
        wanted = topic.lower()
        first_three = " ".join(step["title"] for stage in path["stages"][:3] for step in stage["steps"]).lower()
        hits = " ".join(h for step in steps for h in step["hits"]).lower()
        reached = wanted in first_three or wanted in hits
        rec(f"“{goal}” the subject reaches the path", reached, f"“{wanted}” seen in {len(path['stages'][:3])} stages")

        # weak words never dress up a step, and the chips are honest
        weak_chips = [word for word in path["keywords"] if word in STRONG]
        rec(f"“{goal}” chips are real words", not weak_chips, " · ".join(path["keywords"][:8]))

        served.extend(real)
        goals_report.append((goal, path, took))

    # ---- junk goals: no confident fake path
    for goal in ["qwxzvbn", "zzz qqq", "asdfghjkl"]:
        status, data, took, error = site.plan(goal)
        if status != 200 or not data:
            rec(f"junk goal “{goal}” answers honestly", status in (400, 422), f"{status} {error}")
            continue
        path = data["path"]
        real = [step for stage in path["stages"] for step in stage["steps"] if step["source"] != "site"]
        honest = bool(path.get("note")) or len(real) == 0
        rec(f"junk goal “{goal}” answers honestly", honest, f"{len(real)} linked steps · note: {str(path.get('note'))[:80]}")

    # the same goal twice must be identical (deterministic, cached)
    status, again, took2, _ = site.plan("backend developer")
    same = status == 200 and json.dumps(again["path"]["stages"], sort_keys=True) == json.dumps(goals_report[0][1]["stages"], sort_keys=True)
    rec("the same goal gives the same path", same, f"second call {round(took2*1000)}ms")

    # minutes/day changes the weeks, not the steps
    status, slow, _, _ = site.plan("backend developer", minutes=30)
    fewer_weeks = status == 200 and slow["path"]["weeks"] > goals_report[0][1]["weeks"]
    rec("30 minutes a day stretches the plan", fewer_weeks, f"{goals_report[0][1]['weeks']}w at 60 → {slow['path']['weeks'] if status==200 else '?'}w at 30")

    # a Darija goal must not be derailed by the stop words
    status, darija, _, _ = site.plan("bghit nwli backend developer walakin 3ndi ghir 30 minutes")
    words = darija["path"]["keywords"] if status == 200 else []
    clean = status == 200 and not any(word in words for word in ("bghit", "nwli", "walakin", "ghir", "3ndi"))
    rec("darija filler is not matched as a topic", clean, " · ".join(words[:8]))

    # ---- 2. reachability of what we handed out
    print("\n## links")
    seen, sample = set(), []
    for step in served:
        if step["url"] in seen:
            continue
        seen.add(step["url"])
        sample.append(step)
    sample = sample[: args.links]
    dead, walled = [], []
    for step in sample:
        code = link_ok(step["url"])
        if 200 <= code < 400:
            continue
        if code in (403, 429) and any(host in step["url"] for host in BOT_HOSTILE):
            walled.append((code, step["url"]))
            continue
        dead.append((code, step["url"], step["source"]))
    rec(f"{len(sample)} step links really answer", not dead,
        f"{len(sample)-len(dead)}/{len(sample)} ok" + (f" · bot-walled (fine in a browser): {len(walled)}" if walled else "") + (f" · dead: {dead[:3]}" if dead else ""))

    # ---- 4. free
    after = site.tokens()
    rec("planning costs no tokens", before == after, f"{before} → {after}")

    # ---- 5. speed
    status, _, cold, _ = site.plan("rust systems programming")
    rec("a fresh goal is answered quickly", status == 200 and cold < 20, f"{round(cold,2)}s")
    status, _, warm, _ = site.plan("rust systems programming")
    rec("the warm answer is instant", status == 200 and warm < 3, f"{round(warm*1000)}ms")

    # ---- 6. the agent, in production
    print("\n## the agent")
    started = time.time()
    conn = site._conn(300)
    conn.request("POST", "/api/agent", json.dumps({"messages": [{"role": "user", "content": "bghit tri9 bach nwli devops, chno n9ra lwel?"}]}),
                 {"content-type": "application/json", "cookie": site.cookie})
    raw = conn.getresponse().read().decode("utf-8", "replace")
    events = [json.loads(line[5:].strip()) for line in raw.splitlines() if line.startswith("data:") and line[5:].strip().startswith("{")]
    tools = [event.get("tool") for event in events if event.get("type") == "step"]
    answer = next((event.get("text", "") for event in events if event.get("type") == "answer"), "")
    rec("the agent runs learn_path", "learn_path" in tools, f"steps {tools}")
    rec("the agent answers from the path", len(answer) > 200 and "devops" in answer.lower(), answer[:90].replace("\n", " "))
    status, body = site.call("GET", "/api/runs")
    runs = json.loads(body).get("runs", []) if status == 200 else []
    rec("the run leaves a checkpoint", any("learn_path" in json.dumps(run) for run in runs), f"{len(runs)} runs · {round(time.time()-started,1)}s")

    # ---- report
    bad = [item for item in results if not item[1]]
    print(f"\nLEARN AUDIT {len(results)} · PASS {len(results)-len(bad)} · FAIL {len(bad)}")
    if bad:
        print("\nfailed:")
        for name, _, detail in bad:
            print(f"  · {name} — {detail}")
    if dead_sources:
        print(f"\nsources that did not answer: {sorted(set(dead_sources))}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
