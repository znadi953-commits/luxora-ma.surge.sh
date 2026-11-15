/* What you keep, and when to look at it again.
 *
 * The idea came from DeepTutor (Hong Kong University, Apache-2.0): a tutor is not a page you read
 * once, it is a thing that remembers what you met and brings it back before you lose it. The code
 * here is ours, and it is deliberately small enough to live in a browser tab: no account, no
 * server, no model call — three buttons and a date.
 *
 * How it works, said plainly:
 *   · marking a step done puts one card in the queue, due tomorrow;
 *   · answering "again" sends it back to the start of the ladder, "good" moves one rung up,
 *     "easy" two — the ladder is 1, 3, 7, 16, 35, 75 days;
 *   · mastery is the share of rungs reached across every card, so three steps you can still recall
 *     after a month read higher than twenty you met yesterday and never revisited.
 *
 * This measures remembering, not understanding. A number here is a schedule, not a grade. */

export type Grade = "again" | "good" | "easy";

export type Card = {
  /** the step's url — the same key the /learn checklist uses */
  id: string;
  pathId: string;
  title: string;
  url: string;
  /** index into LADDER: 0 means "met once", 5 means "kept for months" */
  rung: number;
  reps: number;
  lapses: number;
  lastAt: number;
  dueAt: number;
};

/** the spacing ladder, in days */
export const LADDER = [1, 3, 7, 16, 35, 75] as const;
const DAY_MS = 86_400_000;

export function newCard(input: { id: string; pathId: string; title: string; url: string }, now = Date.now()): Card {
  return {
    id: input.id,
    pathId: input.pathId,
    title: input.title,
    url: input.url,
    rung: 0,
    reps: 1,
    lapses: 0,
    lastAt: now,
    dueAt: now + LADDER[0] * DAY_MS,
  };
}

/** One answer, one new date. `again` drops to the bottom rung but keeps the card in play. */
export function review(card: Card, grade: Grade, now = Date.now()): Card {
  const step = grade === "easy" ? 2 : grade === "good" ? 1 : 0;
  const rung = grade === "again" ? 0 : Math.min(LADDER.length - 1, Math.max(card.rung + step, card.rung + 1));
  return {
    ...card,
    rung,
    reps: card.reps + 1,
    lapses: card.lapses + (grade === "again" ? 1 : 0),
    lastAt: now,
    dueAt: now + LADDER[rung]! * DAY_MS,
  };
}

export function isDue(card: Card, now = Date.now()): boolean {
  return card.dueAt <= now;
}

export function dueCards(cards: Card[], now = Date.now()): Card[] {
  return cards.filter((card) => isDue(card, now)).sort((a, b) => a.dueAt - b.dueAt);
}

/**
 * Mastery of one path, 0–100: the average rung across the path's cards, out of the last rung.
 * Nothing met is 0; one card on rung 3 of 5 is 60.
 */
export function mastery(cards: Card[]): number {
  if (!cards.length) return 0;
  const sum = cards.reduce((total, card) => total + card.rung, 0);
  return Math.round((sum / (cards.length * (LADDER.length - 1))) * 100);
}

/** How many days until the next card comes back — 0 when something is due now. */
export function daysUntilNext(cards: Card[], now = Date.now()): number {
  if (!cards.length) return 0;
  const soonest = Math.min(...cards.map((card) => card.dueAt));
  return Math.max(0, Math.ceil((soonest - now) / DAY_MS));
}

/** The queue for one path, oldest due first, with the cards that are not due yet after them. */
export function reviewQueue(cards: Card[], pathId: string, now = Date.now()): Card[] {
  const mine = cards.filter((card) => card.pathId === pathId);
  return [...dueCards(mine, now), ...mine.filter((card) => !isDue(card, now)).sort((a, b) => a.dueAt - b.dueAt)];
}

export const STORE_KEY = "zn.learn.review";

export function loadCards(): Card[] {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (card): card is Card =>
        !!card && typeof card === "object" && typeof (card as Card).id === "string" && typeof (card as Card).rung === "number",
    );
  } catch {
    return [];
  }
}

export function saveCards(cards: Card[]): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(cards.slice(0, 400)));
  } catch {
    /* a full disk is not an error worth a dialog: the checklist still works */
  }
}

/** Put a card in for a step that was just marked done, or take it out when the mark is undone. */
export function meetStep(cards: Card[], input: { id: string; pathId: string; title: string; url: string }, on: boolean, now = Date.now()): Card[] {
  const existing = cards.find((card) => card.id === input.id);
  if (!on) return cards.filter((card) => card.id !== input.id);
  if (existing) return cards;
  return [...cards, newCard(input, now)];
}

/** Say the state of a card the way a person would. */
export function cardState(card: Card, now = Date.now()): string {
  const days = Math.ceil((card.dueAt - now) / DAY_MS);
  if (days <= 0) return "due now";
  if (days === 1) return "due tomorrow";
  return `due in ${days} days`;
}
