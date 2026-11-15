/* Le périmètre — the scope of work, as three states and nothing in between.
 *
 * Every agency page says "we do everything". It is the sentence that loses the client, because a
 * client who has already been burned reads it as "we will bill you for the attempt". This file is the
 * answer: eight branches of the trade, thirty lines, and each line is one of three states —
 *
 *   in    we do it, and there is a price and a page in this studio that shows it
 *   half  we do our half, and the other half has an owner who is not us (written on the line)
 *   out   we do not do it, with the reason — including the things that are easy money
 *
 * The ids of the offers are the ones in src/services/catalog.ts: a line that claims work points at
 * the price of that work, so the page can never drift from the price list. No words in this file.
 */

export type Status = "in" | "half" | "out";

export type BranchId = "seo" | "content" | "site" | "email" | "ads" | "social" | "analytics" | "local";

export type ScopeItem = {
  id: string;
  status: Status;
  /** the offer in catalog.ts that carries the work — absent when the line is not sold */
  service?: string;
};

export type Branch = {
  id: BranchId;
  items: ScopeItem[];
};

export const BRANCHES: Branch[] = [
  {
    id: "seo",
    items: [
      { id: "seo-titles", status: "in", service: "audit" },
      { id: "seo-links", status: "in", service: "audit" },
      { id: "seo-schema", status: "in", service: "audit" },
      { id: "seo-backlinks", status: "out" },
    ],
  },
  {
    id: "content",
    items: [
      { id: "content-strategy", status: "in", service: "content" },
      { id: "content-pages", status: "in", service: "site" },
      { id: "content-scripts", status: "in", service: "video" },
      { id: "content-magnet", status: "half", service: "content" },
    ],
  },
  {
    id: "site",
    items: [
      { id: "site-fast", status: "in", service: "site" },
      { id: "site-audit", status: "in", service: "audit" },
      { id: "site-shop", status: "out" },
    ],
  },
  {
    id: "email",
    items: [
      { id: "email-sequence", status: "half", service: "campaign" },
      { id: "email-clean", status: "in", service: "campaign" },
      { id: "email-delivery", status: "half", service: "campaign" },
      { id: "email-buy", status: "out" },
    ],
  },
  {
    id: "ads",
    items: [
      { id: "ads-write", status: "half", service: "content" },
      { id: "ads-budget", status: "out" },
      { id: "ads-retarget", status: "out" },
    ],
  },
  {
    id: "social",
    items: [
      { id: "social-make", status: "in", service: "content" },
      { id: "social-post", status: "half", service: "content" },
      { id: "social-dm", status: "out" },
      { id: "social-influencer", status: "out" },
      { id: "social-followers", status: "out" },
    ],
  },
  {
    id: "analytics",
    items: [
      { id: "analytics-ga4", status: "half", service: "site" },
      { id: "analytics-heat", status: "out" },
      { id: "analytics-proof", status: "in", service: "audit" },
      { id: "analytics-attribution", status: "out" },
    ],
  },
  {
    id: "local",
    items: [
      { id: "local-gbp", status: "half", service: "audit" },
      { id: "local-content", status: "in", service: "content" },
      { id: "local-reviews", status: "out" },
    ],
  },
];

export const STATUSES: Status[] = ["in", "half", "out"];

export const ALL_ITEMS: ScopeItem[] = BRANCHES.flatMap((branch) => branch.items);

export function countOf(status: Status): number {
  return ALL_ITEMS.filter((item) => item.status === status).length;
}

/** the items of a branch that the current filter lets through */
export function itemsOf(branch: Branch, filter: Status | "all"): ScopeItem[] {
  return filter === "all" ? branch.items : branch.items.filter((item) => item.status === filter);
}

/* The six questions a client should ask ANY studio, this one included. They are the reason the page
 * exists: a scope is only worth reading if you can carry the same questions to the next competitor.
 * The copy button copies exactly this list — that is the one action on the page that leaves. */
export const QUESTIONS = ["q1", "q2", "q3", "q4", "q5", "q6"] as const;

export type QuestionId = (typeof QUESTIONS)[number];
