/* What the character knows, and what makes it change its face.
 *
 * The piece the owner sent lists nine behaviours — working, thinking, upload, hit, dizzy, question,
 * error, done, dance — and the sentence under them is the point: *every state has its own movement,
 * so the client knows instantly whether the agent is alright.* A mascot that only looks cute is a
 * sticker; a mascot that reports the run is a status light you can read from across the room.
 *
 * Mochi's author gets those states from a hook script over a socket: the coding agent fires an event,
 * the app changes the face. We have the same channel already — `/api/agent` streams `status`, `step`,
 * `result`, `note`, `grade`, `error`, `done` — so the map below is the whole integration, kept pure
 * and testable instead of buried in a switch inside a component.
 *
 * Two rules:
 *   · the state always describes something that really happened, never a mood we invented;
 *   · when two events disagree, the more serious one wins (an error beats a step, a blocked grade
 *     beats a finished one) — a happy face over a failed run is a lie with a smile.
 */

export type MascotState =
  | "idle"
  | "think"
  | "work"
  | "load"
  | "hit"
  | "dizzy"
  | "ask"
  | "error"
  | "done"
  | "party";

/** Every state, in the order the gallery shows them. */
export const MASCOT_STATES: MascotState[] = ["idle", "think", "work", "load", "hit", "dizzy", "ask", "error", "done", "party"];

/** What the state means, in Darija and in English, for the caption under the character. */
export const STATE_TEXT: Record<MascotState, { ar: string; en: string }> = {
  idle: { ar: "راقد", en: "idle" },
  think: { ar: "كيفكر", en: "thinking" },
  work: { ar: "كيخدم", en: "working" },
  load: { ar: "كيطلع", en: "uploading" },
  hit: { ar: "ضربة", en: "hit" },
  dizzy: { ar: "دايخ", en: "dizzy" },
  ask: { ar: "سؤال", en: "needs you" },
  error: { ar: "مشكل", en: "error" },
  done: { ar: "سالا", en: "done" },
  party: { ar: "فرحان", en: "celebrating" },
};

/** How serious a state is; when events arrive together, the highest wins. */
const WEIGHT: Record<MascotState, number> = {
  idle: 0,
  think: 1,
  work: 2,
  load: 3,
  ask: 4,
  party: 4,
  done: 5,
  hit: 6,
  dizzy: 7,
  error: 8,
};

export function weightOf(state: MascotState): number {
  return WEIGHT[state];
}

/** The more serious of two states — the rule that keeps a smile off a failed run. */
export function worse(a: MascotState, b: MascotState): MascotState {
  return weightOf(b) > weightOf(a) ? b : a;
}

/** One streamed event from `/api/agent`, reduced to something the character can wear. */
export type AgentEvent = {
  type?: string;
  text?: string;
  note?: string;
  ok?: boolean;
  verdict?: string;
  hedged?: boolean;
  score?: number;
};

/**
 * The face for one event, or null when the event says nothing about the state of the run.
 *
 * `delta` and `answer` return null on purpose: the answer arriving is not a mood, and letting it
 * reset the face would make a long answer blink back to idle halfway through.
 */
export function stateForEvent(event: AgentEvent): MascotState | null {
  switch (event.type) {
    case "status":
      return "think";
    case "step":
      return "work";
    case "result":
      /* a tool that failed is a hit, not a step — the person should see the difference */
      return event.ok === false ? "hit" : "work";
    case "note":
      /* a note is the site asking the person to read something (a masked secret, a blocked call,
         a re-ordered model). That is "needs you", not "still working". */
      return event.note ? "ask" : null;
    case "grade":
      if (event.verdict === "block") return "error";
      if (event.verdict === "hedge" || event.hedged) return "dizzy";
      return "party";
    case "error":
      return "error";
    case "done":
      return "done";
    case "token":
    case "tokens":
    case "model":
    case "delta":
    case "answer":
      return null;
    default:
      return null;
  }
}

/** A whole run, folded into one face. */
export function stateOfRun(events: AgentEvent[]): MascotState {
  let state: MascotState = "idle";
  for (const event of events) {
    const next = stateForEvent(event);
    if (next) state = worse(state, next);
  }
  return state;
}

/** What each state does on screen. Read by the gallery and by the audit; never by the renderer,
 *  which is why a state with no movement would fail the audit rather than pass silently. */
export const MOTION: Record<MascotState, { id: string; ms: number; what: string }> = {
  idle: { id: "breathe", ms: 3800, what: "the body breathes, the eyes blink every few seconds" },
  think: { id: "tilt", ms: 2600, what: "a slow tilt with three dots going round above the head" },
  work: { id: "orbit", ms: 2400, what: "a ring orbits the body — something is running" },
  load: { id: "rise", ms: 1500, what: "an arrow climbs and a bar fills, then starts again" },
  hit: { id: "squash", ms: 420, what: "the body squashes flat and springs back, twice" },
  dizzy: { id: "wobble", ms: 1400, what: "the body sways and the eyes turn into spirals" },
  ask: { id: "bob", ms: 1800, what: "a question mark bobs above the head" },
  error: { id: "shake", ms: 520, what: "a short shake with two red marks" },
  done: { id: "pop", ms: 900, what: "a pop with a ring going out and a check" },
  party: { id: "confetti", ms: 2000, what: "dots orbit the body while it bounces" },
};
