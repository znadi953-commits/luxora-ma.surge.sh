"use client";

/* Last resort: the root layout itself failed, so nothing of the app's CSS can be relied on.
   Everything here is inline, and it still speaks the same language as the site. */

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  /* a translator or an extension rewriting the DOM under React cannot be patched in
     place: only a reload puts the tree back */
  const domCrash = /removeChild|insertBefore|not a child of this node|NotFoundError/i.test(error.message);

  return (
    <html lang="en" translate="no" className="notranslate">
      <body style={{ margin: 0, background: "#0a0a0b", color: "#eef0f0", fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif" }}>
        <main style={{ maxWidth: 640, margin: "0 auto", padding: "90px 24px" }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "#d1fe17", color: "#141a02", display: "grid", placeItems: "center", fontSize: 26, fontWeight: 800 }}>
            Z
          </div>
          <h1 style={{ fontSize: 30, margin: "26px 0 8px", letterSpacing: "-0.02em" }}>Zin could not start this page</h1>
          <p style={{ color: "#a9afb0", lineHeight: 1.6, margin: 0 }}>
            {domCrash
              ? "The browser translated or rewrote part of the page while it was loading. Reloading puts it back together — nothing you made is lost."
              : "Something failed before the page could load. Reload, and if it happens again the id below tells support where."}
          </p>
          <p style={{ color: "#8b9294", lineHeight: 1.7, margin: "10px 0 0", fontSize: 13.5 }} dir="rtl" lang="ar">
            Rien de cassé n'a été enregistré — rechargez la page.
          </p>
          {error.digest ? (
            <p style={{ color: "#7d8587", fontSize: 13, marginTop: 14 }}>
              Error id: <code>{error.digest}</code>
            </p>
          ) : null}
          <div style={{ display: "flex", gap: 10, marginTop: 24, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => (domCrash ? window.location.reload() : reset())}
              style={{ padding: "10px 18px", borderRadius: 10, border: 0, background: "#d1fe17", color: "#141a02", fontWeight: 650, cursor: "pointer" }}
            >
              Reload
            </button>
            <a
              href="/home"
              style={{ padding: "10px 18px", borderRadius: 10, border: "1px solid rgba(255,255,255,.12)", color: "#eef0f0", textDecoration: "none" }}
            >
              Home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
