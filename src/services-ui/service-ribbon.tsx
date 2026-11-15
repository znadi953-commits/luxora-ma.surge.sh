"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { CATALOG_COPY } from "@/services/catalog-copy";
import { serviceById } from "@/services/catalog";
import { ribbonLine } from "@/services/ribbon-copy";

import "@/services-ui/ribbon.css";

/* The commerce ribbon: one thin line under the nav, on every internal page, that says which offer
 * belongs to what the visitor is looking at — and gives him the button to ask for it.
 *
 * Why a ribbon and not a floating bubble: a bubble covers content on the pages where people work
 * (/terminal, /content, /studio), and the studio's own rule is that nothing may sit on top of the
 * work. A 44-pixel band under the header is read once, does not move, and can be dismissed.
 *
 * Why it is written per page (src/services/related.ts) instead of one generic sentence: a visitor on
 * /security has just run an audit; telling him "we also do websites" is noise. Telling him that the
 * free audit is the sample and the report is the paid part is the only sentence that helps.
 *
 * It never shows on the home page (that page is the pitch itself), never on admin-only pages, and it
 * remembers being dismissed so it does not follow the same person around the site all week.
 */

const DISMISSED = "zin.ribbon.dismissed";

/* Pages where a sales band would be either redundant or in the way: the price list is already selling,
   the billing and account pages are the owner's own business, and the admin pages are not a shop. */
const QUIET = new Set(["services", "home", "billing", "account", "admin", "router", "linux", "login", "signup"]);

export function ServiceRibbon({ page, lang = "fr" }: { page: string; lang?: Lang }) {
  const words = ribbonLine(lang, page);
  const service = serviceById(words.service);
  const offerWords = service ? CATALOG_COPY[lang].offers[service.id] : undefined;
  const [hidden, setHidden] = useState(false);

  /* it is visible in the server's HTML — a crawler and a browser with no JavaScript both see the
     offer — and the first paint hides it only for the person who dismissed it */
  useEffect(() => {
    try {
      setHidden(window.localStorage.getItem(DISMISSED) === "1");
    } catch {
      setHidden(false);
    }
  }, []);

  if (!service || QUIET.has(page)) return null;

  /* the price line, in the reader's language: "à partir de 4 900 MAD" / "from 4,900 MAD" / "ابتداءً من 4.900 درهم" */
  const price = service.price
    ? `${offerWords?.priceNote ?? service.priceNote} ${new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-MA").format(service.price)} MAD`
    : (offerWords?.priceNote ?? service.priceNote);

  const dismiss = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(DISMISSED, "1");
    } catch {
      /* a browser with no storage is a browser that sees the bar every time — acceptable */
    }
  };

  return (
    <aside className="zsr" data-hidden={hidden} aria-label={words.label}>
      <div className="zsr-in">
        <span className="zsr-dot" aria-hidden="true" />
        <p className="zsr-copy">
          <span className="zsr-offer">
            {offerWords?.name ?? service.name} <b>{price}</b> <i>· {offerWords?.days ?? service.days}</i>
          </span>
          <span className="zsr-line">{words.line}</span>
        </p>
        <Link className="zsr-ask" href={`/services#${service.id}`}>
          {words.ask}
          <span aria-hidden="true">→</span>
        </Link>
        <button type="button" className="zsr-x" onClick={dismiss} aria-label={words.dismiss} title={words.dismiss}>
          ✕
        </button>
      </div>
    </aside>
  );
}
