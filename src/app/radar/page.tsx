import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { RADAR, RADAR_COUNTS, VERDICT_LABELS, type Verdict } from "@/agent/repo-radar";

import "@/app-shell/shell.css";

export const metadata: Metadata = {
  title: "The list, answered",
  description:
    "Every repository on the pasted list, with the honest verdict for this site: already here, built in now, the idea adopted in our own code, or not here and why.",
  robots: { index: false, follow: false },
};

const ORDER: Verdict[] = ["added", "have", "method", "no"];

const TONE: Record<Verdict, { bg: string; fg: string }> = {
  added: { bg: "#d9f2e0", fg: "#0d5c2c" },
  have: { bg: "#dfe9fb", fg: "#1a3f7a" },
  method: { bg: "#f6e8cf", fg: "#6b4708" },
  no: { bg: "#eeeae1", fg: "#5b5346" },
};

export default function RadarPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="radar" />
      <main style={{ maxWidth: 1080, margin: "0 auto", padding: "34px 18px 70px" }}>
        <header style={{ borderBottom: "2px solid var(--line-2, #d8d2c4)", paddingBottom: 16, marginBottom: 22 }}>
          <p style={{ margin: 0, fontSize: 12, letterSpacing: ".12em", textTransform: "uppercase", opacity: 0.6 }}>
            {RADAR_COUNTS.total} repositories · one verdict each
          </p>
          <h1 style={{ margin: "8px 0 6px", fontSize: 30, lineHeight: 1.2 }}>The list, answered</h1>
          <p style={{ margin: 0, maxWidth: 760, opacity: 0.75, fontSize: 15 }}>
            Nothing here is copied. “Built in now” means the capability was taken from that list and written in this
            site&apos;s own code; “not here” means it cannot run on a free plan, or should not run at all — the row says
            which. A project being excellent and being useless to this site are not contradictions.
          </p>
        </header>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 26 }}>
          {ORDER.map((verdict) => (
            <span
              key={verdict}
              style={{
                fontSize: 13,
                padding: "6px 11px",
                borderRadius: 999,
                background: TONE[verdict].bg,
                color: TONE[verdict].fg,
                fontWeight: 600,
              }}
            >
              {VERDICT_LABELS[verdict]} · {RADAR_COUNTS[verdict]}
            </span>
          ))}
        </div>

        {ORDER.map((verdict) => {
          const rows = RADAR.filter((row) => row.verdict === verdict).sort((a, b) => b.stars - a.stars);
          return (
            <section key={verdict} style={{ marginBottom: 34 }}>
              <h2 style={{ fontSize: 19, margin: "0 0 10px" }}>
                {VERDICT_LABELS[verdict]} <span style={{ opacity: 0.5, fontWeight: 400 }}>({rows.length})</span>
              </h2>
              <div style={{ display: "grid", gap: 8 }}>
                {rows.map((row, index) => (
                  <article
                    key={`${row.repo}-${index}`}
                    data-verdict={verdict}
                    style={{
                      border: "1px solid var(--line-2, #e2dccd)",
                      borderRadius: 10,
                      padding: "11px 14px",
                      background: "var(--s1, #fff)",
                    }}
                  >
                    <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                      <a
                        href={`https://github.com/${row.repo}`}
                        style={{ fontWeight: 650, fontSize: 14.5, textDecoration: "none" }}
                      >
                        {row.repo}
                      </a>
                      <span style={{ fontSize: 12, opacity: 0.5 }}>{row.stars.toLocaleString("en-US")} ★</span>
                    </div>
                    <p style={{ margin: "4px 0 2px", fontSize: 13.5, opacity: 0.72 }}>{row.what}</p>
                    <p style={{ margin: 0, fontSize: 13.5 }}>{row.here}</p>
                  </article>
                ))}
              </div>
            </section>
          );
        })}

        <footer style={{ borderTop: "1px solid var(--line-2, #d8d2c4)", paddingTop: 14, fontSize: 13, opacity: 0.7 }}>
          The agent answers from this same table: ask it about any of these names and it will say what happened here.
          The command book lives at <a href="/commands">/commands</a>; the paths at <a href="/learn">/learn</a>.
        </footer>
      </main>
    </div>
  );
}
