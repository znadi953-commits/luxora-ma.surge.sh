"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { Reveal } from "@/motion-ui/motion-kit";
import { analyse, type InvisibleKind } from "@/tools/invisible";
import { CHARACTERS_COPY } from "@/tools/characters-copy";

import "./tools.css";

/* /caracteres — paste a text, see the characters nobody sees.
 *
 * Everything happens in the browser: the text never leaves the page, which is the only way to let a
 * client paste a real list of addresses into a tool. There is no fetch here, no storage, no analytics.
 *
 * The sample is built in code rather than pasted, so the source of this file stays readable and the
 * example keeps breaking exactly where it should: a zero-width space inside the address, a direction
 * mark at the end of a line, a byte-order mark at the head of the next one.
 */

const SAMPLE = "amine@nur\u200b.ma\nsara@atlas.ma\u200f\n\ufefflamia@riad.ma\ncontact\u2060@beldi.ma";

/* the reference table, in the order a reader meets them — rendered even when nothing is pasted,
   because a tool that shows an empty box teaches nothing and a crawler sees an empty page */
const FAMILIES: InvisibleKind[] = ["zero-width", "joiner", "soft-hyphen", "bom", "bidi", "word-joiner", "full-width", "nbsp"];

export function CharactersClient({ lang }: { lang: Lang }) {
  const copy = CHARACTERS_COPY[lang];
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);

  const report = useMemo(() => analyse(text), [text]);
  const digits = useMemo(() => new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-MA"), [lang]);

  const clean = useCallback(() => setText(report.clean), [report.clean]);

  const copyClean = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(report.clean);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }, [report.clean]);

  return (
    <main className="zi-page">
      <Reveal as="section" className="zi-head">
        <p className="zi-eyebrow">{copy.ui.eyebrow}</p>
        <h1>{copy.ui.title}</h1>
        <p className="zi-lead">{copy.ui.lead}</p>
      </Reveal>

      <div className="zi-grid">
        <Reveal as="section" className="zi-box" delay={0.03}>
          <label className="zt-sr" htmlFor="zi-text">
            {copy.ui.placeholder}
          </label>
          <textarea
            id="zi-text"
            className="zi-textarea"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setCopied(false);
            }}
            placeholder={copy.ui.placeholder}
            spellCheck={false}
            dir="auto"
          />
          <div className="zi-row">
            <button type="button" className="zi-ghost" onClick={() => setText(SAMPLE)}>
              {copy.ui.sample}
            </button>
            <button type="button" className="zi-cta" onClick={clean} disabled={!report.stripped && !report.reported}>
              {copy.ui.clean}
            </button>
            <button type="button" className="zi-ghost" onClick={copyClean} disabled={!text}>
              {copied ? copy.ui.copied : copy.ui.copy}
            </button>
          </div>
        </Reveal>

        <Reveal as="section" className="zi-box" delay={0.06} aria-live="polite">
          {text ? (
            <>
              <p className="zi-tally">
                <b>{digits.format(report.stripped)}</b> {copy.ui.tallyChars}
                <span>
                  {digits.format(report.kinds.length)} {copy.ui.tallyKinds}
                </span>
              </p>
              {report.chars.length ? (
                <>
                  <p className="zt-k">{copy.ui.foundTitle}</p>
                  <ul className="zi-list">
                    {report.chars.map((entry) => (
                      <li key={entry.code} className="zi-item" data-kind={entry.kind}>
                        <p className="zi-item-top">
                          <span className="zi-name">{copy.kinds[entry.kind].name}</span>
                          <span className="zi-code">{entry.code}</span>
                          <span className="zi-count">×{digits.format(entry.count)}</span>
                        </p>
                        <p className="zi-why">{copy.kinds[entry.kind].what}</p>
                        <p className="zi-why">
                          {copy.levels[entry.kind === "nbsp" || entry.kind === "full-width" ? "reported" : "stripped"]}
                          {entry.lines.length ? ` · ligne ${entry.lines.slice(0, 6).join(", ")}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <p className="zi-tally zi-tally-ok">
                    <b>0</b> {copy.ui.tallyChars}
                  </p>
                  <p className="zi-empty">
                    <b>{copy.ui.cleanTitle}.</b> {copy.ui.cleanBody}
                  </p>
                </>
              )}
            </>
          ) : (
            <p className="zi-empty">{copy.ui.nothing}</p>
          )}
        </Reveal>
      </div>

      <Reveal as="section" className="zi-catalog" delay={0.04}>
        <p className="zt-k">{copy.ui.foundTitle}</p>
        <ul className="zi-catalog-list">
          {FAMILIES.map((kind) => (
            <li key={kind} className="zi-catalog-item" data-kind={kind}>
              <p className="zi-item-top">
                <span className="zi-name">{copy.kinds[kind].name}</span>
                <span className="zi-count">{copy.levels[kind === "nbsp" || kind === "full-width" ? "reported" : "stripped"]}</span>
              </p>
              <p className="zi-why">{copy.kinds[kind].what}</p>
            </li>
          ))}
        </ul>
      </Reveal>

      <Reveal as="section" className="zi-foot" delay={0.02}>
        <p className="zi-honest">{copy.ui.honest}</p>
        <p className="zi-honest">{copy.ui.refuse}</p>
        <div className="zi-ctas">
          <Link className="zi-cta" href="/services#campaign">
            {copy.ui.ctaCampaign}
          </Link>
          <Link className="zi-ghost" href="/delivrabilite">
            {copy.ui.ctaDeliverability}
          </Link>
          <Link className="zi-ghost" href="/perimetre">
            {copy.ui.ctaScope}
          </Link>
        </div>
      </Reveal>
    </main>
  );
}
