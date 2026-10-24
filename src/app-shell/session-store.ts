"use client";

import { useEffect, useSyncExternalStore } from "react";

/* The signed-in user as the pages see it (balance, plan, role), shared by every component and
   kept fresh: any API reply carrying X-Tokens-Balance updates the balance at once, a 402 opens
   the "out of tokens" dialog, and the balance is re-read when the tab comes back. */

export type Me = {
  id: string;
  email: string;
  name: string;
  tokens: number;
  plan: string;
  planStatus: string | null;
  planRenewsAt: string | null;
  role: "user" | "admin";
  createdAt: string;
};

type State = { me: Me | null; loaded: boolean; outOfTokens: { needed?: number; balance?: number; message?: string } | null };

let state: State = { me: null, loaded: false, outOfTokens: null };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let loading: Promise<void> | null = null;
let lastLoad = 0;

export function refreshMe(force = false): Promise<void> {
  if (loading) return loading;
  if (!force && Date.now() - lastLoad < 4000) return Promise.resolve();
  loading = (async () => {
    try {
      const response = await originalFetch()("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
      const data = (await response.json().catch(() => null)) as { user?: Me | null } | null;
      set({ me: data?.user ?? null, loaded: true });
    } catch {
      set({ loaded: true });
    } finally {
      lastLoad = Date.now();
      loading = null;
    }
  })();
  return loading;
}

export function setBalance(balance: number) {
  if (!Number.isFinite(balance) || !state.me) return;
  if (state.me.tokens === balance) return;
  set({ me: { ...state.me, tokens: balance } });
}

export function showOutOfTokens(detail: State["outOfTokens"]) {
  set({ outOfTokens: detail ?? {} });
}

export function closeOutOfTokens() {
  set({ outOfTokens: null });
}

/* ----- fetch hook (installed once per page) ----- */

type GlobalFetch = typeof window & { __znFetch?: typeof fetch; __znPatched?: boolean };

function originalFetch(): typeof fetch {
  const win = window as GlobalFetch;
  return win.__znFetch ?? window.fetch.bind(window);
}

function installFetchHook() {
  const win = window as GlobalFetch;
  if (win.__znPatched) return;
  win.__znPatched = true;
  const base = window.fetch.bind(window);
  win.__znFetch = base;
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const response = await base(...args);
    try {
      const header = response.headers.get("x-tokens-balance");
      if (header !== null) setBalance(Number(header));
      if (response.status === 402) {
        response
          .clone()
          .json()
          .then((data: { code?: string; needed?: number; balance?: number; error?: string }) => {
            if (data?.code === "tokens") showOutOfTokens({ needed: data.needed, balance: data.balance, message: data.error });
          })
          .catch(() => null);
      }
    } catch {
      /* never break the caller */
    }
    return response;
  };
  window.addEventListener("zin:tokens", (event) => setBalance(Number((event as CustomEvent).detail)));
  window.addEventListener("zin:refresh", () => void refreshMe(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void refreshMe();
  });
  window.setInterval(() => {
    if (document.visibilityState === "visible") void refreshMe();
  }, 60_000);
}

export function useSession(): State {
  useEffect(() => {
    installFetchHook();
    void refreshMe();
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}
