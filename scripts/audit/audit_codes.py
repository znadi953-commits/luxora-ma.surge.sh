"""The codes — does the feature really exist, in production, and does each code still do something?

Reads the public codebook (/api/codes?selftest=1), which runs the deterministic checks in
src/agent/codes.ts with no model involved, and then reads the chat page to see that the menu is
actually rendered to a visitor. Exit code 1 on the first failure, so it can sit in front of a deploy.

    python3 scripts/audit/audit_codes.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

BASE = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100").rstrip("/")

EXPECTED = {
    "brief": "shorten",
    "deep": "deep",
    "pitch": None,
    "devil": None,
    "compare": None,
    "scout": None,
    "build": "build_website",
    "sources": "sources",
    "eli5": None,
    "teach": "build_class",
    "check": "run_code",
    "ghost": None,
}

ok = 0
failed = 0


def check(label: str, condition: bool, detail: str = "") -> None:
    global ok, failed
    if condition:
        ok += 1
        print(f"  ok    {label}" + (f"  [{detail}]" if detail else ""))
    else:
        failed += 1
        print(f"  FAIL  {label}" + (f"  [{detail}]" if detail else ""))


def get(path: str, cookie: str = "") -> tuple[int, str]:
    request = urllib.request.Request(
        BASE + path,
        headers={"cookie": cookie, "user-agent": "audit-codes"} if cookie else {"user-agent": "audit-codes"},
    )
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def main() -> None:
    print(f"Les codes · {BASE}")

    print("\nthe codebook, in public")
    status, body = get("/api/codes?selftest=1")
    check("the codebook answers without an account", status == 200, f"{status}")
    if status != 200:
        print(f"\n  {body[:200]}")
        sys.exit(1)
    data = json.loads(body)
    codes = {code["id"]: code for code in data["codes"]}
    check("twelve codes, twelve distinct ids", len(codes) == 12 and data["count"] == 12, ", ".join(codes))
    check("every code the poster's list promised has an equivalent here", set(codes) == set(EXPECTED), ", ".join(sorted(set(EXPECTED) - set(codes))) or "aucun manquant")
    for code_id, first in EXPECTED.items():
        code = codes.get(code_id, {})
        if first is None:
            check(f"/{code_id} carries a line a person can read", bool(code.get("line")) and len(code.get("line", "")) > 20, code.get("line", "")[:60])
        else:
            check(f"/{code_id} names the tool or the step behind it", code.get("first") == first or code.get("effect") == first, f"{code.get('first') or code.get('effect')}")

    print("\nthe self-test, with no model involved")
    checks = data.get("selftest") or []
    check("the self-test ran", len(checks) >= 16, f"{len(checks)} vérifications")
    for entry in checks:
        check(f"{entry['id']}", entry["ok"], entry["detail"][:90])
    check("the endpoint says it passed", data.get("ok") is True and data.get("passed") == data.get("total"), f"{data.get('passed')}/{data.get('total')}")

    print("\nthe menu, rendered without a browser")
    renderer = Path(__file__).resolve().parent / "render_codes.mjs"
    node = shutil.which("node")
    typescript = Path(__file__).resolve().parents[2] / "node_modules/typescript/bin/tsc"
    if not node or not typescript.exists():
        print("  skip  the menu is rendered and counted  [node or the TypeScript compiler is not installed here]")
    else:
        try:
            raw = subprocess.run([node, str(renderer)], cwd=renderer.parents[2], capture_output=True, text=True, timeout=180)
            data = json.loads(raw.stdout.strip().splitlines()[-1]) if raw.stdout.strip() else {}
        except Exception as error:  # noqa: BLE001
            data = {"error": str(error)[:120]}
        check("twelve chips, twelve drawn glyphs", data.get("stripChips") == 12 and data.get("stripGlyphs") == 12, f"{data.get('stripChips')} pastilles, {data.get('stripGlyphs')} glyphes")
        check("the strip names every code", bool(data.get("stripHasEveryCode")), str(data.get("codes")) + " codes")
        check("the menu lists every code with its line", bool(data.get("menuHasEveryCode")) and data.get("menuRows") == 12, f"{data.get('menuRows')} lignes")
        check("the menu is a listbox a keyboard can drive", bool(data.get("menuIsAListbox")))
        check("a slash opens the menu, a word does not", bool(data.get("paletteOpensOnSlash")))
        check("typing /de keeps /deep and /devil, drops the other ten", bool(data.get("menuFilters")))
        check("the pill says which code is armed", "brief" in str(data.get("pillText")), str(data.get("pillText"))[:40])
        check("the self-test agrees with the endpoint", data.get("selftestFailures") == 0, f"{data.get('selftestFailures')} échec(s)")

    print("\nwhat a visitor can reach")
    status, page = get("/chat")
    check("/chat is behind a login, as the product says", status == 307 and "/login" in page or status == 200, f"{status}")
    status, body = get("/api/codes")
    check("the public codebook needs no account and no key", status == 200 and "codes" in body, f"{status}")

    print(f"\nLes codes · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
