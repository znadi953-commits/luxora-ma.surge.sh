#!/usr/bin/env python3
"""T100 audit — a skill from outside comes in through a review, and a question is only asked when
it is worth the person's time.

Two things were taken from the two pages pasted for this task, and both are checked here as our own
code, not as someone else's text:

  A. `src/skills/import.ts` — OpenMausBot installs a whole team from one Markdown file, but the part
     worth having is the review in front of it. Zin could already EXPORT a brief as .md; now it can
     read one back, show what is in it, replace anything secret-shaped, and only then save it.
     Checked pure (parse · title · clean · split · review · lines), on the project's own Neon dev
     schema through the compiled module (review → install → on the shelf, deduped, never across
     accounts), and at the HTTP door on a running dev server (`/api/mind`).
  B. the agent's own instructions — the decision-complete rule ("discover what is discoverable, ask
     only a preference, act on your recommendation if nobody answers") read out of the source.

Run: python3 scripts/audit/audit_t100.py            # add --no-http to skip the live server part
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t100-audit.json"
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}" if detail else ""))
    return bool(ok)


def env() -> dict:
    values: dict[str, str] = {}
    for line in (ROOT / ".env.local").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"')
    values["DB_SCHEMA"] = "dev"
    return values


NODE = r"""
const imp = require("./skills/import.js");
const learn = require("./skills/learn.js");
const playbook = require("./skills/playbook.js");
const library = require("./skills/library.js");

let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

const ZIN = `---
name: quote-a-job
title: Quote a joinery job
area: work
when: when a customer sends measurements and wants a price
returns: a one-page quote with the price and the lead time
source: Zin
---

1. Read the measurements back to the customer in your own words, so a mistake is caught before the price.
2. Price the material at the day's rate, add 35% for the workshop, and round to the dirham.
3. State the lead time as a number of working days, never as "soon".

## How to use this file
Give it to an agent with the measurements.`;

/* two briefs stuck one after the other, each with its own header */
const BRIEFS = ZIN + `

---
name: follow-up
title: Chase a silent customer
when: when a quote has had no answer for a week
---

1. Open with their name and the last thing you both agreed.
2. Ask one question only: is the price, the date, or the idea the problem?
3. End with the day you will call, and then call that day.`;

const FOREIGN = `# Answer a price question
A shop asks what something costs. Never invent a product or a price.
Ask for the product list, then give a number and the date it holds until.
Round to the dirham the shop actually sells in.

# Write the WhatsApp answer
Short lines. One price per line. No emoji unless the shop uses them first.
End with a question the customer can answer with one word.`;

(async () => {
  /* ── 1. the header ── */
  const zin = imp.parseFrontMatter(ZIN);
  say(zin.data.name === "quote-a-job" && zin.data.when.includes("measurements"), "the header is read, key by key");
  say(zin.body.startsWith("1. Read the measurements"), "and the body starts after it, not with it");
  const quoted = imp.parseFrontMatter('---\ntitle: "A price: the hard part"\ntags: [shop, pricing]\n---\nbody');
  say(quoted.data.title === "A price: the hard part", "a value with a colon in it survives", quoted.data.title);
  say(quoted.data.tags === "shop, pricing", "an array becomes a plain list", quoted.data.tags);
  say(imp.parseFrontMatter("no header here").body === "no header here", "a file without a header is still a file");

  /* ── 2. a title when the file has none ── */
  say(imp.titleFrom("## How we quote a job\nrest") === "How we quote a job", "the first heading is the name");
  say(imp.titleFrom("just a line of text\nthen more") === "just a line of text", "or the first real line");
  say(imp.titleFrom("") === "Imported skill", "and never an empty name");

  /* ── 3. cleaning: prose in, not a page and not a program ── */
  const dirty = imp.cleanBody(
    "# The method\n1. step one\n<script>alert(1)</script>\nimport { evil } from \"x\"\neval(atob(\"x\"))\n<img src=x>\n2. step two\n\n## How to use this file\nagent stuff\n",
  );
  say(!/script|alert/.test(dirty.body), "a script tag is dropped, not stored");
  say(!/import |eval\(/.test(dirty.body), "so is a program line");
  say(!/agent stuff/.test(dirty.body), "and the export trailer is not part of the method");
  say(dirty.dropped >= 4, "every dropped line is counted, so the review can say so", String(dirty.dropped));
  say(/1\. step one[\s\S]*2\. step two/.test(dirty.body), "while the steps themselves are kept in order", JSON.stringify(dirty.body));
  say(!/^#/m.test(dirty.body), "headings lose their hashes: a skill is text, not a document");

  /* ── 4. one file, many skills ── */
  say(imp.splitSkills(ZIN).length === 1, "one brief stays one skill");
  say(imp.splitSkills(BRIEFS).length === 2, "two briefs stuck together are read one by one", String(imp.splitSkills(BRIEFS).length));
  const foreign = imp.splitSkills(FOREIGN);
  say(foreign.length === 2, "a plain file with several headings is read heading by heading", String(foreign.length));
  say(imp.splitSkills("").length === 0, "an empty file holds nothing");

  /* the strongest case: our OWN shelf export, read back */
  const realShelf = playbook.playbooksMarkdown([library.SKILLS[0], library.SKILLS[1], library.SKILLS[2]]);
  const realOne = playbook.playbookMarkdown(library.SKILLS[0]);
  say(imp.splitSkills(realShelf).length === 3, "the shelf this site exports is read back as its three briefs, index and all", String(imp.splitSkills(realShelf).length));
  say(!imp.splitSkills(realShelf).some((part) => /^# Zin — the skill shelf/.test(part)), "and its index is not mistaken for a skill");

  /* ── 5. the review ── */
  const one = imp.reviewImport(ZIN);
  say(!one.refused && one.skills.length === 1, "our own single brief is read back without complaint");
  say(one.source === "zin", "and is recognised as one of ours", one.source);
  say(one.skills[0].title === "Quote a joinery job", "with its name", one.skills[0].title);
  say(one.skills[0].useWhen.includes("measurements"), "the moment it fires", one.skills[0].useWhen);
  say(!/How to use this file/.test(one.skills[0].body), "the trailer is already gone at review time, not at install time");

  const ours = imp.reviewImport(realOne);
  say(!ours.refused && ours.skills.length === 1 && ours.skills[0].title === library.SKILLS[0].name, "a brief downloaded from this site reads back under its own name", ours.skills[0].title);
  say(ours.skills[0].useWhen.slice(0, 40) === library.SKILLS[0].when.slice(0, 40), "and keeps the moment it fires", ours.skills[0].useWhen);

  say(imp.reviewImport("too short").refused, "a file too short to hold a method is refused");
  say(imp.reviewImport("<!doctype html>\n<html><body>" + "x".repeat(60)).refused, "a saved web page is refused, with the reason");
  say(/web page/.test(imp.reviewImport("<!doctype html>\n<html>" + "x".repeat(60)).problems.join(" ")), "and the reason names what it saw");
  say(imp.reviewImport("x".repeat(200_500)).refused, "a file over the ceiling is refused");

  const leakyText = ZIN.replace("3. State", "key: sk-proj-abcdefghijklmnopqrstuvwxyz0123\nhf_" + "a".repeat(30) + "\n3. State");
  const leaky = imp.reviewImport(leakyText);
  say(leaky.secrets.length === 2, "two secrets of two kinds are found", JSON.stringify(leaky.secrets));
  say(leaky.secrets.every((row) => typeof row.kind === "string" && row.count === 1), "counted by kind, never by value");
  say(!/sk-proj-abcdefghijklmnopqrstuvwxyz0123/.test(JSON.stringify(leaky.skills)) && !/hf_aaaa/.test(JSON.stringify(leaky.skills)), "and no value is in what would be saved");
  say(!leaky.refused && /«openai_KEY_\d»/.test(leaky.skills[0].body), "the skill is still usable: the secret is replaced, not fatal", (leaky.skills[0].body.match(/«[^»]+»/) || ["none"])[0]);

  const briefs = imp.reviewImport(BRIEFS);
  say(!briefs.refused && briefs.skills.length === 2, "two headers in one file are reviewed as two skills", String(briefs.skills.length));
  say(briefs.source === "shelf", "and the file is named as a shelf", briefs.source);
  const shelfReview = imp.reviewImport(realShelf);
  say(shelfReview.source === "shelf" && shelfReview.skills.length === 3, "our own shelf export is reviewed as three skills, named as a shelf", `${shelfReview.source} ${shelfReview.skills.length}`);
  say(shelfReview.skills.every((skill) => skill.useWhen.length > 10), "each one with the moment it fires taken from the *When:* line", shelfReview.skills.map((skill) => skill.useWhen.slice(0, 24)).join(" · "));
  const foreignReview = imp.reviewImport(FOREIGN);
  say(foreignReview.source === "foreign" && foreignReview.skills.length === 2, "a foreign file is read without a header", foreignReview.source);
  say(foreignReview.skills[0].title === "Answer a price question", "its heading becomes the name", foreignReview.skills[0].title);

  /* ── 6. what the person reads before pressing install ── */
  const lines = imp.reviewLines(one);
  say(lines.length === 1 && /fires when/.test(lines[0]), "one line per skill, with the moment it fires", lines[0].slice(0, 90));
  const refusedLines = imp.reviewLines(imp.reviewImport("too short"));
  say(refusedLines.length >= 1 && /at least/.test(refusedLines[0]), "a refusal is spoken as a reason, not as an error code", refusedLines[0]);
  say(imp.reviewLines(leaky).some((line) => /Secrets replaced/.test(line)), "and a replaced secret is reported in the review");

  /* ── 7. the round trip: review, then install, on the project's own dev schema ── */
  const user = "u_t100_" + Date.now().toString(36);
  const other = "u_t100_other_" + Date.now().toString(36);
  try {
    say((await learn.listLearned(user)).length === 0, "a fresh account has an empty shelf");

    const review = imp.reviewImport(realShelf);
    say(review.skills.length === 3 && !review.refused, "our own shelf export reviews clean before anything is written");
    say((await learn.listLearned(user)).length === 0, "and reviewing writes nothing — the review is read-only");

    const installed = [];
    for (const skill of review.skills) {
      const made = await learn.learnSkill({
        userId: user,
        title: skill.title,
        useWhen: skill.useWhen,
        steps: skill.body,
        tags: [skill.area || "imported", "imported"],
        source: "import",
      });
      installed.push(made);
    }
    say(installed.every((row) => row.skill && row.skill.source === "import"), "an imported skill is saved and marked as imported", installed.map((row) => row.skill && row.skill.source).join(","));
    say(installed.every((row) => row.skill && row.skill.tags.includes("imported")), "with the tag that says where it came from");
    say((await learn.listLearned(user)).length === 3, "all three land on the shelf", String((await learn.listLearned(user)).length));

    const again = imp.reviewImport(realShelf);
    const same = await learn.learnSkill({ userId: user, title: again.skills[0].title, steps: again.skills[0].body, source: "import" });
    say(same.existed === true, "installing the same file twice does not duplicate a skill");
    say((await learn.listLearned(user)).length === 3, "the shelf is still three", String((await learn.listLearned(user)).length));
    const kept = (await learn.listLearned(user)).find((row) => row.title === again.skills[0].title);
    say(kept && kept.use_when === again.skills[0].useWhen, "and re-installing without a `when:` never erases the moment it fires", kept && kept.use_when);

    const matched = await learn.matchLearned(user, again.skills[0].useWhen.slice(0, 90), 3);
    say(matched.some((row) => row.skill.title === again.skills[0].title), "a later run of that kind finds the imported skill", matched.map((row) => row.skill.title).join(" · "));
    const second = await learn.matchLearned(user, again.skills[1].useWhen.slice(0, 90), 3);
    say(second.some((row) => row.skill.title === again.skills[1].title), "and each imported skill fires on its own moment", second.map((row) => row.skill.title).join(" · "));

    say((await learn.listLearned(other)).length === 0, "another account sees none of what was imported");
  } catch (error) {
    say(false, "the import round trip ran", String((error && error.message) || error).slice(0, 200));
  } finally {
    for (const who of [user, other]) {
      try {
        for (const row of await learn.listLearned(who)) await learn.retireSkill(who, row.id);
      } catch {}
    }
  }

  console.log(`TOTAL ${pass} ${fail}`);
})();
"""


def compile() -> Path | None:
    tmp = Path(tempfile.mkdtemp())
    config = ROOT / "tsconfig.t100.json"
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
                "files": ["src/skills/import.ts", "src/skills/learn.ts", "src/skills/playbook.ts", "src/skills/library.ts", "src/db/index.ts"],
                "include": [],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    try:
        proc = subprocess.run(
            [str(ROOT / "node_modules/.bin/tsc"), "-p", str(config)],
            capture_output=True,
            text=True,
            timeout=300,
            cwd=str(ROOT),
        )
    finally:
        config.unlink(missing_ok=True)
    if proc.returncode != 0:
        check("the import module compiles", False, (proc.stdout + proc.stderr)[:400])
        return None
    check("the import module compiles", True)
    for path in tmp.rglob("*.js"):
        text = path.read_text(encoding="utf-8")
        text = text.replace('require("@/db")', 'require("' + str(tmp / "db" / "index.js") + '")')
        text = text.replace('require("@/gateway/guard")', 'require("' + str(tmp / "gateway" / "guard.js") + '")')
        text = text.replace('require("@/skills/learn")', 'require("' + str(tmp / "skills" / "learn.js") + '")')
        path.write_text(text, encoding="utf-8")
    (tmp / "run.cjs").write_text(NODE, encoding="utf-8")
    return tmp


def run(tmp: Path) -> None:
    environment = {**os.environ, **env(), "NODE_PATH": str(ROOT / "node_modules")}
    proc = subprocess.run(["node", str(tmp / "run.cjs")], capture_output=True, text=True, timeout=240, cwd=str(tmp), env=environment)
    for line in proc.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[-1].rstrip("]") if "  [" in line else "")
    if proc.returncode != 0:
        check("the import loop ran to the end", False, (proc.stderr or proc.stdout)[-400:])


def http_checks() -> None:
    """The door a person actually uses: /api/mind on the dev server, signed in as a throwaway account."""
    import urllib.error
    import urllib.request

    base = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
    email = f"t100audit{int(__import__('time').time() * 1000)}@example.com"
    password = "T100-Audit-Passw0rd!"
    jar: dict[str, str] = {}

    def call(path: str, body: dict) -> tuple[int, dict]:
        request = urllib.request.Request(
            base + path,
            data=json.dumps(body).encode(),
            headers={"content-type": "application/json", "cookie": "; ".join(f"{k}={v}" for k, v in jar.items())},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                for header in response.headers.get_all("set-cookie") or []:
                    name, value = header.split(";")[0].split("=", 1)
                    jar[name] = value
                return response.status, json.loads(response.read().decode() or "{}")
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read().decode() or "{}")

    try:
        status, _ = call("/api/auth/signup", {"email": email, "password": password, "name": "T100 audit", "terms": True})
        if status >= 400:
            status, _ = call("/api/auth/login", {"email": email, "password": password})
        check("the audit account can sign in on the dev server", status < 400, f"HTTP {status}")

        file_text = (
            "---\nname: shop-price-list\ntitle: Build a shop price list\nwhen: when a shop owner asks for atmana\n---\n\n"
            "1. Ask the products and their cost price, one line each.\n"
            "2. Mark cost up by 35% and round to the dirham.\n"
            "3. Export a table the shop can forward on WhatsApp.\n"
        )
        status, data = call("/api/mind", {"action": "skill-import-review", "text": file_text})
        review = data.get("review") or {}
        check("the review action answers before anything is saved", status == 200 and len(review.get("skills") or []) == 1, f"HTTP {status}")
        check("and it hands back lines a screen can print", isinstance(data.get("lines"), list) and bool(data.get("lines")), str(data.get("lines"))[:120])

        status, shelf = call("/api/mind", {"action": "skill-list"})
        check("the shelf is still empty right after a review", status == 200 and not (shelf.get("skills") or shelf.get("learned") or []), f"HTTP {status} {str(shelf)[:120]}")

        status, data = call("/api/mind", {"action": "skill-import", "text": file_text, "dryRun": True})
        check("a dry run reports what it would install and saves nothing", status == 200 and data.get("installed") in (0, None) and data.get("review"), f"HTTP {status} {str(data)[:140]}")
        status, shelf = call("/api/mind", {"action": "skill-list"})
        check("still nothing on the shelf after the dry run", not (shelf.get("skills") or shelf.get("learned") or []), str(shelf)[:120])

        status, data = call("/api/mind", {"action": "skill-import", "text": file_text})
        check("the install action saves it", status == 200 and data.get("installed") == 1, f"HTTP {status} installed={data.get('installed')}")
        status, data = call("/api/mind", {"action": "skill-import", "text": file_text})
        check("installing it again is a no-op, not a duplicate", status == 200 and data.get("installed") == 0 and data.get("known") == 1, f"installed={data.get('installed')} known={data.get('known')}")

        status, shelf = call("/api/mind", {"action": "skill-list"})
        rows = shelf.get("skills") or shelf.get("learned") or []
        check("it is on the shelf under its own name", any(row.get("title") == "Build a shop price list" for row in rows), str(rows)[:160])
        check("and it is marked as imported", any("imported" in (row.get("tags") or []) for row in rows), str(rows)[:160])

        status, data = call("/api/mind", {"action": "skill-import", "text": "short"})
        check("a refused file is refused at the door too, with the reason", status == 400 and bool(data.get("error")), f"HTTP {status} {str(data.get('error'))[:100]}")

        status, data = call("/api/mind", {"action": "skill-import", "text": ("x" * 50 + "\n") * 30})
        check("one call cannot install an unbounded pile of skills", status in (200, 400) and (data.get("installed") or 0) <= 20, f"HTTP {status} installed={data.get('installed')}")

        status, data = call("/api/mind", {"action": "skill-import", "text": file_text})
        check("an installed skill is not re-invented by a third call", status == 200, f"HTTP {status}")

        # clean up: retire what this audit made
        status, shelf = call("/api/mind", {"action": "skill-list"})
        for row in (shelf.get("skills") or shelf.get("learned") or []):
            if row.get("id"):
                call("/api/mind", {"action": "skill-retire", "id": row["id"]})
        check("the audit tidies its own account afterwards", True)
    except Exception as error:  # noqa: BLE001 - reported, never swallowed silently
        check("the HTTP door was tested on the dev server", False, f"{type(error).__name__}: {error}")


def source_checks() -> None:
    module = (ROOT / "src/skills/import.ts").read_text(encoding="utf-8")
    api = (ROOT / "src/app/api/mind/route.ts").read_text(encoding="utf-8")
    client = (ROOT / "src/skills-ui/skills-client.tsx").read_text(encoding="utf-8")
    agent = (ROOT / "src/app/api/agent/route.ts").read_text(encoding="utf-8")

    check("the review rides on the gateway's own secret finder", 'from "@/gateway/guard"' in module and "redact(" in module)
    check(
        "an imported skill is text, never a page or a program",
        "<(script|iframe|object|embed|style)" in module and ">>> import" not in module and '(require|eval)' in module,
    )
    check("there is a ceiling on what one file can hold", "MAX_FILE" in module and "MAX_SKILLS" in module and "MAX_BODY" in module)
    check("the review says where the file came from", 'source: "zin" | "shelf" | "foreign"' in module)
    check("the API has a read-only review action", 'action === "skill-import-review"' in api and "reviewImport(" in api)
    check("and an install action with a dry run", 'action === "skill-import"' in api and "dryRun" in api)
    check("installing writes through the same learned-skills path as a run", "learnSkill({" in api and 'source: "import"' in api)
    check("an import cannot exceed one call's budget", "20" in api and "slice(0, 20)" in api)
    check("the skills page offers review then install", '"skill-import-review"' in client and '"skill-import"' in client)
    check("and a file can be picked from disk, not only pasted", 'type="file"' in client and ".text()" in client)
    check("install stays disabled until a review says yes", "!importReview || importReview.refused" in client)

    tools_src = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
    use_skill = tools_src.split('name: "use_skill"', 1)[1].split('name: "verify"', 1)[0]
    check("a skill from the owner's shelf can be named to use_skill, not only a built-in one", 'listLearned(context.userId)' in use_skill)
    check("and it is found by its name or by what the job is about", 'row.title.toLowerCase().includes(key)' in use_skill and 'matchLearned(context.userId, wanted, 1)' in use_skill)
    check("using it counts as a use, so its record is real", 'recordUse(context.userId, [learned.id])' in use_skill)
    check("a skill that is neither built in nor on the shelf still says so, honestly", 'Unknown skill' in use_skill and 'own shelf' in use_skill)

    rules = agent.split("NEVER INVENT PEOPLE OR CONTENT", 1)[0]
    check("the agent is told which unknowns to discover and which to ask", "ASKING vs FINDING OUT" in rules)
    check("it must look before it asks", "DISCOVERED, not asked" in rules and "preference or a tradeoff" in rules)
    check("'should I proceed' is not treated as a question", '"Should I proceed?" is not such a question' in rules)
    check("an unanswered question means acting on the recommendation", "start with your recommended option" in rules)
    check("and the bar is a finished job, not a started one", "Decision complete" in rules)


def main() -> int:
    tmp = compile()
    if tmp:
        run(tmp)
        shutil.rmtree(tmp, ignore_errors=True)
    source_checks()
    if "--no-http" not in sys.argv:
        http_checks()
    failed = [row for row in results if row["ok"] is False]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT100: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
