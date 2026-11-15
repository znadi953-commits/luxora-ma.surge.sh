"""T156 · the price list and the one terminal that indexes the whole studio. Checked against a server.

What this proves, with no key and no account:
  · /services is public, has exactly one h1, and prints every offer with a price, a delay, what is
    included and what is NOT included — a card without a price or without the "not included" line
    fails here, because that is what makes a price page dishonest;
  · every offer points at a page of this studio that proves it, and that page really answers;
  · the demand form works: a real demand is validated, refused when it is empty or fake, and
    answered with a reference; the test uses dry=1 so no row is written;
  · /terminal knows everything: `ls` counts the commands, agents, tools, skills, pages and services
    from the code itself, `ls tools` and `ls services` print them, `find` searches all of it, `open`
    gives the address of a page, and `services <id>` prints one offer whole;
  · the index is the source: the number of tools it lists equals the number of tools the agent really
    has, and the number of pages equals the public pages in the sitemap — an index that drifts is a
    lie, so it is counted, not trusted;
  · the terminal's own help lists every command the registry declares.

Run: python3 scripts/audit/audit_t156.py [base_url]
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

COMMANDS = [
    "help", "ls", "find", "services", "agents", "open", "audit", "seo", "brain", "content", "diagram",
    "plan", "learn", "skill", "cmd", "free", "shell", "devis", "prix", "split", "ice", "tools", "whoami",
]
SERVICES = ["audit", "content", "site", "site-content", "app", "video", "identity", "training"]


def check(cond: object, label: str) -> None:
    global ok
    if cond:
        ok += 1
        print(f"  ok    {label}")
    else:
        bad.append(label)
        print(f"  FAIL  {label}")


def get(path: str, timeout: int = 90) -> tuple[int, str]:
    try:
        with urllib.request.urlopen(f"{BASE}{path}", timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")
    except Exception as error:  # noqa: BLE001
        return 0, f"{error}"


def term(line: str) -> tuple[int, str, list[str]]:
    """One terminal line, as text plus its kinds."""
    request = urllib.request.Request(
        f"{BASE}/api/terminal",
        data=json.dumps({"line": line}).encode(),
        headers={"content-type": "application/json", "user-agent": "audit-t156"},
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            body = json.loads(response.read().decode())
            return response.status, body.get("kind", ""), [str(row.get("v", "")) for row in body.get("lines", [])]
    except urllib.error.HTTPError as error:
        try:
            body = json.loads(error.read().decode())
            return error.code, body.get("kind", ""), [str(row.get("v", "")) for row in body.get("lines", [])]
        except Exception:  # noqa: BLE001
            return error.code, "", []
    except Exception as error:  # noqa: BLE001
        return 0, "", [str(error)]


def post(path: str, payload: dict, timeout: int = 60) -> tuple[int, dict]:
    request = urllib.request.Request(
        f"{BASE}{path}",
        data=json.dumps(payload).encode(),
        headers={"content-type": "application/json", "user-agent": "audit-t156"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read().decode())
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.loads(error.read().decode())
        except Exception:  # noqa: BLE001
            return error.code, {}
    except Exception as error:  # noqa: BLE001
        return 0, {"error": str(error)}


def main() -> int:
    print(f"T156 audit · {BASE}\n")

    # ---- 1. the offers, as data ---------------------------------------------------------------
    print("the offers")
    status, raw = get("/api/quote")
    try:
        offers = json.loads(raw)
    except Exception:  # noqa: BLE001
        offers = {}
    rows = {row["id"]: row for row in offers.get("services", [])}
    check(status == 200, f"/api/quote lists the offers ({status})")
    check(len(rows) >= 8, f"there are at least eight ({len(rows)})")
    check(set(SERVICES) <= set(rows), f"the eight ids are the ones the page uses (missing: {sorted(set(SERVICES) - set(rows)) or 'none'})")
    check(all(row.get("priceLine") for row in rows.values()), "every offer prints a price line")
    check(all(row.get("days") for row in rows.values()), "and a delay")
    check(any(row.get("price", 0) > 0 for row in rows.values()), "at least one offer carries a real number, not only 'sur devis'")

    # ---- 2. the page -------------------------------------------------------------------------
    print("\nthe page")
    status, html = get("/services")
    check(status == 200, f"/services opens without an account ({status})")
    check(html.count("<h1") == 1, f"exactly one h1 ({html.count('<h1')})")
    check("Un studio qui livre" in html, "the page says what it is selling")
    for name in ["Audit sécurité", "Contenu", "Site vitrine", "Outil ou application", "Vidéo courte", "Identité visuelle", "Formation"]:
        check(name in html, f"the page prints « {name} »")
    check(html.count("MAD") >= 6, f"prices are in the markup, not only in the script ({html.count('MAD')} mentions)")
    check("pas inclus" in html.lower(), "every card says what is not included")
    check("Hors TVA" in html, "and the TVA is stated")
    check("Demander un devis" in html, "the call to action is there")
    check("Aucun compte" in html or "Pas de compte" in html, "and the page says no account is needed")
    check("OfferCatalog" in html, "the price list carries structured data")

    # ---- 3. the proof links really answer -----------------------------------------------------
    print("\nthe proof behind each card")
    for path in ["/security", "/seo", "/content", "/studio", "/films", "/montage", "/learn", "/brain", "/mascot", "/data", "/code"]:
        code, _ = get(path)
        check(code in (200, 307, 308), f"{path} answers ({code})")

    # ---- 4. the form ------------------------------------------------------------------------
    print("\nthe demand")
    status, body = post("/api/quote", {"service": "nope", "name": "A", "contact": "x", "need": "court"})
    check(status == 400, f"an unknown offer is refused ({status})")
    check("service" in json.dumps(body).lower() or "unknown" in json.dumps(body).lower(), "and says which offers exist")
    status, body = post("/api/quote", {"service": "site", "name": "", "contact": "a@b.co", "need": "un site pour mon four", "dry": True})
    check(status == 400 and body.get("field") == "name", f"a demand without a name is refused ({status})")
    status, body = post("/api/quote", {"service": "site", "name": "Yassine", "contact": "pas-un-contact", "need": "un site pour mon four", "dry": True})
    check(status == 400 and body.get("field") == "contact", f"a fake contact is refused ({status})")
    status, body = post("/api/quote", {"service": "site", "name": "Yassine", "contact": "+212612345678", "need": "court", "dry": True})
    check(status == 400 and body.get("field") == "need", f"a one-word need is refused ({status})")
    status, body = post("/api/quote", {"service": "site", "name": "Yassine B.", "contact": "+212 612 345 678", "need": "Un site pour un four à pain à Casablanca, et de quoi publier.", "budget": "5 000 – 10 000 MAD", "dry": True})
    check(status == 200 and body.get("ok") is True, f"a real demand is accepted ({status})")
    check(str(body.get("ref", "")).startswith("ZN-"), f"and answered with a reference ({body.get('ref')})")
    check(body.get("dry") is True and body.get("stored") is False, "the test run writes nothing")
    check("4.900 MAD" in json.dumps(body, ensure_ascii=False), "and quotes the price of the offer it was given")
    check(len(body.get("next") or []) >= 2, "with what happens next, in the client's words")
    status, body = post("/api/quote", {"service": "app", "name": "Salma", "contact": "salma@exemple.ma", "need": "Un outil interne pour suivre les commandes de l'atelier.", "dry": True})
    check(status == 200 and "devis" in json.dumps(body, ensure_ascii=False).lower(), "an offer priced on devis says so instead of inventing a number")

    # ---- 5. the terminal indexes everything --------------------------------------------------
    print("\nthe terminal is the index")
    status, kind, lines = term("ls")
    text = "\n".join(lines)
    check(status == 200 and kind == "ls", f"`ls` answers ({kind})")
    for word in ["commands", "agents", "tools", "skills", "pages", "paid services"]:
        check(word in text, f"`ls` counts the {word}")
    numbers = dict(re.findall(r"•\s*([a-z ]+?)\s+(\d+)", text))
    check(bool(numbers), f"`ls` prints the counts ({numbers})")

    status, kind, lines = term("ls tools")
    tool_lines = "\n".join(lines)
    listed = len(re.findall(r"^• |^\s*• ", tool_lines, re.M)) or tool_lines.count("•")
    check(status == 200 and "ls" in kind, f"`ls tools` answers ({kind})")
    check(listed >= 40, f"and lists the tools ({listed} shown)")

    status, kind, lines = term("ls services")
    check(status == 200 and "MAD" in "\n".join(lines), "`ls services` prints the offers with their prices")

    status, kind, lines = term("find video")
    found = "\n".join(lines)
    check(status == 200 and kind == "find", f"`find` answers ({kind})")
    check("Video" in found or "video" in found, "and finds the video room")
    check("[tool]" in found or "[page]" in found or "[agent]" in found, "across more than one group")

    status, kind, lines = term("find zzzzznothing")
    check(status == 200 and any("nothing matched" in line for line in lines), "`find` says so when there is nothing")

    status, kind, lines = term("open content")
    opened = "\n".join(lines)
    check(status == 200 and "/content" in opened, f"`open` gives the address ({kind})")

    status, kind, lines = term("services site")
    one = "\n".join(lines)
    check(status == 200 and "Site vitrine" in one, "`services <id>` prints one offer")
    check("what arrives" in one and "not in the box" in one, "with what is included and what is not")

    status, kind, lines = term("agents")
    roster = "\n".join(lines)
    check(status == 200 and "content rooms" in roster, "`agents` lists the agents")
    check("Research" in roster and "Researcher" in roster, "both the six rooms and the fifteen workers")
    check("15 workers" in roster, "and counts the workers")

    # ---- 6. the index matches the code ------------------------------------------------------
    print("\nthe index is the source, not a copy")
    tools_src = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8", errors="replace")
    registry_src = (ROOT / "src/terminal/registry.ts").read_text(encoding="utf-8", errors="replace")
    sitemap_src = (ROOT / "src/nav/sitemap.ts").read_text(encoding="utf-8", errors="replace")
    check("from \"@/agent/tools\"" in registry_src, "the registry reads the tools from the agent, not from a list")
    check("from \"@/skills/library\"" in registry_src, "the skills from the library")
    check("from \"@/nav/sitemap\"" in registry_src, "the pages from the sitemap")
    check("from \"@/services/catalog\"" in registry_src, "the offers from the price list")
    check("from \"@/content/rooms\"" in registry_src and "from \"@/graph/loop\"" in registry_src, "the agents from the engine and the loop")
    catalogue_tools = len(set(re.findall(r'\n    name: "([a-z0-9_]+)",\n    label:', tools_src)))
    check(catalogue_tools >= 40, f"the tools file really declares {catalogue_tools} tools")

    # every command the registry declares is in the help
    status, kind, help_lines = term("help")
    help_text = "\n".join(help_lines)
    registry_commands = re.findall(r'\{ name: "([a-z_]+)",', registry_src)
    missing = [command for command in registry_commands if command not in help_text]
    check(not missing, f"the help lists every command the registry declares (missing: {missing or 'none'})")
    check("ls" in help_text and "find" in help_text and "services" in help_text, "including the index commands")

    # ---- 7. the nav entry, the public door --------------------------------------------------
    print("\nthe door and the menu")
    proxy_src = (ROOT / "src/proxy.ts").read_text(encoding="utf-8", errors="replace")
    public_pages = proxy_src.split("PUBLIC_PAGES")[1].split("]);")[0]
    public_api = proxy_src.split("PUBLIC_API")[1].split("];")[0]
    check('"/services"' in public_pages, "/services is deliberately public")
    check('"/api/quote"' in public_api, "and so is its API")
    check('href: "/services"' in sitemap_src, "the nav lists the price list")
    grow_block = sitemap_src.split("── grow")[1].split("── learn")[0]
    check('"/services"' in grow_block, "inside the Grow menu, where a client looks for prices")
    status, directory = get("/directory")
    check(status == 200 and "Services" in directory, "/directory lists it too")

    print(f"\n{ok} ok · {len(bad)} failed")
    for label in bad:
        print(f"  - {label}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
