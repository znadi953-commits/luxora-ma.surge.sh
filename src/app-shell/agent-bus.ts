/* The wire between the Copilot bar and the workbench.
 *
 * Two components on /agent have to act like one machine: the bar listens (voice, chips, typing)
 * and the workbench runs the app's existing agent — the same `/api/agent` stream, the same tools
 * and the same timeline it always had. Rewriting that loop a second time inside the bar would
 * give two agents that drift apart, so the bar sends the task over this wire instead, and the
 * workbench answers back when it has something to say.
 *
 * Browser events, not a store: nothing needs to be shared at first render, and the bar keeps
 * working on its own if the workbench was never mounted.
 */

export const AGENT_RUN = "zin:agent-run";
export const AGENT_SAID = "zin:agent-said";
export const AGENT_BUSY = "zin:agent-busy";

export type RunDetail = { text: string; from: "voice" | "chip" | "type" };

function emit<T>(name: string, detail: T): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<T>(name, { detail }));
}

function listen<T>(name: string, handler: (detail: T) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const wrapped = (event: Event) => handler((event as CustomEvent<T>).detail);
  window.addEventListener(name, wrapped);
  return () => window.removeEventListener(name, wrapped);
}

/** The bar hands a task to the real agent. */
export function askAgent(text: string, from: RunDetail["from"]): void {
  emit<RunDetail>(AGENT_RUN, { text, from });
}
export function onAgentRun(handler: (detail: RunDetail) => void): () => void {
  return listen<RunDetail>(AGENT_RUN, handler);
}

/** The agent finished: the answer the bar should read out loud. */
export function agentSaid(text: string, ok: boolean): void {
  emit(AGENT_SAID, { text, ok });
}
export function onAgentSaid(handler: (detail: { text: string; ok: boolean }) => void): () => void {
  return listen<{ text: string; ok: boolean }>(AGENT_SAID, handler);
}

/** The agent started or stopped working, so the fox and the orb can say so. */
export function agentBusy(busy: boolean): void {
  emit(AGENT_BUSY, { busy });
}
export function onAgentBusy(handler: (detail: { busy: boolean }) => void): () => void {
  return listen<{ busy: boolean }>(AGENT_BUSY, handler);
}
