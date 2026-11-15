"use client";

import { useEffect } from "react";

/* The last line of defence for a crash React cannot catch.

   A browser translator or an extension can take a node away from React, and React then
   throws "Failed to execute 'removeChild' on 'Node'" — sometimes while rendering (the
   error page handles that) and sometimes from a timer or an event handler, where no
   boundary ever sees it and the page silently stops working. This watches for exactly
   that sentence and reloads the page once, which puts a fresh, untranslated tree back.
   Ordinary errors (a failed request, a rejected promise) are left alone: a reload would
   throw away the user's work for nothing. */

const CRASH = /removeChild|insertBefore|not a child of this node/i;
const KEY = "zn.heal.last";
const COOLDOWN = 60_000;

function heal() {
  let last = 0;
  try {
    last = Number(window.sessionStorage.getItem(KEY) ?? 0);
  } catch {
    /* storage off: heal anyway, the cooldown simply cannot persist */
  }
  if (Date.now() - last < COOLDOWN) return;
  try {
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* nothing to record */
  }
  window.location.reload();
}

export function CrashGuard() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      if (CRASH.test(event.message || String(event.error ?? ""))) heal();
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      if (CRASH.test(String(reason?.message ?? reason ?? ""))) heal();
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
