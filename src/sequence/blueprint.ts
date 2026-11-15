/* The email blueprint — the facts, with no words in them.
 *
 * This file exists because of a picture a client sent: a funnel map, eighteen circles and a dozen
 * arrows, drawn as if you needed an app. The structure under the picture is real and worth having;
 * half of its branches are things we will not write. So the map is here as DATA: which stage, which
 * trigger, which e-mail, how long the writing takes, and — for every stage — whether it can actually
 * be made to fire here or needs the client's own automation.
 *
 * The words live in copy.ts, one block per language, checked by TypeScript: a stage added here and
 * not named there fails the build instead of shipping an empty card.
 *
 * The honest unit is MINUTES OF WRITING, not "conversion uplift". Nobody can promise the second one
 * before the first one exists.
 */

export type StageId = "capture" | "opening" | "offer" | "silence" | "after" | "upsell";

export type EmailId =
  | "welcome"
  | "story"
  | "proof"
  | "value"
  | "offerLetter"
  | "objection"
  | "missed"
  | "goodbye"
  | "onboard"
  | "checkin"
  | "ask"
  | "nextOffer";

export type Lane = "main" | "recovery" | "post";

/** studio = we write it and it leaves from the client's own key; esp = the trigger needs automation. */
export type Build = "studio" | "esp";

export type Stage = {
  id: StageId;
  lane: Lane;
  needs: Build;
  /** in the order they would be sent */
  emails: EmailId[];
  /** the fallback when the trigger cannot be automated — always available, always slower */
  manual: boolean;
};

export const STAGES: Stage[] = [
  { id: "capture", lane: "main", needs: "studio", emails: ["welcome"], manual: true },
  { id: "opening", lane: "main", needs: "studio", emails: ["story", "proof", "value"], manual: true },
  { id: "offer", lane: "main", needs: "studio", emails: ["offerLetter", "objection"], manual: true },
  /* the only stage whose trigger is a real behaviour (a click): ours cannot see it, the client's
     provider can. Written by us, fired by them — that is the honest split. */
  { id: "silence", lane: "recovery", needs: "esp", emails: ["missed", "goodbye"], manual: true },
  { id: "after", lane: "post", needs: "studio", emails: ["onboard", "checkin", "ask"], manual: true },
  { id: "upsell", lane: "post", needs: "studio", emails: ["nextOffer"], manual: true },
];

/** minutes of writing per e-mail — the number the price is actually built on */
export const MINUTES: Record<EmailId, number> = {
  welcome: 40,
  story: 60,
  proof: 45,
  value: 50,
  offerLetter: 55,
  objection: 55,
  missed: 35,
  goodbye: 25,
  onboard: 50,
  checkin: 25,
  ask: 25,
  nextOffer: 40,
};

export type GoalId = "vente" | "rdv" | "fidelite";

export type Goal = {
  id: GoalId;
  /** the stages that actually fire for this goal, in order */
  path: StageId[];
  /** the part of the path that carries the money — highlighted, because that is the question */
  money: StageId[];
};

export const GOALS: Goal[] = [
  { id: "vente", path: ["capture", "opening", "offer", "silence", "upsell"], money: ["offer"] },
  { id: "rdv", path: ["capture", "opening", "offer", "silence"], money: ["offer"] },
  { id: "fidelite", path: ["after", "upsell"], money: ["upsell"] },
];

/** stages on a goal's path */
export function onPath(goal: GoalId, stage: StageId): boolean {
  return (GOALS.find((entry) => entry.id === goal)?.path ?? []).includes(stage);
}

/** every e-mail the chosen goal actually sends */
export function emailsFor(goal: GoalId): EmailId[] {
  const path = GOALS.find((entry) => entry.id === goal)?.path ?? [];
  return STAGES.filter((stage) => path.includes(stage.id)).flatMap((stage) => stage.emails);
}

/** writing time, in minutes, for the e-mails on the path */
export function minutesFor(goal: GoalId): number {
  return emailsFor(goal).reduce((total, id) => total + MINUTES[id], 0);
}

export const TOTAL_EMAILS = STAGES.reduce((total, stage) => total + stage.emails.length, 0);

/* The three branches of the original map that we will not write, each kept in the page as a refusal
 * with its reason. A studio that shows only what it does is a brochure; showing the line is the
 * difference between a plan and a pitch. */
export type RefusalId = "resend" | "fear" | "pixel";

export const REFUSALS: { id: RefusalId; from: string }[] = [
  { id: "resend", from: "« Did you receive it? »" },
  { id: "fear", from: "« Fear Factor »" },
  { id: "pixel", from: "« Visited more than 3 times »" },
];
