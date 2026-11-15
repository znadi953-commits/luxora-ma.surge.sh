"""T128 audit — the three ideas taken from a general explainer of generative models.

The ask: "chouf had sit wach nakhdo mno chi ti9niyat aloritm ola afkar bach ngaado o nzido ntawro sit".

The article is an explainer (GANs, transformers, diffusion, VAEs), so what travelled is not a model —
it is three engineering decisions those four architectures make visible:

  SAMPLING      the last step is a softmax over the next token, and the caller chooses how to sample
                → one temperature per task instead of one for everything (src/router/sampling.ts)
  DISCRIMINATOR a generator with no critic invents
                → a deterministic checker for the claims a tool can settle (src/agent/claims.ts)
  LATENT SPACE  keep the essentials, drop the rest
                → a context card written by hand, no model call (src/router/compact.ts)

Each check below is one of those three, or the honesty of the wiring.
"""
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


sampling = (ROOT / "src/router/sampling.ts").read_text(encoding="utf-8")
claims = (ROOT / "src/agent/claims.ts").read_text(encoding="utf-8")
compact = (ROOT / "src/router/compact.ts").read_text(encoding="utf-8")
engine = (ROOT / "src/router/engine.ts").read_text(encoding="utf-8")
agent = (ROOT / "src/app/api/agent/route.ts").read_text(encoding="utf-8")
client = (ROOT / "src/app-shell/agent-client.tsx").read_text(encoding="utf-8")
skills = (ROOT / "src/skills/library.ts").read_text(encoding="utf-8")
keywords = (ROOT / "src/mind/keywords.ts").read_text(encoding="utf-8")

# ── 1. sampling ─────────────────────────────────────────────────────────
for profile in ["tool", "repair", "code", "factual", "translate", "long", "creative", "general"]:
    check(f'  {profile}: {{' in sampling, f"the sampling table has a «{profile}» row")
check(sampling.count("why:") >= 8, "every row carries its reason")
check("0.15" in sampling and "0.75" in sampling, "the range really is 0.15 (a tool call) to 0.75 (a slogan)")
check("classifyTask" in sampling and "samplingFor" in sampling, "a task is classified, then sampled")
check('phase === "repair"' in sampling and 'phase === "step"' in sampling, "the phase decides before the task does")
check("topP" in sampling, "top_p travels with the temperature")
check("topP?: number" in engine and "top_p: options.topP" in engine, "the engine forwards top_p to the provider")
check("samplingFor(lastUser.content" in agent, "the agent asks for a sampling per request")
check("stepSampling(answerSampling)" in agent, "a working step is sampled with a ceiling, not frozen at 0.15")
check("Math.min(answer.temperature, 0.35)" in sampling, "the ceiling is 0.35 and it is written down")
check('samplingFor(lastUser.content, "repair")' in agent, "a repair is sampled at 0.05")
check("sampling: samplingNote(turnSampling)" in agent, "the run reports which profile it used")
check("typeof sampling === \"number\"" in agent, "the older numeric call sites still work")

# ── 2. the discriminator ────────────────────────────────────────────────
for kind in ["link", "money", "phone", "email"]:
    check(f'"{kind}"' in claims, f"the checker covers {kind} claims")
check("unsupportedClaims" in claims, "there is one function that decides support")
check("allowedHosts" in claims and "endsWith(`.${allowedHost}`)" in claims, "the site's own links are allowed by host")
check("rest = rest.replace(raw, \" \")" in claims, "a full URL is checked once (no bare-host false positive)")
check("hayDigits" in claims and "hayDigits.includes(key)" in claims, "a phone in the evidence counts however it is written")
check("%" not in re.findall(r"MONEY_RE = /([^/]+)/", claims)[0], "percent is deliberately not a money claim")
check("repairInstruction" in claims, "a miss produces one narrow repair instruction")
check("Do not add new facts" in claims, "the repair is told to add nothing")
check("claimNote" in claims, "a surviving claim is reported, never hidden")
check("verifyClaims" in agent and agent.count("await verifyClaims(") == 2, "both places that answer go through it")
check('send({ type: "claim"' in agent, "the run streams what the checker found")
check("a repair is only a repair if it is still an answer" in agent, "a repair that is not an answer is rejected")
check('said.length < text.length * 0.4' in agent, "a repair that guts the answer is rejected")

# ── 3. the context card ─────────────────────────────────────────────────
check("compactHistory" in compact and "MATTERS" in compact, "history is folded by a rule, not by a model")
check("budget = 26_000" in compact and "messages.length < 6" in compact, "a short chat is never touched")
check("EARLIER IN THIS CONVERSATION" in compact, "the card says what it is, in the model's own words")
check("nothing here is a summary" in compact, "the card states it does not summarise meaning")
check("compactHistory(conversation)" in agent, "the agent folds before assembling the prompt")
check('history: compactNote(compacted)' in agent, "the run reports that it folded")

# ── 4. the idea became knowledge ───────────────────────────────────────
check('id: "sampling-and-claims"' in skills, "the method is a brief in the library, not only code")
check("softmax" in skills and "discriminator" in skills.lower(), "the brief says where the idea comes from")
check('"تاكد"' in keywords and '"ارقام"' in keywords, "the glossary can reach it in Arabic")

# ── 5. nothing regressed in the UI contract ────────────────────────────
check('case "model"' in client, "the client still handles the model event")
check('case "answer"' in client, "the client still handles the answer event")

# ── live ───────────────────────────────────────────────────────────────
BASE = "http://127.0.0.1:3000"
try:
    with urllib.request.urlopen(f"{BASE}/api/brain", timeout=30) as response:
        import json

        stats = json.load(response)["stats"]
    live = True
except Exception:
    live = False

if live:
    check(stats["methods"] >= 49, f"the library picked up the new method ({stats['methods']})")
    check(stats["total"] >= 177, f"the library grew to {stats['total']} documents")
    with urllib.request.urlopen(f"{BASE}/api/brain?q=temperature%20sampling&k=3", timeout=40) as response:
        import json as _json

        hits = _json.load(response)["results"]
    check(hits and hits[0]["id"] == "method:sampling-and-claims", f"the method is findable ({hits[0]['id'] if hits else 'none'})")
    with urllib.request.urlopen(f"{BASE}/harness", timeout=60) as response:
        check(response.status == 200, "/harness still renders")
else:
    print("  (no dev server on :3000 — live checks skipped)")

print(f"\n{ok} checks passed, {len(bad)} failed" + ("" if live else "  [static only]"))
for line in bad:
    print("  FAIL", line)
sys.exit(1 if bad else 0)
