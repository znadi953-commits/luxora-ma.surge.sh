"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { CATALOG_COPY } from "@/services/catalog-copy";
import { SERVICES, SERVICE_COUNT } from "@/services/catalog";

import { GUICHET_COPY, type TopicId } from "@/guichet/copy";
import {
  answerFor,
  cheapest,
  greetingAnswer,
  resetAnswer,
  type Answer,
} from "@/guichet/engine";

import "./guichet.css";

/* /guichet — the desk, in the client's own words.
 *
 * A message is either what the client typed or an answer built on the server side of the bundle from
 * the price list. There is no fetch and no model call: the page works offline once loaded, and the
 * only thing it stores is the conversation in memory.
 */

type Message = { id: number; who: "client" | "desk"; text?: string; answer?: Answer };

function Rich({ text }: { text: string }) {
  const parts = text.split("**");
  return (
    <>
      {parts.map((part, index) =>
        index % 2 ? <b key={index}>{part}</b> : <span key={index}>{part}</span>,
      )}
    </>
  );
}

function asPlain(answer: Answer): string {
  const out = [answer.title];
  if (answer.intro) out.push("", answer.intro.replace(/\*\*/g, ""));
  if (answer.lines.length) out.push("", answer.lines.map((line) => `· ${line.replace(/\*\*/g, "")}`).join("\n"));
  if (answer.outro) out.push("", answer.outro.replace(/\*\*/g, ""));
  /* the pasted text leaves the page, so the path becomes a URL a reader can actually open */
  const href = /^https?:/.test(answer.source.href)
    ? answer.source.href
    : `${typeof window === "undefined" ? "" : window.location.origin}${answer.source.href}`;
  out.push("", `${answer.source.label} — ${href}`);
  return out.join("\n");
}

export function GuichetClient({ lang }: { lang: Lang }) {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  /* the greeting is a pure function of the language, so the server can print it: the served HTML then
     carries the floor price and the promise, with or without JavaScript */
  const [messages, setMessages] = useState<Message[]>(() => [
    { id: 0, who: "desk", answer: greetingAnswer(lang) },
  ]);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const nextId = useRef(0);

  useEffect(() => {
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages]);

  const ask = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text) {
        inputRef.current?.focus();
        return;
      }
      const answer = answerFor(text, lang);
      setMessages((current) => [
        ...current,
        { id: (nextId.current += 1), who: "client", text },
        { id: (nextId.current += 1), who: "desk", answer },
      ]);
      setDraft("");
    },
    [lang],
  );

  const clear = useCallback(() => {
    setMessages([{ id: (nextId.current += 1), who: "desk", answer: resetAnswer(lang) }]);
    inputRef.current?.focus();
  }, [lang]);

  const copyAnswer = useCallback((answer: Answer, id: number) => {
    const text = asPlain(answer);
    const done = () => {
      setCopied(id);
      window.setTimeout(() => setCopied((current) => (current === id ? null : current)), 1700);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, done);
    } else {
      done();
    }
  }, []);

  const low = cheapest();
  const facts = [
    { value: String(SERVICE_COUNT), note: words.ui.offersLabel },
    { value: words.ui.factFrom(String(new Intl.NumberFormat("fr-MA").format(low.price))), note: words.ui.factFromNote, small: true },
    { value: words.ui.factDays, note: words.ui.factDaysNote },
    { value: words.ui.factVat, note: words.ui.factVatNote },
  ];

  return (
    <main className="zgt-page">
      <header className="zgt-head">
        <h1>
          {copy.head.title} <span className="zgt-accent">{copy.head.accent}</span>
        </h1>
        <p className="zgt-lead">{copy.head.lead}</p>
        <p className="zgt-kicker">{copy.head.eyebrow}</p>
      </header>

      <div className="zgt-facts">
        {facts.map((fact) => (
          <div className="zgt-fact" key={fact.note}>
            <b className={fact.small ? "zgt-fact-sm" : undefined}>{fact.value}</b>
            <span>{fact.note}</span>
          </div>
        ))}
      </div>

      <section className="zgt-desk" aria-label={copy.desk.title}>
        <div className="zgt-panel">
          <div className="zgt-panel-head">
            <h2>
              <span className="zgt-dot" aria-hidden="true" />
              {copy.desk.title}
            </h2>
            <p className="zgt-state">{copy.desk.state}</p>
            <button className="zgt-reset" type="button" onClick={clear}>
              {copy.desk.clear}
            </button>
          </div>

          <div className="zgt-log" ref={logRef} role="log" aria-live="polite" aria-relevant="additions text">
            {messages.map((message) =>
              message.who === "client" ? (
                <p className="zgt-msg zgt-msg-client" key={message.id}>
                  {message.text}
                </p>
              ) : message.answer ? (
                <article className="zgt-msg zgt-msg-desk" data-topic={message.answer.topic} key={message.id}>
                  <p className="zgt-msg-title">
                    <Rich text={message.answer.title} />
                  </p>
                  {message.answer.intro ? (
                    <p>
                      <Rich text={message.answer.intro} />
                    </p>
                  ) : null}
                  {message.answer.lines.length ? (
                    <ul>
                      {message.answer.lines.map((line, index) => (
                        <li key={index}>
                          <Rich text={line} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {message.answer.outro ? (
                    <p>
                      <Rich text={message.answer.outro} />
                    </p>
                  ) : null}
                  <div className="zgt-msg-foot">
                    <Link className="zgt-src" href={message.answer.source.href}>
                      {message.answer.source.label}
                      <span aria-hidden="true">→</span>
                    </Link>
                    <button
                      className="zgt-copy"
                      type="button"
                      data-done={copied === message.id ? "1" : undefined}
                      onClick={() => copyAnswer(message.answer!, message.id)}
                    >
                      {copied === message.id ? copy.desk.copied : copy.desk.copy}
                    </button>
                  </div>
                </article>
              ) : null,
            )}
          </div>

          <div className="zgt-chips">
            {copy.chips.map((chip) => (
              <button className="zgt-chip" type="button" key={chip} onClick={() => ask(chip)}>
                {chip}
              </button>
            ))}
          </div>

          <form
            className="zgt-ask"
            onSubmit={(event) => {
              event.preventDefault();
              ask(draft);
            }}
          >
            <label className="sr-only" htmlFor="zgt-q">
              {copy.desk.placeholder}
            </label>
            <input
              id="zgt-q"
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={copy.desk.placeholder}
              autoComplete="off"
            />
            <button className="zgt-send" type="submit">
              {copy.desk.send}
            </button>
          </form>
          <p className="zgt-hint">{copy.desk.hint}</p>
        </div>

        <aside className="zgt-side">
          <h2>{copy.index.title}</h2>
          <p className="zgt-side-lede">{copy.index.lede}</p>
          <div className="zgt-topics">
            {copy.index.groups.map((group) => (
              <div key={group.label}>
                <p className="zgt-group">{group.label}</p>
                {group.ids.map((id) => (
                  <button
                    className="zgt-topic"
                    type="button"
                    key={id}
                    data-topic={id}
                    aria-label={`${copy.desk.ask}: ${labelFor(id, lang)}`}
                    onClick={() => ask(labelFor(id, lang))}
                  >
                    <span>{labelFor(id, lang)}</span>
                    {priceFor(id, lang) ? (
                      <b className="zgt-topic-price">{priceFor(id, lang)}</b>
                    ) : (
                      <i aria-hidden="true">→</i>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <p className="zgt-side-foot">{copy.index.foot}</p>
        </aside>
      </section>

      <section className="zgt-honest" aria-label={words.ui.honestTitle}>
        <h2>{words.ui.honestTitle}</h2>
        <ul>
          {words.ui.honest.map((item) => (
            <li key={item.title}>
              <b>{item.title}</b> {item.text}
            </li>
          ))}
        </ul>
        <div className="zgt-model">
          <b>{copy.model.title}</b>
          <p>{copy.model.text}</p>
        </div>
        {/* the catalogue's own sentence links the two audits as if they opened without an account;
            on this build they ask for one, so the desk lists only the doors it opened itself */}
        <div className="zgt-free">
          <p>{copy.free.lead}</p>
          <ul>
            {copy.free.doors.map((door) => (
              <li key={door.href}>
                <Link href={door.href}>{door.label}</Link>
              </li>
            ))}
          </ul>
          <p className="zgt-free-doubt">{copy.free.doubt}</p>
        </div>
      </section>

      <div className="zgt-cta">
        <Link className="zgt-btn" href="/services#demande">
          {words.ui.quote}
        </Link>
        <Link className="zgt-btn zgt-btn-ghost" href="/services">
          {words.ui.seeOffers}
        </Link>
      </div>
    </main>
  );
}

/** the label a topic button shows — an intent's own title, or the offer's name in this language */
/** the starting price an index row shows, so the whole price list is in the served HTML */
function priceFor(id: TopicId, lang: Lang): string {
  const service = SERVICES.find((entry) => entry.id === id);
  if (!service) return "";
  if (!service.price) return CATALOG_COPY[lang].offers[service.id].priceNote;
  return new Intl.NumberFormat("fr-MA").format(service.price);
}

function labelFor(id: TopicId, lang: Lang): string {
  const words = CATALOG_COPY[lang];
  const copy = GUICHET_COPY[lang];
  const offer = words.offers[id as keyof typeof words.offers];
  if (offer) return offer.name;
  return copy.index.labels[id as keyof typeof copy.index.labels] ?? id;
}
