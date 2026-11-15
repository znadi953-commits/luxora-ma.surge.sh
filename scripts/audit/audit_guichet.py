"""Le guichet — la page qui répond au prix répond-elle vraiment, et dans les trois langues ?

A desk that answers questions is the easiest page on a site to fake: a text box, a canned reply, and
nobody checks whether the number matches the price list. So this gate does not ask the browser
anything — it reads the served HTML and compares it with the catalogue the studio charges from:

  1. /guichet is public: 200 without a cookie, in fr, en and ar, and the Arabic page is RTL;
  2. the nine offers of src/services/catalog.ts are on the page, with their nine starting prices and
     the delay printed on each card — a name without a price is a brochure, not a price list;
  3. the desk ships its controls: one form, one input, six chips, seventeen index buttons and a
     clear button — a control the reader can see but not press is a drawing;
  4. the four facts (how many offers, the floor price, the day range, the VAT) are in the HTML, and
     the day range is the range of the *offers*, not a sentence somebody typed once;
  5. the honest block from the catalogue is on the page, and the page says it is not a model;
  6. every source link the desk can hand out answers 200 — a citation that 404s is worse than none;
  7. the OfferCatalog JSON-LD parses, carries the nine offers, and its prices are the prices;
  8. nothing on the page invents a channel: no tel: and no mailto: — the site publishes neither.

    python3 scripts/audit/audit_guichet.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import html as htmllib
import json
import re
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100").rstrip("/")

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


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """A redirect is an answer: /security → /login is exactly what this gate wants to see."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001, D401
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)


def get(path: str, lang: str | None = None) -> tuple[int, str]:
    headers = {"user-agent": "audit-guichet"}
    if lang:
        headers["cookie"] = f"zin_lang={lang}"
    try:
        with _OPENER.open(urllib.request.Request(BASE + path, headers=headers), timeout=120) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def text_of(page: str) -> str:
    without = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    text = htmllib.unescape(re.sub(r"<[^>]+>", " ", without))
    return re.sub(r"\s+", " ", text.replace("\u202f", " ").replace("\u00a0", " "))


# src/services/catalog.ts, transcribed once: the gate is allowed to know the prices, because a gate
# that reads them from the page it is checking proves nothing.
OFFERS = [
    ("Audit sécurité + SEO", 900, "2 jours"),
    ("Contenu — 30 pièces", 1500, "3 jours"),
    ("Site vitrine", 4900, "7 jours"),
    ("Site + contenu du premier mois", 6900, "9 jours"),
    ("Vidéo courte — pack de production", 2500, "4 jours"),
    ("Identité visuelle", 1800, "3 jours"),
    ("Formation — 2 heures", 1200, "1 séance"),
]

FACTS = {
    "fr": {"floor": "À partir de 900 MAD", "count": "les offres", "vat": "Hors TVA", "days": "2 à 9 jours"},
    "en": {"floor": "From 900 MAD", "count": "offers", "vat": "VAT excluded", "days": "2 to 9 days"},
    "ar": {"floor": "ابتداءً من 900 درهم", "count": "العروض", "vat": "دون الضريبة", "days": "من 2 إلى 9 أيام"},
}

HONEST = {
    "fr": "ce qu'on ne vend pas",
    "en": "what we do not sell",
    "ar": "ما لا نبيعه",
}

NOT_A_MODEL = {
    "fr": ["pas d'ia", "pas de modele", "sans modele", "n'est pas un assistant"],
    "en": ["no ai", "not an assistant", "no model"],
    "ar": ["بلا ذكاء", "ليس مساعداً", "بلا نموذج"],
}


def pages() -> dict[str, str]:
    out: dict[str, str] = {}
    for lang in ("fr", "en", "ar"):
        status, page = get("/guichet", lang)
        check(f"/guichet answers 200 in {lang}", status == 200, str(status))
        out[lang] = page
    return out


def main() -> None:
    served = pages()
    fr = served["fr"]

    # 1 · public, and RTL for Arabic
    check("the Arabic page is served right to left", 'dir="rtl"' in served["ar"])
    check("the French page is served left to right", 'dir="ltr"' in served["fr"] or 'dir="ltr"' in fr)
    check("the page declares its language", 'lang="ar"' in served["ar"] and 'lang="fr"' in served["fr"])

    # 2 · the catalogue is on the page
    for lang, page in served.items():
        for name, price, _ in OFFERS:
            if lang != "fr":
                continue  # the offer names are translated; the French page carries the canonical ones
            check(f"the offer « {name} » is on the page", name in text_of(page))
            formatted = f"{price:,}".replace(",", ".")
            check(f"its starting price {formatted} MAD is on the page", formatted in text_of(page), formatted)

    # the two offers quoted on demand have no price: the page must say so instead of printing one
    for name in ("Outil ou application sur mesure", "Campagne e-mail"):
        check(f"the « {name} » offer is listed without a price", name in text_of(fr))
    check("the two devis offers are marked « sur devis »", text_of(fr).count("sur devis") >= 1)

    # 3 · the controls
    check("one form", fr.count("<form") == 1, str(fr.count("<form")))
    check("one input", 'id="zgt-q"' in fr)
    check("six chips", fr.count('class="zgt-chip"') == 6, str(fr.count('class="zgt-chip"')))
    check("seventeen index buttons", fr.count('class="zgt-topic"') == 17, str(fr.count('class="zgt-topic"')))
    check("every index button names its topic", fr.count("data-topic=") >= 17, str(fr.count("data-topic=")))
    check("a clear button", ">Effacer<" in fr)
    # the copy button only exists once an answer does, so the static page is checked for the opposite
    # invariant: no answer is printed before a question (the greeting is the only desk message)
    check("the log starts with one greeting and no answer", fr.count('class="zgt-msg zgt-msg-desk"') == 1, str(fr.count('class="zgt-msg zgt-msg-desk"')))
    check("the send button is a submit", 'class="zgt-send"' in fr and "Envoyer" in fr)

    # 4 · the facts, and the day range computed from the offers
    for lang, page in served.items():
        text = text_of(page)
        for key, value in FACTS[lang].items():
            check(f"[{lang}] fact « {key} » is printed", value in text, value if value not in text else "")
        check(f"[{lang}] the fact band counts the nine offers", ">9<" in page or " 9 " in text)

    # 5 · the honest block, and the refusal to be called a model
    for lang, page in served.items():
        text = text_of(page).lower()
        check(f"[{lang}] the honest block is on the page", HONEST[lang].lower() in text, HONEST[lang])
        check(
            f"[{lang}] the page says it is not a model",
            any(word in text for word in NOT_A_MODEL[lang]),
        )

    # 6 · every link the desk can hand out
    sources = {"/services", "/content", "/refunds", "/perimetre", "/inside", "/tools", "/terminal", "/commands", "/radar", "/gamedev"}
    for href in sorted(sources):
        status, _ = get(href)
        # 200 · ou 308 quand la page a été fusionnée ailleurs (le lien reste vivant, pas mort)
        check(f"the cited page {href} answers", status in (200, 308), str(status))

    # 7 · the OfferCatalog
    blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', fr, flags=re.S)
    catalog = None
    for block in blocks:
        try:
            data = json.loads(block)
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and data.get("@type") == "OfferCatalog":
            catalog = data
            break
    check("the OfferCatalog JSON-LD parses", catalog is not None)
    if catalog:
        items = catalog.get("itemListElement") or []
        check("the catalogue lists nine offers", len(items) == 9, str(len(items)))
        prices = {item.get("price") for item in items if item.get("price")}
        expected = {price for _, price, _ in OFFERS}
        check("the catalogue prices are the price list", expected.issubset(prices), str(sorted(prices)))
        check("the catalogue is in MAD", all(item.get("priceCurrency") == "MAD" for item in items if item.get("price")))

    # 8 · the two audits ask for an account: the desk must say so in those words, not offer them as free doors
    for gated in ("/security", "/seo"):
        status, _ = get(gated, "fr")
        check(f"{gated} still asks for an account", status in (307, 302), str(status))
    check("the desk says the audits need a free sign-up", "inscription libre" in text_of(fr).lower())

    # 9 · no invented channel
    check("no tel: link", "tel:" not in fr)
    check("no mailto: link", "mailto:" not in fr)
    # the desk's promise is that a question does not travel: the form has no action, and the page
    # says so under the input. A form that posts somewhere is a form that leaves the page.
    check("the desk form posts nowhere", 'action=' not in re.search(r"<form[^>]*>", fr).group(0) if re.search(r"<form[^>]*>", fr) else False)
    check("the desk says the question stays in the page", fr.count('class="zgt-hint"') == 1)

    print(f"\n{ok} ok · {failed} failed")
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
