#!/usr/bin/env python3
"""T98 audit — standing rules: what the owner corrected, kept, and applied to every run.

Borrowed (and rewritten in our own code) from two projects on the trending-Go list:
  · Beacon / Engram — a correction becomes reusable knowledge instead of being lost with the session,
    and nothing becomes knowledge without a human saying yes.
  · gh-aw — the model never writes the rulebook: it proposes, and a narrow validated write on the
    owner's own session applies it.

This checks three layers:
  1. the pure rules (cleanup, dedupe key, ranking, the block the agent is given) — real assertions,
     no network;
  2. the database round trip against the project's own Neon database, in the `dev` schema, using
     the compiled module itself: propose → it is NOT in force → approve → it IS → retire → it is not;
  3. the site's wiring, read from source: the tool exists, the run injects active rules, the API
     lets only the signed-in owner approve, and the migration creates the table.

Run: python3 scripts/audit/audit_t98.py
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
REPORT = "/home/user/reports/t98-audit.json"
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
const rules = require("./mind/rules.js");

let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

const row = (text, status = "active", extra = {}) => ({
  id: "r_" + text.slice(0, 6).replace(/\W/g, ""), text, kind: "style", status,
  source: "chat", created_at: "2026-10-28T00:00:00Z", approved_at: status === "active" ? "2026-10-28T00:00:00Z" : null, ...extra,
});

(async () => {
  /* 1. cleanup: the openers go, the order stays */
  say(rules.cleanRule("from now on, always answer me in Darija") === "always answer me in Darija", "the opener is cut off, the rule stays", rules.cleanRule("from now on, always answer me in Darija"));
  say(rules.cleanRule("Please remember: never put a logo on my pictures") === "never put a logo on my pictures", "and 'please remember' with it", rules.cleanRule("Please remember: never put a logo on my pictures"));
  say(rules.cleanRule("mn daba, dima b darija") === "dima b darija", "the Darija opener too", rules.cleanRule("mn daba, dima b darija"));
  say(!rules.cleanRule('"  never   call it a pen test  "').includes('"'), "quotes and double spaces do not survive", rules.cleanRule('"  never   call it a pen test  "'));
  say(rules.cleanRule("x".repeat(400)).length <= 240, "a rule that rambles is capped, not stored whole");

  /* 2. the same rule in different words is one rule */
  say(rules.ruleKey("Always answer in Darija") === rules.ruleKey("always   answer in darija!"), "case, spacing and punctuation do not make a second rule");
  say(rules.ruleKey("Always answer in Darija") !== rules.ruleKey("Always answer in English"), "a different rule is still different");

  /* 3. a question or a fragment is not a rule */
  say(!rules.isUsableRule("why is the sky blue?"), "a question is refused");
  say(!rules.isUsableRule("darija"), "one word is refused");
  say(rules.isUsableRule("always answer in Darija"), "an order is accepted");

  /* 4. what the agent is given: confirmed rules are orders, proposals are questions */
  const block = rules.formatRules([row("always answer in Darija"), row("never a logo on my pictures", "proposed"), row("old thing", "retired")], 12);
  say(/STANDING RULES THIS OWNER CONFIRMED/.test(block) && /always answer in Darija/.test(block), "the confirmed rule reaches the agent");
  say(/HAVE NOT CONFIRMED/.test(block) && /never a logo/.test(block), "the proposal is shown as a question, not as an order");
  say(!/old thing/.test(block), "a retired rule is not injected");
  say(/outrank your defaults/.test(block), "and the agent is told they beat its own habits");

  /* 5. ranking: confirmed first, newest first */
  const ranked = rules.rankRules([
    row("older active", "active", { approved_at: "2026-10-01T00:00:00Z" }),
    row("newer active", "active", { approved_at: "2026-10-27T00:00:00Z" }),
    row("a proposal", "proposed"),
  ], 12);
  say(ranked[0].text === "newer active" && ranked[1].text === "older active" && ranked[2].text === "a proposal", "confirmed before proposed, newest first", ranked.map((r) => r.text).join(" · "));

  /* 6. the receipt tells the person the truth about what is in force */
  say(/not in force until you confirm/.test(rules.ruleReceipt(row("never a logo", "proposed"), false)), "a proposal says it is not in force");
  say(/goes into every later run/.test(rules.ruleReceipt(row("always darija", "active"), false)), "a confirmed rule says it applies everywhere");
  say(/already saved/.test(rules.ruleReceipt(row("always darija"), true)), "a repeat is reported as known, not as new");

  /* 7. a plain yes is recognised, a sentence that also asks for something is not */
  for (const yes of ["yes", "Wakha", "khliha!", "sir", "OK.", "oui", "نعم"]) {
    say(rules.isPlainYes(yes), `"${yes}" counts as agreement`, yes);
  }
  for (const no of ["yes but make it shorter", "wakha, w zid liya tswira", "chno kayn?", ""]) {
    say(!rules.isPlainYes(no), `"${no}" does not`, no);
  }

  /* 8. kind is a label only */
  say(rules.guessKind("never put a logo") === "constraint", "a prohibition is a constraint");
  say(rules.guessKind("answer in short sentences") === "style", "a way of writing is style");

  /* 9. the database round trip — the real table, the real module */
  const user = "u_t98_" + Date.now().toString(36);
  try {
    const made = await rules.proposeRule({ userId: user, text: "from now on, always answer me in Darija" });
    say(Boolean(made.rule) && made.rule.status === "proposed", "a proposal is saved as proposed, not as law", made.rule && made.rule.text);
    let live = await rules.activeRules(user);
    say(live.length === 0, "and it is NOT in force yet", String(live.length));

    const again = await rules.proposeRule({ userId: user, text: "always answer me in Darija!" });
    say(again.existed === true && again.rule.id === made.rule.id, "the same rule in other words does not duplicate", again.rule && again.rule.id);

    const approved = await rules.approveRule(user, made.rule.id);
    say(Boolean(approved) && approved.status === "active", "the owner's yes makes it active", approved && approved.status);
    live = await rules.activeRules(user);
    say(live.length === 1 && /Darija/.test(live[0].text), "and it is now fetched for every run", live.map((r) => r.text).join(" · "));

    const blockNow = rules.formatRules(await rules.listRules(user));
    say(/STANDING RULES THIS OWNER CONFIRMED/.test(blockNow) && /Darija/.test(blockNow), "the run gets it as an order", blockNow.split("\n")[1]);

    const retired = await rules.retireRule(user, made.rule.id);
    say(Boolean(retired) && retired.status === "retired", "retiring keeps the row", retired && retired.status);
    live = await rules.activeRules(user);
    say(live.length === 0, "and it stops being applied");

    const back = await rules.proposeRule({ userId: user, text: "always answer me in Darija" });
    say(back.rule.status === "proposed" && back.existed === true, "saying it again brings it back as a proposal, not as law", back.rule && back.rule.status);

    const scoped = await rules.activeRules("u_t98_someone_else");
    say(scoped.length === 0, "another account sees nothing of it");

    /* a bare yes answers one waiting proposal — never two */
    await rules.forgetAll(user);
    await rules.proposeRule({ userId: user, text: "always sign with Zin" });
    const one = await rules.soleProposal(user);
    say(Boolean(one) && one.text.length > 0, "with one proposal waiting, a yes knows what it means", one && one.text);
    await rules.proposeRule({ userId: user, text: "never price in dollars" });
    const two = await rules.soleProposal(user);
    say(two === null, "with two waiting, a bare yes means nothing — so nothing is applied");
  } catch (error) {
    say(false, "the database round trip ran", String(error && error.message || error).slice(0, 200));
  } finally {
    try { await rules.forgetAll(user); } catch {}
  }

  console.log(`TOTAL ${pass} ${fail}`);
})();
"""


def compile() -> Path | None:
    """Compile the two modules with the project's own path aliases, then rewrite the alias in the
    emitted JS so plain node can require it."""
    tmp = Path(tempfile.mkdtemp())
    config = ROOT / "tsconfig.t98.json"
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
                "files": ["src/mind/rules.ts", "src/db/index.ts"],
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
        check("the rules module compiles", False, (proc.stdout + proc.stderr)[:400])
        return None
    check("the rules module compiles", True)
    for path in tmp.rglob("*.js"):
        text = path.read_text(encoding="utf-8")
        text = text.replace('require("@/db")', 'require("' + str(tmp / "db" / "index.js") + '")')
        path.write_text(text, encoding="utf-8")
    (tmp / "run.cjs").write_text(NODE, encoding="utf-8")
    return tmp


def run(tmp: Path) -> None:
    environment = {**os.environ, **env(), "NODE_PATH": str(ROOT / "node_modules")}
    proc = subprocess.run(
        ["node", str(tmp / "run.cjs")],
        capture_output=True,
        text=True,
        timeout=240,
        cwd=str(tmp),
        env=environment,
    )
    for line in proc.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[-1].rstrip("]") if "  [" in line else "")
    if proc.returncode != 0:
        check("the rules ran to the end", False, (proc.stderr or proc.stdout)[-300:])


def source_checks() -> None:
    rules = (ROOT / "src/mind/rules.ts").read_text(encoding="utf-8")
    tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
    route = (ROOT / "src/app/api/agent/route.ts").read_text(encoding="utf-8")
    api = (ROOT / "src/app/api/mind/route.ts").read_text(encoding="utf-8")
    db = (ROOT / "src/db/index.ts").read_text(encoding="utf-8")

    check("the migration creates the rules table with a dedupe key", 't("mind_rules")' in db and "mind_rules_key" in db)
    check("the agent has a tool for rules", 'name: "rule"' in tools)
    check("the tool can propose, confirm, list and retire", all(word in tools for word in ['action === "confirm"', 'action === "retire"', "listRules(", "proposeRule("]))
    check("every run injects the confirmed rules", "activeRules(accountId" in route and "formatRules(" in route)
    check("and tells the agent a rule beats its own habits", "outrank your defaults" in rules and "Never break a rule silently" in route)
    check("only the signed-in owner can approve a rule", 'action === "rule-approve"' in api and "requireUser(request)" in api)
    check("a plain yes confirms the single waiting rule in code, not in the model", "isPlainYes(lastUser.content)" in route and "soleProposal(" in route)
    check("retiring needs a name, so the wrong rule cannot be retired by accident", "Say which rule to retire" in api)
    check("the model itself can only propose", "proposeRule(" in rules and "status = 'active', approved_at = now()" in rules)
    check("a retired rule is kept, not deleted", "status = 'retired'" in rules and "delete from ${t(\"mind_rules\")} where user_id = $1 and status = 'proposed'" in rules)
    check("rules are per account, never shared", "where user_id = $1" in rules)
    check("the list endpoint returns the rules with the notes", "rules: await listRules(user.id)" in api)


def main() -> int:
    tmp = compile()
    if tmp:
        run(tmp)
        shutil.rmtree(tmp, ignore_errors=True)
    source_checks()
    failed = [row for row in results if row["ok"] is False]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT98: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
