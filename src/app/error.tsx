"use client";

import { useEffect, useState } from "react";

import { Icons } from "@/app-shell/icons";

import "@/app/base.css";
import "@/app-shell/shell.css";

/* A page that threw. Instead of Next's white crash screen: the brand, a plain sentence,
   the error id for support, and buttons that actually recover.

   The most common crash here is a browser translator or an extension rewriting the DOM
   under React ("Failed to execute 'removeChild'"). That one cannot be repaired in place —
   the nodes React remembers are gone — so this page reloads itself once and the visitor
   lands back on a working page instead of a dead end. */

const DOM_CRASH = /removeChild|insertBefore|not a child of this node|NotFoundError/i;
const HEAL_KEY = "zn.heal.last";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [healing, setHealing] = useState(false);

  useEffect(() => {
    console.error("[zin] page error", error);
  }, [error]);

  useEffect(() => {
    if (!DOM_CRASH.test(error.message)) return;
    let last = 0;
    try {
      last = Number(window.sessionStorage.getItem(HEAL_KEY) ?? 0);
    } catch {
      /* storage off: still heal, once per mount */
    }
    /* one silent recovery a minute — a loop would be worse than the error */
    if (Date.now() - last < 60_000) return;
    setHealing(true);
    try {
      window.sessionStorage.setItem(HEAL_KEY, String(Date.now()));
    } catch {
      /* nothing to record */
    }
    const timer = window.setTimeout(() => window.location.reload(), 1200);
    return () => window.clearTimeout(timer);
  }, [error]);

  const technical = error.message && !/minified|hydration|chunk/i.test(error.message) ? error.message : "";

  return (
    <div className="zn">
      <main className="zn-page" style={{ maxWidth: 720, paddingTop: 90 }}>
        <div style={{ fontSize: 13, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--warn)", fontWeight: 650 }}>
          {healing ? "Recovering" : "Something broke"}
        </div>
        <h1 className="zn-h1" style={{ margin: "10px 0 10px", fontSize: 32 }}>
          {healing ? "Reloading the page for you…" : "This page hit an error"}
        </h1>
        <p className="zn-sub">
          {healing
            ? "The browser translated or rewrote part of the page while it was working, which this app cannot survive. Reloading puts it back together — nothing you made is lost."
            : "Nothing was charged for a job that did not finish. Reload the page — your work is saved: everything you made is in the Library, and every agent run is in Checkpoints."}
        </p>
        <p className="zn-faint" dir="rtl" lang="ar" style={{ marginTop: 10, fontSize: 13.5, lineHeight: 1.7 }}>
          Rien de cassé n'a été enregistré — le travail terminé reste dans la bibliothèque et dans les Checkpoints. Rechargez la page et vous repartez.
        </p>
        {technical ? (
          <pre
            style={{
              margin: "18px 0 0",
              padding: "12px 14px",
              borderRadius: 12,
              border: "1px solid var(--line)",
              background: "var(--s1)",
              color: "var(--tx2)",
              fontSize: 12.5,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {technical}
          </pre>
        ) : null}
        {error.digest ? (
          <p className="zn-faint" style={{ marginTop: 12, fontSize: 12.5 }}>
            Error id: <code>{error.digest}</code>
          </p>
        ) : null}
        <div className="zn-row" style={{ gap: 10, marginTop: 22, flexWrap: "wrap" }}>
          <button
            type="button"
            className="zn-btn zn-btn-primary"
            onClick={() => {
              if (!healing) window.location.reload();
            }}
          >
            <Icons.sparkles /> Reload the page
          </button>
          <button type="button" className="zn-btn" onClick={() => reset()}>
            Try again without reloading
          </button>
          <a className="zn-btn" href="/library">
            <Icons.clip /> My library
          </a>
          <a className="zn-btn" href="/home">
            <Icons.home /> Home
          </a>
        </div>
      </main>
    </div>
  );
}
