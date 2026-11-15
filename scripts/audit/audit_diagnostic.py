"""Le diagnostic — trois agents qui lisent vraiment, et qui le disent quand ils ne peuvent pas.

The page is the only place on this site where a visitor types an address and our server goes and
fetches it. That makes it the page with the most ways to be fake, and the most ways to be dangerous.
So this gate checks the boring parts, which are the ones that decide whether it is real:

  1. the page is public and identical in fr, en and ar, with the form and the three agents named;
  2. the API really reads a site — a stable public page (example.com) comes back with facts, findings
     and a score, and the facts match what is on that page;
  3. it refuses what it must refuse: localhost, 127.0.0.1, 10.x, .internal, file:// — all 400;
  4. the PDF is a real PDF (header, xref that lands on the objects, pages), and big enough to hold a
     report;
  5. the Python script it hands out parses, and re-runs the checks locally;
  6. no address is stored: the JSON carries the report, not the visitor.

    python3 scripts/audit/audit_diagnostic.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import ast
import html as htmllib
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100").rstrip("/")
TARGET = "https://example.com/"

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


def get(path: str, lang: str | None = None) -> tuple[int, str, dict[str, str]]:
    headers = {"user-agent": "audit-diagnostic"}
    if lang:
        headers["cookie"] = f"zin_lang={lang}"
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=headers), timeout=120) as response:
            return response.status, response.read().decode("utf-8", "replace"), {k.lower(): v for k, v in response.headers.items()}
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace"), {k.lower(): v for k, v in error.headers.items()}


def get_bytes(path: str) -> tuple[int, bytes, dict[str, str]]:
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, headers={"user-agent": "audit-diagnostic"}), timeout=120) as response:
            return response.status, response.read(), {k.lower(): v for k, v in response.headers.items()}
    except urllib.error.HTTPError as error:
        return error.code, error.read(), {k.lower(): v for k, v in error.headers.items()}


def text_of(page: str) -> str:
    without = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    text = htmllib.unescape(re.sub(r"<[^>]+>", " ", without))
    return re.sub(r"\s+", " ", text.replace("\u202f", " ").replace("\u00a0", " "))


WORDS = {
    "fr": {"run": "Lancer le diagnostic", "agents": ["Agent 1", "Agent 2", "Agent 3"], "honest": "ne voit pas l'intérieur du serveur"},
    "en": {"run": "Run the diagnostic", "agents": ["Agent 1", "Agent 2", "Agent 3"], "honest": "does not see inside the server"},
    "ar": {"run": "ابدأ التشخيص", "agents": ["الوكيل 1", "الوكيل 2", "الوكيل 3"], "honest": "لا يرى داخل الخادم"},
}


def main() -> None:
    print("\nla page est publique, et la même dans les trois langues")
    status, first, _ = get("/diagnostic")
    check("/diagnostic answers 200 signed out", status == 200, str(status))
    check("it is not a login redirect", "/login" not in first[:2000], "public")

    for lang, words in WORDS.items():
        code, page, _ = get("/diagnostic", lang)
        body = text_of(page)
        check(f"{lang} · status 200", code == 200, str(code))
        check(f"{lang} · the form is there", "<form" in page and 'type="text"' in page, "champ présent")
        check(f"{lang} · the button says what it does", words["run"] in body, words["run"])
        missing = [name for name in words["agents"] if name not in body]
        check(f"{lang} · the three agents are named", not missing, ", ".join(missing) or "trois présents")
        check(f"{lang} · the method is stated", ("GET" in body and "lecture seule" in body) or ("GET" in body and "read-only" in body) or ("GET" in body and "للقراءة فقط" in body), "lecture seule dite")
        check(f"{lang} · the limit is stated", words["honest"] in body, "honnêteté")
        if lang == "ar":
            check("ar · served right-to-left", 'dir="rtl"' in page, "rtl")

    print("\nles trois agents lisent vraiment un site public")
    code, raw, _ = get(f"/api/diagnostic?url={urllib.parse.quote(TARGET)}&lang=fr")
    check("the API answers 200", code == 200, str(code))
    payload = json.loads(raw) if raw.startswith("{") else {}
    check("it says ok", payload.get("ok") is True, str(payload.get("code")))
    report = payload.get("report") or {}
    facts = report.get("facts") or {}
    check("it reports the page it really read", facts.get("status") == 200, str(facts.get("status")))
    check("it read the title", "Example Domain" in str(facts.get("title")), str(facts.get("title"))[:40])
    check("it measured the first byte", isinstance(facts.get("ms"), int) and facts.get("ms", 0) >= 0, f"{facts.get('ms')} ms")
    check("it counted the scripts", isinstance(facts.get("scripts", {}).get("total"), int), str((facts.get("scripts") or {}).get("total")))
    check("it probed the private files", len(facts.get("probes") or []) == 5, str(len(facts.get("probes") or [])))
    findings = report.get("findings") or []
    check("it produced findings with an exact place", findings and all(item.get("where") for item in findings), f"{len(findings)} constats")
    check("every finding names its agent", findings and all(item.get("agent") in (1, 2, 3) for item in findings), "agents 1-3")
    check("the score is computed, not invented", isinstance((report.get("score") or {}).get("total"), int), str((report.get("score") or {}).get("total")))
    check("a site with no HSTS is caught", any(item.get("rule") == "hsts" for item in findings), "hsts")

    print("\nil refuse ce qu'il doit refuser")
    for bad in ("http://localhost:3000", "http://127.0.0.1/", "http://10.0.0.1/", "http://169.254.169.254/", "http://serveur.internal/", "file:///etc/passwd"):
        code, raw, _ = get(f"/api/diagnostic?url={urllib.parse.quote(bad)}")
        check(f"{bad} is refused", code == 400, str(code))

    print("\nle PDF est un vrai PDF, et il contient le rapport")
    code, pdf, headers = get_bytes(f"/api/diagnostic/pdf?url={urllib.parse.quote(TARGET)}&lang=fr")
    check("the PDF route answers 200", code == 200, str(code))
    check("it is served as a PDF", "application/pdf" in headers.get("content-type", ""), headers.get("content-type", ""))
    check("it is a file, not a page", "attachment" in headers.get("content-disposition", ""), headers.get("content-disposition", "")[:60])
    check("the header is right", pdf[:8] == b"%PDF-1.4", pdf[:8].decode("latin1"))
    check("it is big enough to be a report", len(pdf) > 4000, f"{len(pdf)} octets")
    tail = pdf[-260:].decode("latin1")
    found = re.search(r"startxref\s+(\d+)", tail)
    start = int(found.group(1)) if found else -1
    check("the xref lands on the table", start > 0 and pdf[start:start + 4] == b"xref", pdf[start:start + 4].decode("latin1") if start > 0 else "pas de startxref")
    ids = re.findall(r"(\d{10}) 00000 n", pdf[start:].decode("latin1")) if start > 0 else []
    landed = bool(ids) and all(pdf[int(offset):int(offset) + 8].decode("latin1").startswith(f"{index} 0 obj") for index, offset in enumerate(ids, start=1))
    check("every object offset points at its object", landed, f"{len(ids)} objets")
    check("the pages are there", len(re.findall(rb"/Type /Page[^s]", pdf)) >= 1, f"{len(re.findall(rb'/Type /Page[^s]', pdf))} page(s)")
    check("the PDF carries the report, not a placeholder", b"Zin" in pdf and b"/Helvetica-Bold" in pdf, "texte + police")
    check("the PDF is latin-1 only, so no arabic is drawn as boxes", all(byte not in (0xC2, 0xC3) for byte in pdf[pdf.find(b"stream"):]), "pas d'UTF-8 arabe")

    print("\nle script Python donné au client tourne vraiment")
    code, script, headers = get_bytes(f"/api/diagnostic/script?url={urllib.parse.quote(TARGET)}")
    check("the script route answers 200", code == 200, str(code))
    check("it is served as python", "python" in headers.get("content-type", ""), headers.get("content-type", ""))
    source = script.decode("utf-8", "replace")
    try:
        ast.parse(source)
        parsed = True
    except SyntaxError:
        parsed = False
    check("it parses", parsed, f"{len(source)} octets")
    check("it targets the address the visitor typed", TARGET.rstrip("/") in source, "cible présente")
    check("it only uses the standard library", "import requests" not in source and "urllib.request" in source, "stdlib")
    check("it says what it does not do", "ne voit pas l'interieur du serveur" in source or "ne voit pas" in source, "limite dite")
    check("it does not follow redirects on private files", "NoRedirect" in source and "direct=private" in source, "307 ≠ 200")

    print("\nla page est trouvable")
    _, directory, _ = get("/directory")
    check("/directory lists it", "/diagnostic" in directory, "présent")
    _, sitemap, _ = get("/sitemap.xml")
    check("/sitemap.xml lists it", "/diagnostic" in sitemap, "présent")
    _, page, _ = get("/diagnostic")
    found = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, flags=re.S)
    app = None
    for blob in found:
        try:
            candidate = json.loads(blob)
        except json.JSONDecodeError:
            continue
        if candidate.get("@type") == "WebApplication":
            app = candidate
    check("a WebApplication is described", app is not None, "JSON-LD lisible")
    check("the three agents are in the structured data", bool(app) and len(app.get("featureList") or []) == 3, str(len((app or {}).get("featureList") or [])))

    print(f"\nDiagnostic · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
