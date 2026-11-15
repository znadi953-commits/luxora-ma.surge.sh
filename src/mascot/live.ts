/* The wire between a run and the character.
 *
 * The mascot must not be built into the chat component, or it can only live there. It listens on the
 * window for one event name, and anything that runs an agent can shout on it: the dock on /agent
 * today, a background job or a second tab tomorrow.
 *
 * One name, one payload shape, no framework: `CustomEvent` is the cheapest bus a page has, and it
 * costs nothing when nobody is listening.
 */

import type { AgentEvent } from "./states";

export const MASCOT_EVENT = "zin:agent";

export type MascotSignal = AgentEvent & {
  /** where it came from, so a second source can be told apart */
  from?: string;
  /** free text shown under the character when it is a note */
  detail?: string;
};

/** Tell the character what just happened. Safe to call on the server (it does nothing there). */
export function signalAgent(signal: MascotSignal): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<MascotSignal>(MASCOT_EVENT, { detail: signal }));
}

/** Listen for it. Returns the unsubscribe function, because a React effect must return one. */
export function onAgentSignal(handler: (signal: MascotSignal) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<MascotSignal>).detail;
    if (detail && typeof detail === "object") handler(detail);
  };
  window.addEventListener(MASCOT_EVENT, listener);
  return () => window.removeEventListener(MASCOT_EVENT, listener);
}
