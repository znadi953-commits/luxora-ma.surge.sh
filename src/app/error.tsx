"use client";

import { useEffect } from "react";

import { Icons } from "@/app-shell/icons";

import "@/app/base.css";
import "@/app-shell/shell.css";

/* A page that threw. Instead of Next's white crash screen: the brand, a plain sentence, the
   error id for support, and two working buttons (try again, go home). */

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[zin] page error", error);
  }, [error]);

  const message = error.message && !/minified|hydration|chunk/i.test(error.message) ? error.message : "";

  return (
    <div className="zn">
      <main className="zn-page" style={{ maxWidth: 720, paddingTop: 90 }}>
        <div style={{ fontSize: 13, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--warn)", fontWeight: 650 }}>
          Something broke
        </div>
        <h1 className="zn-h1" style={{ margin: "10px 0 10px", fontSize: 32 }}>
          This page hit an error
        </h1>
        <p className="zn-sub">
          Nothing was charged for a job that did not finish. Try again — if it keeps happening, send the id below to support.
        </p>
        {message ? (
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
            {message}
          </pre>
        ) : null}
        {error.digest ? (
          <p className="zn-faint" style={{ marginTop: 12, fontSize: 12.5 }}>
            Error id: <code>{error.digest}</code>
          </p>
        ) : null}
        <div className="zn-row" style={{ gap: 10, marginTop: 22, flexWrap: "wrap" }}>
          <button type="button" className="zn-btn zn-btn-primary" onClick={() => reset()}>
            <Icons.sparkles /> Try again
          </button>
          <a className="zn-btn" href="/home">
            <Icons.home /> Home
          </a>
        </div>
      </main>
    </div>
  );
}
