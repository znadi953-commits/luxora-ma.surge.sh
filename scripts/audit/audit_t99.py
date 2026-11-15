#!/usr/bin/env python3
"""T99 audit — the learning loop: a procedure from a real run, improved by the next one.

Taken from Hermes Agent's own description of what it does ("creates skills from experience,
improves them during use, searches its own past conversations") and written in our own code. What
this checks, in the order the loop runs:

  1. the pure parts — the key that makes one skill of two descriptions, what is worth saving, the
     ranking against a question, the block the agent is given, the scoring of a past run, the nudge;
  2. the database round trip, on the project's own Neon dev schema, through the compiled module:
     learn → matched by a question → a use counted → improved (worked) → improved (failed) →
     retired → no longer handed over; and never across accounts;
  3. the wiring, read from source: the table, the two tools, the injection on every run, the one
     nudge, the API the owner controls.

Run: python3 scripts/audit/audit_t99.py
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t99-audit.json"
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
const learn = require("./skills/learn.js");
const runsLib = require("./agent/runs.js");

let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

const skill = (title, extra = {}) => ({
  id: "sk_" + title.slice(0, 5).replace(/\W/g, ""), title, use_when: "", steps: "1. one\n2. two", traps: "",
  tags: [], uses: 0, wins: 0, version: 1, source: "run", status: "active",
  created_at: "2026-10-28T00:00:00Z", updated_at: "2026-10-28T00:00:00Z", ...extra,
});

(async () => {
  /* ── 1. the key: one procedure, one skill ── */
  say(learn.skillKey("Build a price list", "1. ask costs\n2. mark up") === learn.skillKey("build a PRICE list", "1. ask costs 2. mark up"), "the same procedure described twice is one skill");
  say(learn.skillKey("Build a price list", "1. ask costs") !== learn.skillKey("Build a price list", "1. skip the costs"), "a different procedure is a different skill");

  /* ── 2. what is worth saving ── */
  say(!learn.usableSkill({ title: "ab", steps: "1. one long enough step here\n2. another" }).ok, "a name too short is refused");
  say(!learn.usableSkill({ title: "Make a clip", steps: "just do it" }).ok, "a one-line summary is refused — a skill is steps");
  say(learn.usableSkill({ title: "Make a clip", steps: "1. open the studio\n2. press the GPU-free button" }).ok, "two real steps are accepted");

  /* ── 3. cleaning: numbered, no bullets, no blank lines ── */
  const clean = learn.cleanSkill({ title: "  Make   a clip ", steps: "- open the studio\n\n* press the button\n3) download it" });
  say(clean.title === "Make a clip", "the name is tidied", clean.title);
  say(clean.steps === "1. open the studio\n2. press the button\n3. download it", "the steps are one numbered list", JSON.stringify(clean.steps));

  /* ── 4. ranking against a question ── */
  const ranked = learn.rankLearned(
    [
      skill("Build a shop price list", { use_when: "when a shop asks for atmana / price list" }),
      skill("Make a clip without the GPU", { use_when: "when the free GPU is spent and a video is wanted" }),
      skill("Refund a duplicate payment", { use_when: "when a customer paid twice" }),
    ],
    "bghit lista dyal atmana dyal 7anout dyali",
    3,
  );
  say(ranked.length >= 1 && ranked[0].skill.title === "Build a shop price list", "the skill that fits the question comes first", ranked.map((r) => r.skill.title).join(" · "));
  say(!ranked.some((row) => row.skill.title === "Refund a duplicate payment"), "an unrelated skill is not handed over");

  /* experience counts, but only among relevant skills */
  const withRecord = learn.rankLearned(
    [skill("Build a shop price list", { wins: 5, uses: 5 }), skill("Build a shop price list v2", { wins: 0, uses: 1 })],
    "price list for a shop",
    2,
  );
  say(withRecord[0].skill.wins === 5, "a skill that has worked ranks above one that has not", String(withRecord[0].skill.wins));
  const irrelevant = learn.rankLearned([skill("Refund a duplicate payment", { wins: 9, uses: 9 })], "price list for a shop", 3);
  say(irrelevant.length === 0, "but a good record never drags in a skill the question is not about");

  /* retired skills are out */
  say(learn.rankLearned([skill("Build a shop price list", { status: "retired" })], "price list for a shop", 3).length === 0, "a retired skill is not handed over");

  /* ── 5. the block the agent is given ── */
  const block = learn.formatLearned([{ skill: skill("Build a shop price list", { use_when: "atmana", steps: "1. ask costs\n2. mark up", traps: "do not invent products", uses: 4, wins: 3 }) }], 3);
  say(/SKILLS YOU LEARNED IN EARLIER RUNS/.test(block), "the block announces itself");
  say(/worked 3\/4 times/.test(block), "and carries the record, so a weak skill shows", block.split("\n")[0]);
  say(/traps: do not invent products/.test(block), "with its trap");
  say(/instead of working it out again/.test(block), "and the reason it is there");
  say(learn.formatLearned([], 3) === "", "nothing to hand over means no block at all");

  /* ── 6. its own past runs ── */
  const score = learn.scoreRun({ prompt: "build a price list for the shop", answer: "here it is", tools: ["build_website"] }, "price list shop");
  say(score >= 3, "a past run about the same thing scores", String(score));
  say(learn.scoreRun({ prompt: "weather in Casablanca", answer: "sunny", tools: ["web_search"] }, "price list shop") === 0, "an unrelated run scores nothing");
  say(learn.scoreRun({ prompt: "price list shop", answer: "", tools: [], verdict: "good" }, "price list shop") > learn.scoreRun({ prompt: "price list shop", answer: "", tools: [], verdict: "wrong" }, "price list shop"), "a run the owner called good outranks one called wrong");
  const runs = learn.formatRuns([{ id: "r1", prompt: "build a price list", answer: "done, 35% markup", tools: ["build_website", "publish"], ms: 1000, verdict: "good", created_at: "2026-10-27T00:00:00Z", score: 3 }]);
  say(/tools, in order: build_website → publish/.test(runs), "the tool chain is what is reported, not prose", runs.split("\n")[1]);
  say(/said this one was right/.test(runs), "and the owner's verdict travels with it");

  /* ── 7. the nudge, only when it is true ── */
  say(/call learn_skill ONCE/.test(learn.learningNudge({ steps: 4, matched: 0 })), "a long job earns the nudge to write the method down");
  say(learn.learningNudge({ steps: 1, matched: 0 }) === "", "a one-step job does not");
  say(/improve_skill/.test(learn.learningNudge({ steps: 1, matched: 2 })), "a handed-over skill earns the nudge to judge it");

  /* ── 8. the database round trip ── */
  const user = "u_t99_" + Date.now().toString(36);
  const other = "u_t99_other_" + Date.now().toString(36);
  try {
    const made = await learn.learnSkill({
      userId: user,
      title: "Build a shop price list",
      useWhen: "when a shop owner asks for atmana / a price list",
      steps: "ask the products and their cost price\nmark cost up by 35% and round to the dirham\nexport a table for WhatsApp",
      traps: "do not invent products",
      tags: ["shop", "pricing"],
    });
    say(Boolean(made.skill) && made.skill.version === 1, "a procedure is saved as v1", made.skill && made.skill.title);

    const again = await learn.learnSkill({ userId: user, title: "build a shop price list", steps: "ask the products and their cost price\nmark cost up by 35% and round to the dirham\nexport a table for WhatsApp" });
    say(again.existed === true && again.skill.id === made.skill.id, "writing it again does not duplicate it");

    const matched = await learn.matchLearned(user, "kifach ndir lista dyal atmana dyal 7anout?", 3);
    say(matched.length === 1 && matched[0].skill.title === "Build a shop price list", "a later run of the same kind finds it", matched.map((m) => m.skill.title).join(" · "));

    await learn.recordUse(user, matched.map((row) => row.skill.id));
    let shelf = await learn.listLearned(user);
    say(shelf[0].uses === 1 && shelf[0].wins === 0, "being handed over counts as a use, not as a win", `${shelf[0].wins}/${shelf[0].uses}`);

    const improved = await learn.improveSkill({ userId: user, idOrTitle: made.skill.id, lesson: "ask for the shop's best sellers first, the list lands better", worked: true });
    say(improved.version === 2 && improved.wins === 1, "what worked becomes v2 and a win", `v${improved.version} ${improved.wins}/${improved.uses}`);
    say(improved.steps.includes("best sellers"), "and the lesson is appended to the steps");

    const failed = await learn.improveSkill({ userId: user, idOrTitle: "Build a shop price list", lesson: "rounding to the dirham annoyed a shop that sells by 5 dirhams", worked: false });
    say(/5 dirhams/.test(failed.traps) && failed.wins === 1, "what failed becomes a trap, not a step", failed.traps);
    say(failed.version === 3, "and the version moves either way");

    const theirs = await learn.listLearned(other);
    say(theirs.length === 0, "another account sees none of it");

    const retired = await learn.retireSkill(user, made.skill.id);
    say(retired.status === "retired", "retiring keeps the skill, it just stops handing it over");
    const after = await learn.matchLearned(user, "kifach ndir lista dyal atmana dyal 7anout?", 3);
    say(after.length === 0, "and it is no longer handed over");
    say((await learn.listLearned(user)).length === 1, "while staying on the shelf to be read", String((await learn.listLearned(user)).length));

    /* the human signal: a verdict on a run moves the record of the skills that were in it */
    const judged = await learn.learnSkill({
      userId: user,
      title: "Draft a client follow-up message",
      use_when: "when a client has not answered for a week",
      steps: "open with their name and the last thing we agreed\nask one question only\nend with a time you will call",
    });
    await learn.recordUse(user, [judged.skill.id]);
    await runsLib.recordRun({
      userId: user,
      prompt: "ktb liya message dyal mtaba3a l wa7ed client",
      answer: "here is the message",
      steps: [{ tool: "build_website", label: "", detail: "", ok: true, summary: "" }],
      ms: 1200,
      skills: [judged.skill.id],
    });
    const mine = await runsLib.listRuns(user, 5);
    const target = mine.find((run) => run.prompt.includes("mtaba3a"));
    say(Boolean(target), "the run remembers which skills were in front of it");
    const afterVerdict = await runsLib.setVerdict(user, target.id, "wrong", "the message was too long for WhatsApp");
    say(Boolean(afterVerdict) && afterVerdict.verdict === "wrong", "the owner's verdict is saved");
    let row = (await learn.listLearned(user)).find((entry) => entry.id === judged.skill.id);
    say(/too long for WhatsApp/.test(row.traps), "and a wrong verdict lands in that skill's traps", row.traps);
    say(row.wins === 0 && row.version === 2, "without counting as a win, but the version moved", `v${row.version} ${row.wins}/${row.uses}`);

    await runsLib.setVerdict(user, target.id, "good", "short and it got an answer");
    row = (await learn.listLearned(user)).find((entry) => entry.id === judged.skill.id);
    say(row.wins === 1 && /short and it got an answer/.test(row.steps), "a good verdict counts a win and appends the lesson to the steps", row.steps.split("\n").pop());
  } catch (error) {
    say(false, "the database round trip ran", String((error && error.message) || error).slice(0, 200));
  } finally {
    for (const who of [user, other]) {
      try {
        const rows = await learn.listLearned(who);
        for (const row of rows) await learn.retireSkill(who, row.id);
      } catch {}
    }
  }

  console.log(`TOTAL ${pass} ${fail}`);
})();
"""


def compile() -> Path | None:
    tmp = Path(tempfile.mkdtemp())
    config = ROOT / "tsconfig.t99.json"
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
                "files": ["src/skills/learn.ts", "src/agent/runs.ts", "src/db/index.ts"],
                "include": [],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    try:
        proc = subprocess.run([str(ROOT / "node_modules/.bin/tsc"), "-p", str(config)], capture_output=True, text=True, timeout=300, cwd=str(ROOT))
    finally:
        config.unlink(missing_ok=True)
    if proc.returncode != 0:
        check("the learning module compiles", False, (proc.stdout + proc.stderr)[:400])
        return None
    check("the learning module compiles", True)
    for path in tmp.rglob("*.js"):
        text = path.read_text(encoding="utf-8")
        text = text.replace('require("@/db")', 'require("' + str(tmp / "db" / "index.js") + '")')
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
        check("the learning loop ran to the end", False, (proc.stderr or proc.stdout)[-300:])


def source_checks() -> None:
    learn = (ROOT / "src/skills/learn.ts").read_text(encoding="utf-8")
    tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
    route = (ROOT / "src/app/api/agent/route.ts").read_text(encoding="utf-8")
    api = (ROOT / "src/app/api/mind/route.ts").read_text(encoding="utf-8")
    db = (ROOT / "src/db/index.ts").read_text(encoding="utf-8")

    check("the migration creates the learned-skills table with a record", 't("learned_skills")' in db and "learned_skills_key" in db)
    check("a skill carries its record: uses, wins, version", "uses int not null default 0" in db and "wins int not null default 0" in db and "version int not null default 1" in db)
    check("the agent has a tool to write a procedure down", 'name: "learn_skill"' in tools)
    check("and one to improve it after use", 'action === "improve"' in tools and "improveSkill(" in tools)
    check("and one to search its own past runs", 'name: "recall_runs"' in tools and "recallRuns(" in tools)
    check("every run is handed the skills that fit the question", "matchLearned(accountId" in route and "learnedBlock" in route)
    check("and the hand-over is counted as a use", "recordUse(accountId" in route)
    check("the nudge is sent once, only when true", "learningNudge({ steps: step" in route and "learningTold" in route)
    check(
        "the owner's verdict on a run moves the skills that were in it",
        "improveSkill({ userId, idOrTitle: skillId, lesson, worked: verdict === \"good\" })" in (ROOT / "src/agent/runs.ts").read_text(encoding="utf-8"),
    )
    check("and which skills those were is recorded with the run", "skills: learned.map((row) => row.skill.id)" in route)
    check("the owner has hands on the shelf", 'action === "skill-create"' in api and 'action === "skill-retire"' in api)
    code = learn.split("*/", 1)[1]
    check(
        "a learned skill writes to its own table, not to the owner's rules or documents",
        't("learned_skills")' in code and 't("mind_rules")' not in code and 't("mind_notes")' not in code,
    )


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
    print(f"\nT99: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
