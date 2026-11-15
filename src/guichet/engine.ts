import type { Lang } from "@/i18n/lang";
import { CATALOG_COPY } from "@/services/catalog-copy";
import { FROM_PRICE, SERVICES, type Service } from "@/services/catalog";

import { GUICHET_COPY, type Intent, type TopicId } from "./copy";

/* The desk's brain — and the line it will not cross.
 *
 * There is no model here. Every answer is a sentence written in copy.ts, with the numbers pulled from
 * catalog.ts and the offer text pulled from catalog-copy.ts. The only thing computed at runtime is a
 * budget: type "3 000 MAD" and the desk compares it to the nine starting prices, then says what fits
 * and by how much the next one is out of reach. That is arithmetic, not guessing.
 *
 * The routing is a score, not a black box: whole words, three points for a phrase and one for a word,
 * ties going to the order of the index. A question the desk cannot place gets `fallback` — an honest
 * "that is not on the site" — because a chat that answers everything is a chat that invents.
 */

export type Answer = {
  topic: TopicId | "accueil" | "fallback";
  title: string;
  intro?: string;
  lines: string[];
  outro?: string;
  source: { label: string; href: string };
};

const OFFERS_HREF = "/services#offres";
const FORM_HREF = "/services#demande";

function clean(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2019\u2018]/g, "'")
    .replace(/[+&]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function money(amount: number): string {
  return new Intl.NumberFormat("fr-MA").format(Math.round(amount));
}

function shortPrice(service: Service, lang: Lang): string {
  const copy = CATALOG_COPY[lang].offers[service.id];
  if (!service.price) return copy.priceNote;
  return `${copy.priceNote} ${money(service.price)} MAD`;
}

/** "2 jours", "2 à 5 semaines" → 2, so the range is computed and not typed twice */
export function leadDays(days: string): number | null {
  /* "1 séance" and "2 à 5 semaines" are not days: counting their first number would print a floor
     of one day for a training session and a ceiling of five for a build that takes weeks. */
  if (!/jours?/i.test(days)) return null;
  const found = days.match(/\d+/);
  return found ? Number(found[0]) : null;
}

export function dayRange(): { min: number; max: number } {
  const days = SERVICES.map((service) => leadDays(CATALOG_COPY.fr.offers[service.id].days)).filter(
    (value): value is number => value !== null,
  );
  if (!days.length) return { min: 0, max: 0 };
  return { min: Math.min(...days), max: Math.max(...days) };
}

/** what the bundle costs, what its two offers cost separately, and the difference nobody explains */
export function packGap(): { pack: number; apart: number; diff: number } | null {
  const pack = SERVICES.find((service) => service.id === "site-content");
  const site = SERVICES.find((service) => service.id === "site");
  const content = SERVICES.find((service) => service.id === "content");
  if (!pack?.price || !site?.price || !content?.price) return null;
  const apart = site.price + content.price;
  return { pack: pack.price, apart, diff: Math.abs(pack.price - apart) };
}

export function cheapest(): Service {
  const priced = SERVICES.filter((service) => service.price > 0);
  return priced.reduce((best, service) => (service.price < best.price ? service : best));
}

/** A client's amount: 3 000, 3k, 3000 MAD, 900 dh. A year is not a budget. */
export function amountIn(text: string): number | null {
  const normalised = clean(text).replace(/(\d)[\s.](?=\d{3}\b)/g, "$1");
  const pattern = /(\d{2,7})\s*(k|mad|dh|dhs|dirhams?|درهم|دراهم)?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(normalised))) {
    let value = Number(match[1]);
    if (match[2] === "k") value *= 1000;
    if (value < 100 || value > 200000) continue;
    if (!match[2] && value >= 2024 && value <= 2035) continue;
    return value;
  }
  return null;
}

type Pair = { id: TopicId; words: string[] };

function pairs(lang: Lang): Pair[] {
  const copy = GUICHET_COPY[lang];
  const offers = SERVICES.map((service) => ({
    id: service.id as TopicId,
    words: [CATALOG_COPY[lang].offers[service.id].name, ...copy.serviceKeywords[service.id]],
  }));
  const intents: Pair[] = (Object.keys(copy.keywords) as Intent[])
    .filter((intent) => intent !== "fallback")
    .map((intent) => ({ id: intent as TopicId, words: copy.keywords[intent] }));
  return [...intents, ...offers];
}

export function score(text: string, lang: Lang): { topic: TopicId | null; score: number } {
  const haystack = ` ${clean(text)} `;
  let best: { topic: TopicId | null; score: number } = { topic: null, score: 0 };
  for (const pair of pairs(lang)) {
    let points = 0;
    for (const word of pair.words) {
      const needle = clean(word);
      if (!needle) continue;
      /* an offer name is a phrase: "Contenu — 30 pièces" has to win against the bare word "pièces" */
      const re = new RegExp(`(^|[^a-z0-9\\u0600-\\u06ff])${escapeRe(needle)}s?($|[^a-z0-9\\u0600-\\u06ff])`);
      if (re.test(haystack)) points += needle.includes(" ") ? 3 : 1;
    }
    if (points > best.score) best = { topic: pair.id, score: points };
  }
  return best;
}

export function route(text: string, lang: Lang): { topic: TopicId | "fallback"; amount: number | null } {
  const best = score(text, lang);
  const amount = amountIn(text);
  if (best.topic === "budget" || (amount !== null && (best.score <= 1 || best.topic === "prix"))) {
    return { topic: "budget", amount };
  }
  if (!best.topic) return { topic: "fallback", amount };
  return { topic: best.topic, amount };
}

export function offerAnswer(service: Service, lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang].offers[service.id];
  const notIncluded = words.notIncluded.length
    ? `${CATALOG_COPY[lang].ui.notIncluded} : ${words.notIncluded.join(" \u00b7 ")}`
    : undefined;
  const proof = service.proof[0];

  /* The bundle is the one offer whose price a client can check in ten seconds — and lose trust over.
     So the desk does the subtraction itself, in the open, instead of printing the pack as a discount.
     Nothing is invented here: three prices from catalog.ts and one subtraction. */
  const gap = packGap();
  const lines = [`**${copy.desk.delay}** : ${words.days}`, ...words.includes];
  if (gap && service.id === "site-content") {
    lines.push(copy.pack.line(`${money(gap.pack)} MAD`, `${money(gap.apart)} MAD`, `${money(gap.diff)} MAD`));
  }

  return {
    topic: service.id,
    title: `${words.name} — ${shortPrice(service, lang)}`,
    intro: words.line,
    lines,
    outro: notIncluded,
    source: proof ? { label: words.proof[0] ?? proof.label, href: proof.href } : { label: copy.desk.source, href: OFFERS_HREF },
  };
}

function prixAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  const low = cheapest();
  return {
    topic: "prix",
    title: copy.answers.prix.title,
    intro: copy.answers.prix.intro(words.ui.factFrom(money(low.price)), words.offers[low.id].name),
    lines: SERVICES.map(
      (service) => `**${words.offers[service.id].name}** — ${shortPrice(service, lang)} · ${words.offers[service.id].days}`,
    ),
    outro: copy.answers.prix.outro,
    source: { label: words.ui.seeOffers, href: OFFERS_HREF },
  };
}

function delaiAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  const range = dayRange();
  return {
    topic: "delai",
    title: copy.answers.delai.title(range.min, range.max),
    intro: copy.answers.delai.intro(range.min, range.max),
    lines: SERVICES.map((service) => `**${words.offers[service.id].name}** — ${words.offers[service.id].days}`),
    outro: copy.answers.delai.outro,
    source: { label: words.ui.seeOffers, href: OFFERS_HREF },
  };
}

function budgetAnswer(lang: Lang, amount: number | null): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  const priced = SERVICES.filter((service) => service.price > 0).sort((a, b) => a.price - b.price);
  const low = priced[0];

  if (amount === null) {
    return {
      topic: "budget",
      title: copy.answers.budget.askTitle,
      intro: copy.answers.budget.askIntro,
      lines: [`**${words.offers[low.id].name}** — ${shortPrice(low, lang)}`],
      source: { label: words.ui.seeOffers, href: OFFERS_HREF },
    };
  }

  const fits = priced.filter((service) => service.price <= amount);
  const over = priced.find((service) => service.price > amount);
  const label = `${money(amount)} MAD`;

  if (!fits.length) {
    return {
      topic: "budget",
      title: copy.answers.budget.noneTitle(label),
      intro: copy.answers.budget.noneIntro(words.ui.factFrom(money(low.price)), words.offers[low.id].name),
      lines: [
        `**${words.offers[low.id].name}** — ${shortPrice(low, lang)}`,
        copy.answers.budget.noneFree,
      ],
      source: { label: words.ui.seeOffers, href: OFFERS_HREF },
    };
  }

  const lines = [
    `${copy.answers.budget.fits(label)} ${fits
      .slice()
      .reverse()
      .map((service) => `**${words.offers[service.id].name}** (${shortPrice(service, lang)}, ${words.offers[service.id].days})`)
      .join(" · ")}`,
  ];
  if (over) {
    lines.push(copy.answers.budget.missing(words.offers[over.id].name, shortPrice(over, lang), `${money(over.price - amount)} MAD`));
  } else {
    lines.push(copy.answers.budget.all);
  }

  return {
    topic: "budget",
    title: copy.answers.budget.title(label),
    intro: copy.answers.budget.intro,
    lines,
    outro: copy.answers.budget.outro,
    source: { label: words.ui.seeOffers, href: OFFERS_HREF },
  };
}

function commandeAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  return {
    topic: "commande",
    title: copy.answers.commande.title,
    intro: copy.answers.commande.intro,
    lines: words.ui.steps.map((step, index) => `**${index + 1}. ${step.title}** — ${step.text}`),
    outro: copy.answers.commande.outro,
    source: { label: words.ui.formLabel, href: FORM_HREF },
  };
}

function paiementAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  return {
    topic: "paiement",
    title: copy.answers.paiement.title,
    intro: copy.answers.paiement.intro,
    lines: copy.answers.paiement.lines,
    source: { label: words.ui.seeOffers, href: OFFERS_HREF },
  };
}

function gratuitAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  return {
    topic: "gratuit",
    title: copy.answers.gratuit.title,
    intro: copy.answers.gratuit.intro,
    lines: copy.answers.gratuit.lines,
    outro: copy.free.doubt,
    source: { label: copy.free.doors[0].label, href: copy.free.doors[0].href },
  };
}

function contactAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  return {
    topic: "contact",
    title: copy.answers.contact.title,
    intro: copy.answers.contact.intro,
    lines: copy.answers.contact.lines,
    source: { label: words.ui.quote, href: FORM_HREF },
  };
}

function refundsAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  return {
    topic: "refunds",
    title: copy.answers.refunds.title,
    intro: copy.answers.refunds.intro,
    lines: copy.answers.refunds.lines,
    source: { label: copy.answers.refunds.label, href: "/refunds" },
  };
}

function fallbackAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  return {
    topic: "fallback",
    title: copy.answers.fallback.title,
    intro: copy.answers.fallback.intro,
    lines: copy.answers.fallback.lines,
    source: { label: words.ui.quote, href: FORM_HREF },
  };
}

export function answerFor(text: string, lang: Lang): Answer {
  const { topic, amount } = route(text, lang);
  if (topic === "fallback") return fallbackAnswer(lang);
  if (topic === "budget") return budgetAnswer(lang, amount);

  const service = SERVICES.find((entry) => entry.id === topic);
  if (service) return offerAnswer(service, lang);

  switch (topic) {
    case "prix":
      return prixAnswer(lang);
    case "delai":
      return delaiAnswer(lang);
    case "commande":
      return commandeAnswer(lang);
    case "paiement":
      return paiementAnswer(lang);
    case "gratuit":
      return gratuitAnswer(lang);
    case "contact":
      return contactAnswer(lang);
    case "refunds":
      return refundsAnswer(lang);
    default:
      return fallbackAnswer(lang);
  }
}

export function greetingAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  const low = cheapest();
  return {
    topic: "accueil",
    title: copy.answers.greeting.title,
    intro: copy.answers.greeting.intro,
    lines: [`**${words.ui.factFrom(money(low.price))}** — ${words.offers[low.id].name}, ${words.offers[low.id].days}`],
    outro: copy.answers.greeting.outro,
    source: { label: words.ui.seeOffers, href: OFFERS_HREF },
  };
}

export function resetAnswer(lang: Lang): Answer {
  const copy = GUICHET_COPY[lang];
  const words = CATALOG_COPY[lang];
  return {
    topic: "accueil",
    title: copy.answers.reset.title,
    intro: copy.answers.reset.intro,
    lines: [],
    source: { label: words.ui.seeOffers, href: OFFERS_HREF },
  };
}

export const HEADLINE_FACTS = {
  count: SERVICES.length,
  from: FROM_PRICE,
};
