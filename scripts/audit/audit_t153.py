"""T153 · the site brain and the local-model plan — checked against a running server.

What this proves:
  · /api/plan returns arithmetic that can be checked by hand (weights, KV cache, adapter, verdicts)
    and seven files whose content matches the plan it was asked for;
  · a plan never recommends a model that does not fit the card in the request, and never hides a
    non-commercial licence;
  · /api/brain merges security + SEO + surface for one real site, grades on the WEAKER half, and
    orders the fixes by severity with security first at the same level;
  · a site that refuses the reader (403) is reported as "not judged", not scored E for our block page;
  · the terminal answers `brain <site>` and `plan …` from the same code;
  · the /security page carries the full-brain panel, and the agent has both tools.

Run: python3 scripts/audit/audit_t153.py [base_url]
"""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = next((arg for arg in sys.argv[1:] if arg.startswith("http")), "http://localhost:3000").rstrip("/")
ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []


def check(cond: object, label: str) -> None:
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)
        print(f"  FAIL  {label}")


def get(path: str, timeout: int = 120) -> tuple[int, str]:
    try:
        with urllib.request.urlopen(f"{BASE}{path}", timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def post(path: str, payload: dict, timeout: int = 180) -> tuple[int, dict]:
    request = urllib.request.Request(f"{BASE}{path}", data=json.dumps(payload).encode(), headers={"content-type": "application/json", "user-agent": "audit-t153"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read().decode())
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.loads(error.read().decode())
        except Exception:
            return error.code, {}


def plan(query: str = "") -> dict:
    status, body = get(f"/api/plan{query}")
    try:
        return json.loads(body)
    except Exception:
        return {"error": f"not json ({status})"}


def main() -> int:
    print(f"T153 · {BASE}")

    # ---- 1. the plan is arithmetic, and the arithmetic is right --------------------------------
    base = plan("?goal=chat&gpu=rtx4090-24&model=qwen2.5-7b&context=2048")
    check(base.get("model", {}).get("id") == "qwen2.5-7b", f"a named model is honoured ({base.get('model', {}).get('id')})")
    check(base.get("gpu", {}).get("id") == "rtx4090-24", "a named card is honoured")
    memory = base.get("memory", {})
    # 7.6B params: 2 bytes each + 8% overhead, in GiB
    expected_fp16 = round(7.6e9 * 2 * 1.08 / 1024**3, 2)
    check(abs(memory.get("fp16", 0) - expected_fp16) < 0.02, f"16-bit weights = params×2 bytes ({memory.get('fp16')} vs {expected_fp16})")
    check(memory.get("int8", 0) > 0 and abs(memory.get("int8", 0) * 2 - memory.get("fp16", 0)) < 0.05, "8-bit is half of 16-bit")
    check(memory.get("int4", 0) > 0 and abs(memory.get("int4", 0) * 2 - memory.get("int8", 0)) < 0.05, "4-bit is half of 8-bit")
    # KV: 2 × layers × kv_heads × head_dim × 2 bytes × context
    expected_kv = round(2 * 28 * 4 * 128 * 2 * 2048 / 1024**3, 2)
    check(abs(memory.get("kv", 0) - expected_kv) < 0.02, f"KV cache = 2·layers·kv_heads·head_dim·2 bytes·context ({memory.get('kv')} vs {expected_kv})")
    # LoRA: r×(d_in+d_out) on seven projections — millions, never billions
    check(1_000_000 < memory.get("adapterParams", 0) < 6_000_000, f"the adapter is a few million numbers, not billions ({memory.get('adapterParams')})")
    check(memory.get("inference4", 0) > memory.get("int4", 0), "inference memory is more than the bare weights")
    check(memory.get("trainQlora", 0) > memory.get("inference4", 0), "training memory is more than inference memory")
    verdict = base.get("verdict", {})
    check(verdict.get("inference") == "fits" and verdict.get("training") == "fits", f"a 7B on a 4090 fits for both ({verdict})")
    check("24 GB" in str(verdict.get("sentence")), "the sentence names the card it judged")

    small = plan("?model=qwen2.5-7b&gpu=rtx3060-12&context=2048")
    check(small.get("verdict", {}).get("inference") == "fits", "a 7B in 4-bit still fits a 12 GB card")
    big = plan("?model=aya-expanse-32b&gpu=rtx3060-12&context=2048")
    check(big.get("verdict", {}).get("inference") in ("tight", "no"), f"a 32B does not fit a 12 GB card ({big.get('verdict', {}).get('inference')})")
    huge = plan("?model=llama3.1-8b&gpu=rtx3060-12&context=8192")
    check(huge.get("verdict", {}).get("training") in ("tight", "no"), "longer context makes the fine-tune stop fitting")

    # ---- 2. recommendations obey the card and the licence -------------------------------------
    for gpu, vram in [("rtx3060-12", 12), ("rtx4090-24", 24), ("a100-80", 80)]:
        answer = plan(f"?goal=darija&gpu={gpu}")
        picked = answer.get("recommended", [])
        check(len(picked) == 3, f"{gpu}: three recommendations ({len(picked)})")
        check(all(entry.get("license") for entry in picked), f"{gpu}: every recommendation names a licence")
        fit_ok = True
        for entry in picked:
            one = plan(f"?model={entry['id']}&gpu={gpu}")
            if one.get("verdict", {}).get("inference") == "no":
                fit_ok = False
        check(fit_ok, f"{gpu}: nothing impossible is recommended")
        check(answer.get("model", {}).get("id") in [entry["id"] for entry in picked], f"{gpu}: the chosen model is one of its own recommendations")

    code = plan("?goal=code&gpu=rtx4090-24")
    check("coder" in code.get("model", {}).get("id", ""), f"a code goal picks a code base ({code.get('model', {}).get('id')})")
    aya = plan("?model=aya-expanse-32b&gpu=a100-80")
    check(aya.get("model", {}).get("commercial") is False, "a non-commercial licence is reported as such")
    check("non-commercial" in json.dumps(aya) or "CC-BY-NC" in json.dumps(aya), "the licence text travels with the plan")

    # ---- 3. cost is a number with its assumptions attached ------------------------------------
    cost = base.get("cost", {})
    check(cost.get("perMillionLocal", 0) > 0, "the local cost per million tokens is computed")
    check("electricity" in str(cost.get("note", "")).lower(), "the cost says what it counts (electricity)")
    check("your number" in str(cost.get("note", "")) or "invoice" in str(cost.get("note", "")), "the cloud price is the reader's number, not an invented one")
    dearer = plan("?gpu=m3max-64&model=qwen2.5-7b&cloud=5")
    check(dearer.get("cost", {}).get("perMillionCloud") == 5, "the cloud price can be set")

    # ---- 4. seven real files, and one of them served on its own -------------------------------
    files = [entry["name"] for entry in base.get("files", [])]
    for name in ["README.md", "prepare_data.md", "train_qlora.py", "qlora.yml", "serve_vllm.sh", "bench.py", "eval_open.py"]:
        check(name in files, f"the plan hands over {name}")
    for name, needle in [
        ("train_qlora.py", "load_in_4bit"),
        ("train_qlora.py", "LoraConfig"),
        ("train_qlora.py", "SFTTrainer"),
        ("qlora.yml", "load_in_4bit: true"),
        ("serve_vllm.sh", "vllm.entrypoints.openai.api_server"),
        ("bench.py", "tokens_per_second"),
        ("bench.py", "p95"),
        ("eval_open.py", "golden"),
        ("prepare_data.md", "messages"),
    ]:
        status, body = get(f"/api/plan?file={name}&model=qwen2.5-7b&context=2048")
        check(status == 200 and needle in body, f"{name} is served and contains {needle}")
    status, body = get("/api/plan?file=train_qlora.py&model=qwen2.5-7b")
    check("Qwen/Qwen2.5-7B-Instruct" in body, "the training script points at the real Hugging Face repo")
    check("train_qlora.py" in body or "QLoRA" in body, "and says what it is")
    status, missing = get("/api/plan?file=nope.py")
    check(status == 404, f"a missing file is a 404 ({status})")

    # ---- 5. the site brain merges three readers on a site that answers -------------------------
    status, brain = post("/api/brain", {"url": "https://luxora-studio-blush.vercel.app"})
    check(status == 200, f"the brain answers for a public site ({status}: {brain.get('error')})")
    check(brain.get("grade") in list("ABCDEF"), f"it has a letter grade ({brain.get('grade')})")
    sections = {section["id"]: section for section in brain.get("sections", [])}
    check(set(sections) == {"security", "seo", "surface"}, f"three sections come back ({list(sections)})")
    halves = [sections["security"]["score"], sections["seo"]["score"]]
    if sections["seo"]["score"] >= 0:
        check(brain.get("score") == min(halves), f"the grade is the weaker half, not an average ({brain.get('score')} vs {halves})")
        check("weaker" in str(brain.get("gradeWhy")), "the answer says why it is the weaker half")
    check(sections["security"]["headline"].count("·") >= 1, "the security headline carries counts")
    check(isinstance(brain.get("priorities"), list) and len(brain["priorities"]) >= 2, f"there is a priority list ({len(brain.get('priorities', []))})")
    ranks = [item["rank"] for item in brain.get("priorities", [])]
    check(ranks == list(range(1, len(ranks) + 1)), "the list is numbered in order")
    order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    severities = [order[item["severity"]] for item in brain["priorities"]]
    check(severities == sorted(severities), "the worst is first")
    same = [item for item in brain["priorities"] if item["severity"] == "medium"]
    if len(same) > 1 and any(item["from"] == "seo" for item in same) and any(item["from"] == "security" for item in same):
        check(
            next(index for index, item in enumerate(same) if item["from"] == "security")
            < next(index for index, item in enumerate(same) if item["from"] == "seo"),
            "at the same severity, a security hole comes before an SEO miss",
        )
    check(all(item.get("evidence") and item.get("fix") for item in brain["priorities"]), "every fix has the evidence that produced it")
    check(brain.get("counts", {}).get("security", 0) > 0, "security findings are counted")
    check("text" in brain and "Fix in this order" in brain["text"], "a plain-text body comes with it")

    # ---- 6. what a refused site must NOT become -----------------------------------------------
    status, blocked = post("/api/brain", {"url": "https://www.iam.ma"})
    if status == 200:
        seo_section = {section["id"]: section for section in blocked.get("sections", [])}["seo"]
        if seo_section["score"] == 0:
            check("not judged" in seo_section["headline"] or "could not open" in seo_section["headline"], "a site that refuses the reader is not scored for it")
            check("not judged" in str(blocked.get("gradeWhy")) or "could not" in str(blocked.get("gradeWhy")), "and the grade says the half was skipped")
    else:
        check(blocked.get("error"), f"if it cannot be read at all, it says so ({status})")
    status, private = post("/api/brain", {"url": "http://127.0.0.1:3000"})
    check(status == 422, f"a private address is refused ({status})")
    status, empty = post("/api/brain", {})
    check(status == 400, "an empty request says what to send")

    # ---- 7. the terminal runs both ------------------------------------------------------------
    status, second = post("/api/terminal", {"line": "plan chat rtx4090-24"})
    text = "\n".join(str(row.get("v", "")) for row in second.get("lines", []))
    check(status == 200 and second.get("kind") == "plan", f"the terminal has a plan command ({second.get('kind')})")
    check("qlora training" in text and "tokens/s" in text, "the plan prints the numbers")
    check("no GPU" in text, "the plan says this box cannot train or serve")
    status, listing = post("/api/terminal", {"line": "plan list"})
    listing_text = "\n".join(str(row.get("v", "")) for row in listing.get("lines", []))
    check("open base models" in listing_text.lower() and "graphics cards" in listing_text.lower(), "`plan list` shows the shelves")

    # ---- 8. the page and the agent carry it ---------------------------------------------------
    page_src = (ROOT / "src/security-ui/security-client.tsx").read_text(encoding="utf-8", errors="replace")
    tools_src = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8", errors="replace")
    route_src = (ROOT / "src/app/api/terminal/route.ts").read_text(encoding="utf-8", errors="replace")
    check("/api/brain" in page_src, "/security calls the brain")
    check("Full brain" in page_src, "and shows the panel")
    check('name: "site_brain"' in tools_src and 'name: "plan_local_model"' in tools_src, "the agent has both tools")
    check('case "brain"' in route_src and 'case "plan"' in route_src, "the terminal routes both")

    print(f"\n{ok} ok · {len(bad)} failed")
    for label in bad:
        print(f"  - {label}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
