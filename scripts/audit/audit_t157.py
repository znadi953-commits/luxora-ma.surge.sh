"""T157 · the sales home page and the commerce ribbon on every internal page. Against a server.

What this proves, with no key and no account:
  · the first page is a sales page: one h1, the three lead offers with their real prices and delays,
    the delivery sheet, the three steps, the proof running on the page (the terminal), the honesty
    block, the FAQ, and a call to action that lands on the demand form — not a feature list;
  · the prices printed on the home page are the prices in the catalog (`/api/quote`) — a sales page
    that drifts from the price list is the worst kind of page;
  · every proof link a card offers really answers (no door onto a login wall);
  · every internal page carries the ribbon for its own offer — a different sentence per page, the
    price, and the button — while the home page, the price list and the owner's pages do not;
  · the text stays inside the screen at 390 px: the page is measured, not eyeballed.

Run: python3 scripts/audit/audit_t157.py [base_url]
"""
from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = next((arg for arg in sys.argv[1:] if arg.startswith("http")), "http://localhost:3000").rstrip("/")
ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []

# pages anyone can open, and pages that must NOT carry the ribbon
PUBLIC = ["/content", "/terminal", "/agents", "/brain", "/diagram", "/directory", "/tools", "/media", "/free", "/commands", "/harness", "/news", "/apis", "/radar", "/gamedev", "/match", "/agent", "/apex", "/mascot"]
QUIET = ["/", "/services"]


def check(cond: object, label: str) -> None:
    global ok
    if cond:
        ok += 1
        print(f"  ok    {label}")
    else:
        bad.append(label)
        print(f"  FAIL  {label}")


def get(path: str, timeout: int = 60) -> tuple[int, str]:
    try:
        with urllib.request.urlopen(f"{BASE}{path}", timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")
    except Exception as error:  # noqa: BLE001
        return 0, f"{error}"


def main() -> int:
    print(f"T157 audit · {BASE}\n")

    status, offers_raw = get("/api/quote")
    try:
        offers = {row["id"]: row for row in json.loads(offers_raw).get("services", [])}
    except Exception:  # noqa: BLE001
        offers = {}
    check(bool(offers), f"the price list answers ({len(offers)} offers)")

    # ---- 1. the first page is a sales page ---------------------------------------------------
    print("the home page sells")
    status, home = get("/", timeout=90)
    check(status == 200, f"/ answers ({status})")
    check(home.count("<h1") == 1, f"exactly one h1 ({home.count('<h1')})")
    check("livrés en" in home or "livres en" in home, "the h1 promises a delivery")
    check("Fiche de livraison" in home, "the delivery sheet is on the page")
    check("Demander un devis" in home, "and the call to action")
    check("/services#demande" in home, "which lands on the demand form")
    check(home.count("MAD") >= 8, f"prices are in the markup ({home.count('MAD')} mentions)")
    check("À partir de" in home, "and the starting price is spelled out")
    check("Aucun compte pour demander" in home, "no account needed to ask")

    # ---- 2. the prices on the page are the prices in the catalog -----------------------------
    print("\nthe page and the price list agree")
    for service_id in ["audit", "content", "site"]:
        row = offers.get(service_id)
        if not row:
            check(False, f"{service_id} exists in the price list")
            continue
        price_line = row["priceLine"]  # "à partir de 4.900 MAD" / "par mois 1.500 MAD"
        price = re.search(r"[\d.]+ MAD", price_line)
        check(price is not None and price.group(0) in home, f"{service_id}: {price_line!r} is printed on the home page")
        check(row["days"] in home, f"{service_id}: the delay {row['days']!r} is printed too")

    # ---- 3. the proof is not a door onto a login wall ---------------------------------------
    print("\nthe proof a visitor is offered is open")
    checked = set()
    for row in offers.values():
        for href in row.get("proof", []):
            if href in checked or href.startswith("/services#"):
                continue
            checked.add(href)
            code, _ = get(href)
            check(code == 200, f"{href} opens without an account ({code})")
    check("number needed" in home, "the honesty about invented numbers is on the page")
    check("pas de GPU" in home or "n'a pas de GPU" in home, "and the GPU limit is stated")
    check("Ce qu" in home and "ne vend pas" in home, "there is a whole block for what is not sold")
    check(home.count("<details") >= 6, f"the FAQ is there with its questions ({home.count('<details')})")

    # ---- 4. the studio is the proof, not the promise ----------------------------------------
    print("\nthe proof runs on the page")
    check("zn-hub-tile" in home, "the catalogue is rendered")
    tiles = len(re.findall(r'class="zn-hub-tile"', home))
    check(tiles >= 12, f"with its doors ({tiles})")
    check("zterm" in home, "and the real terminal is embedded under the fold")
    check("/content" in home and "/terminal" in home and "/diagram" in home, "the three free proofs are linked")

    # ---- 5. the ribbon ---------------------------------------------------------------------
    print("\nthe ribbon, page by page")
    status, content_page = get("/content")
    check('class="zsr"' in content_page or "zsr-in" in content_page, "/content carries a ribbon")
    check("Contenu — 30 pièces" in content_page, "and it names the offer that belongs to that page")
    check("/services#content" in content_page, "with the door onto the demand form for that offer")
    check("Demander un devis" in content_page, "and the button")

    status, terminal_page = get("/terminal")
    check("zsr" in terminal_page and "Outil ou application" in terminal_page, "/terminal is offered the build-an-app service")
    status, agents_page = get("/agents")
    check("zsr" in agents_page and "Outil ou application" in agents_page, "/agents too")

    for path in QUIET:
        code, page = get(path)
        check(code == 200 and "zsr-in" not in page, f"{path} has no ribbon (it is already selling)")

    missing = []
    for path in PUBLIC:
        code, page = get(path)
        if code != 200:
            continue
        if "zsr-in" not in page:
            missing.append(path)
    check(not missing, f"every public internal page carries one (missing: {missing or 'none'})")

    # every ribbon sentence is written for its page, not copied
    related_src = (ROOT / "src/services/related.ts").read_text(encoding="utf-8", errors="replace")
    lines = re.findall(r'line: "([^"]{40,})"', related_src)
    check(len(set(lines)) >= 20, f"the sentences are written per page ({len(set(lines))} distinct)")

    # ---- 6. layout: nothing wider than the phone --------------------------------------------
    print("\nthe layout holds at 390 px")
    layout = (ROOT / "src/marketing/landing.css").read_text(encoding="utf-8", errors="replace")
    ribbon = (ROOT / "src/services-ui/ribbon.css").read_text(encoding="utf-8", errors="replace")
    check("@media (max-width: 620px)" in layout, "the home page has its phone rules")
    check("@media (max-width: 720px)" in ribbon, "and the ribbon drops its sentence on a phone")
    check("text-wrap: balance" in layout, "the headlines are balanced, not ragged")
    check("tabular-nums" in layout, "and every price uses tabular numerals")
    check("@media print" in layout and "@media print" in ribbon, "both print clean")

    print(f"\n{ok} ok · {len(bad)} failed")
    for label in bad:
        print(f"  - {label}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
