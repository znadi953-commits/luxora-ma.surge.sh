"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { Reveal, motion, spring, staggerChild, Stagger } from "@/motion-ui/motion-kit";
import { SERVICES, FROM_PRICE, type Service } from "@/services/catalog";
import { CATALOG_COPY } from "@/services/catalog-copy";
import { SERVICE_ICON, SERVICE_PATH } from "@/services/glyphs";
import { PathFlow } from "@/visual/path-flow";
import { Icons } from "@/app-shell/icons";

import "./services.css";

/* /services — the page a client reads before writing.
 *
 * Two rules decide everything here. First, the price is on the card: a page that says "contact us
 * for pricing" asks the visitor to spend an email before knowing whether he can afford it, and the
 * people who can are the ones who leave. Second, every offer links to the page in this studio that
 * proves it — the content engine, the audits, the diagram — so a claim is one click from its evidence.
 *
 * The form writes a real demand through /api/quote and answers with a reference. When the database
 * is not reachable the page says so and hands the person the finished message to send — a form that
 * pretends it worked is the one thing this studio will not ship.
 */

type Answer = {
  ok: boolean;
  ref?: string;
  stored?: boolean;
  error?: string;
  draft?: string;
  next?: string[];
  priceLine?: string;
};

/** the values written to the database, in the studio's canonical language — the labels are translated */
const BUDGETS = ["moins de 1 000 MAD", "1 000 – 5 000 MAD", "5 000 – 10 000 MAD", "plus de 10 000 MAD", "à discuter"];

export function ServicesClient({ lang }: { lang: Lang }) {
  const copy = CATALOG_COPY[lang];
  const ui = copy.ui;
  const [selected, setSelected] = useState<string>(SERVICES[0]!.id);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [need, setNeed] = useState("");
  const [budget, setBudget] = useState(BUDGETS[1]!);
  const [sending, setSending] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [copied, setCopied] = useState(false);
  const form = useRef<HTMLElement | null>(null);

  /* one list: the price, the id and the proof hrefs come from catalog.ts; every word comes from
     catalog-copy.ts in the language the server chose. A card can therefore never be half-translated. */
  const offers = useMemo(
    () =>
      SERVICES.map((entry) => {
        const words = copy.offers[entry.id];
        return {
          ...entry,
          name: words.name,
          line: words.line,
          whoFor: words.whoFor,
          priceNote: words.priceNote,
          days: words.days,
          includes: words.includes,
          notIncluded: words.notIncluded,
          proof: entry.proof.map((link, index) => ({ href: link.href, label: words.proof[index] ?? link.label })),
          flow: words.flow,
        };
      }),
    [copy],
  );

  const line = useCallback((offer: Service) => {
    if (!offer.price) return offer.priceNote;
    return `${offer.priceNote} ${new Intl.NumberFormat("fr-MA").format(offer.price)} MAD`;
  }, []);

  const service = useMemo(() => offers.find((entry) => entry.id === selected) ?? offers[0]!, [offers, selected]);

  /* #content, #site… in the address bar preselects the offer, so a link from the terminal lands ready */
  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    if (hash && SERVICES.some((entry) => entry.id === hash)) setSelected(hash);
  }, []);

  const pick = useCallback((id: string) => {
    setSelected(id);
    setAnswer(null);
    const top = form.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > window.innerHeight * 0.7) form.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const send = useCallback(async () => {
    setSending(true);
    setAnswer(null);
    try {
      const response = await fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ service: selected, name, contact, need, budget }),
      });
      const body = (await response.json()) as Answer;
      setAnswer(response.ok ? body : { ...body, ok: false });
    } catch (problem) {
      setAnswer({ ok: false, error: problem instanceof Error ? problem.message : ui.failDefault });
    } finally {
      setSending(false);
    }
  }, [budget, contact, name, need, selected, ui.failDefault]);

  return (
    <main className="zsv-page">
      <Reveal as="section" className="zsv-head">
        <p className="zsv-eyebrow">{ui.eyebrow}</p>
        <h1>{ui.title}</h1>
        <p>{ui.lead}</p>
        <div className="zsv-hero">
          <a className="zsv-cta" href="#demande">
            {ui.quote}
          </a>
          <a className="zsv-ghost" href="#offres">
            {ui.seeOffers}
          </a>
        </div>
        <ul className="zsv-facts">
          <li>
            <b>{ui.factFrom(new Intl.NumberFormat("fr-MA").format(FROM_PRICE))}</b> {ui.factFromNote}
          </li>
          <li>
            <b>{ui.factDays}</b> {ui.factDaysNote}
          </li>
          <li>
            <b>{ui.factNoAccount}</b> {ui.factNoAccountNote}
          </li>
          <li>
            <b>{ui.factVat}</b> {ui.factVatNote}
          </li>
        </ul>
      </Reveal>

      <Stagger id="offres" className="zsv-offers" gap={0.06} aria-label={ui.offersLabel}>
        {offers.map((offer) => (
          <motion.article
            key={offer.id}
            id={offer.id}
            variants={staggerChild}
            whileHover={{ y: -3 }}
            transition={spring}
            className={`zsv-offer${offer.feature ? " zsv-offer-lead" : ""}`}
          >
            <header>
              {/* one drawn icon per offer, same 24×24 stroke as the rest of the site — it is what
                  makes nine cards read as nine different jobs instead of nine paragraphs */}
              <span className="zsv-glyph" aria-hidden>
                {(() => {
                  const Mark = Icons[SERVICE_ICON[offer.id]];
                  return <Mark />;
                })()}
              </span>
              <h2>{offer.name}</h2>
              <span className="zsv-price">{line(offer)}</span>
            </header>
            <p className="zsv-line">{offer.line}</p>
            <PathFlow
              steps={SERVICE_PATH[offer.id].map((icon, index) => ({ icon, label: offer.flow[index] }))}
              label={offer.name}
            />
            <p className="zsv-who">
              <span>{ui.whoFor}</span> {offer.whoFor}
            </p>
            <ul className="zsv-includes">
              {offer.includes.slice(0, 3).map((item) => (
                <li key={item}>{item}</li>
              ))}
              {offer.includes.length > 3 ? <li className="zsv-more">{ui.more(offer.includes.length - 3)}</li> : null}
            </ul>
            <p className="zsv-not">
              <span>{ui.notIncluded}</span> {offer.notIncluded.join(" · ")}
            </p>
            <footer>
              <span className="zsv-days">{offer.days}</span>
              <div className="zsv-proof">
                {offer.proof.map((link) => (
                  <Link key={link.href} href={link.href}>
                    {link.label}
                  </Link>
                ))}
              </div>
              <button type="button" className="zsv-pick" onClick={() => pick(offer.id)}>
                {ui.ask}
              </button>
            </footer>
          </motion.article>
        ))}
      </Stagger>

      <section className="zsv-how" aria-label={ui.howTitle}>
        <h2>{ui.howTitle}</h2>
        <Stagger className="zsv-steps" gap={0.09}>
          {ui.steps.map((step, index) => (
            <motion.div key={step.title} variants={staggerChild}>
              <span>{index + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </motion.div>
          ))}
        </Stagger>
      </section>

      <section ref={form} id="demande" className="zsv-form-block" aria-label={ui.formLabel}>
        <h2>{ui.formTitle(service.name)}</h2>
        {answer?.ok ? (
          <div className="zsv-done">
            <h3>{ui.doneTitle(answer.ref ?? "")}</h3>
            <p>{answer.stored ? ui.doneStored : ui.doneDry}</p>
            <ul>
              {(answer.next ?? []).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div className="zsv-done-actions">
              <button
                type="button"
                onClick={() => {
                  setAnswer(null);
                  setNeed("");
                }}
              >
                {ui.doneAgain}
              </button>
              <Link href="/content">{ui.doneContent}</Link>
            </div>
          </div>
        ) : (
          <div className="zsv-form">
            <label className="zsv-field">
              <span>{ui.fieldOffer}</span>
              <select value={selected} onChange={(event) => setSelected(event.target.value)}>
                {offers.map((offer) => (
                  <option key={offer.id} value={offer.id}>
                    {offer.name} — {line(offer)}
                  </option>
                ))}
              </select>
            </label>
            <label className="zsv-field">
              <span>{ui.fieldName}</span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder={ui.namePlaceholder} maxLength={80} />
            </label>
            <label className="zsv-field">
              <span>{ui.fieldContact}</span>
              <input value={contact} onChange={(event) => setContact(event.target.value)} placeholder={ui.contactPlaceholder} maxLength={120} />
            </label>
            <label className="zsv-field zsv-field-budget">
              <span>{ui.fieldBudget} <i>{ui.optional}</i></span>
              <select value={budget} onChange={(event) => setBudget(event.target.value)}>
                {BUDGETS.map((entry, index) => (
                  <option key={entry} value={entry}>
                    {ui.budgets[index] ?? entry}
                  </option>
                ))}
              </select>
            </label>
            <label className="zsv-field zsv-field-wide">
              <span>{ui.fieldNeed}</span>
              <textarea
                value={need}
                onChange={(event) => setNeed(event.target.value)}
                rows={3}
                maxLength={900}
                placeholder={ui.needPlaceholder}
              />
            </label>
            <div className="zsv-send">
              <button type="button" onClick={() => void send()} disabled={sending || name.trim().length < 2 || need.trim().length < 10 || contact.trim().length < 6}>
                {sending ? ui.sending : ui.send}
              </button>
              <span>{ui.sendNote(service.days, line(service))}</span>
            </div>
            {answer && !answer.ok ? (
              <div className="zsv-fail">
                <p>{answer.error}</p>
                {answer.draft ? (
                  <>
                    <pre>{answer.draft}</pre>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(answer.draft ?? "");
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1500);
                      }}
                    >
                      {copied ? ui.copied : ui.copyDraft}
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section className="zsv-honest" aria-label={ui.honestTitle}>
        <h2>{ui.honestTitle}</h2>
        <ul>
          {ui.honest.map((item) => (
            <li key={item.title}>
              <b>{item.title}</b> {item.text}
            </li>
          ))}
        </ul>
        <p className="zsv-last">
          {ui.honestLast} <Link href="/content">{ui.honestLinks.content}</Link> ·{" "}
          <Link href="/security">{ui.honestLinks.security}</Link> · <Link href="/seo">{ui.honestLinks.seo}</Link>.
        </p>
      </section>
    </main>
  );
}

/** The cards read the same list the terminal does — exported for the tests. */
export type { Service };
