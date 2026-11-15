import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { currentUser } from "@/auth/current";
import { latestPlan } from "@/agent/plan";
import { activityByDay, currentDeviceId, listAssets, libraryStats, syncFromBlob, type Asset, type AssetKind } from "@/gallery";
import { buildYear, yearSentence, prettyDay } from "@/library-ui/activity";

import "@/app-shell/shell.css";
import "@/library-ui/library.css";

export const metadata: Metadata = {
  title: "Library",
  description: "Everything made on this device — images, videos, voice-overs, decks, films, sites and drafts — in one list.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const FILTERS: { id: AssetKind | "all"; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "image", label: "Images" },
  { id: "video", label: "Video" },
  { id: "audio", label: "Voice" },
  { id: "deck", label: "Decks" },
  { id: "film", label: "Films" },
  { id: "site", label: "Sites" },
  { id: "vault", label: "Vaults" },
  { id: "draft", label: "Drafts" },
];

function size(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function when(iso: string): string {
  const date = new Date(iso);
  const days = Math.round((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function Card({ asset }: { asset: Asset }) {
  const bytes = Number(asset.meta.bytes ?? 0);
  const meta = [size(bytes), when(asset.createdAt)].filter(Boolean).join(" · ");
  const preview =
    asset.kind === "image" && asset.url ? (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={asset.url} alt={asset.title || "image"} loading="lazy" />
    ) : asset.kind === "video" && asset.url ? (
      <video src={asset.url} muted playsInline preload="metadata" />
    ) : asset.kind === "audio" && asset.url ? (
      <audio src={asset.url} controls preload="none" />
    ) : (
      <span className="lib-glyph" aria-hidden>
        {asset.kind === "deck" ? "▤" : asset.kind === "film" ? "▷" : asset.kind === "vault" ? "▦" : asset.kind === "site" ? "◫" : "✎"}
      </span>
    );
  return (
    <li className="lib-card">
      <div className="lib-shot">{preview}</div>
      <div className="lib-body">
        <p className="lib-kind">{asset.kind}</p>
        <p className="lib-title">{asset.title || "(untitled)"}</p>
        <p className="lib-meta">{meta}</p>
        {asset.url ? (
          <a className="lib-link" href={asset.url} target="_blank" rel="noreferrer">
            Open
          </a>
        ) : (
          <span className="lib-link lib-link-off">saved here</span>
        )}
        {typeof asset.meta.text === "string" && asset.meta.text ? (
          <details className="lib-details">
            <summary>Read it</summary>
            <pre>{String(asset.meta.text).slice(0, 4000)}</pre>
          </details>
        ) : null}
      </div>
    </li>
  );
}

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ kind?: string; sync?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const params = await searchParams;
  const kind = (FILTERS.find((filter) => filter.id === params.kind)?.id ?? "all") as AssetKind | "all";

  /* Two keys can belong to one person: the browser's device id (what the media store and the agent
     write with) and the account's device (what an earlier browser used). Both are read. */
  const cookieDevice = await currentDeviceId();
  const devices = [...new Set([cookieDevice, user.device_id].filter((id): id is string => Boolean(id && id.trim())))];
  const primary = devices[0] ?? "";

  /* Files made before the index existed (or by a page that never recorded) are still in the blob
     store. The library files them on every unfiltered visit — idempotent, one listing call — so
     "nothing yet" can only ever mean "nothing, really", and a file made last month still shows up
     today. The filters skip it: they are a view of what this visit already indexed. */
  let synced = 0;
  if ((params.sync === "1" || !params.kind) && primary) {
    synced = await syncFromBlob(primary, user.role === "admin").catch(() => 0);
  }

  const [assets, stats, plan, activity] = await Promise.all([
    listAssets(devices, { kind, limit: 60 }),
    libraryStats(devices),
    latestPlan(primary),
    activityByDay(devices, 366).catch(() => []),
  ]);
  /* the year in squares is built here, on the server, from the same rows the list below uses */
  const year = buildYear(activity);
  void synced;

  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="library" />
      <main className="lib">
        <header className="lib-head">
          <div>
            <p className="lib-eyebrow">Library</p>
            <h1>Everything you made</h1>
            <p className="lib-sub">
              {stats.total
                ? `${stats.total} items${stats.bytes ? ` · ${size(stats.bytes)} of media` : ""}${stats.last ? ` · last one ${when(stats.last)}` : ""}, filed by this browser. Images and videos live in the blob store, decks and drafts stay in the chat — this is the index over both.`
                : "Nothing yet. Make an image, a class, a film or a draft and it lands here by itself."}
            </p>
          </div>
          <div className="lib-head-right">
            <a className="lib-sync" href="/library?sync=1">
              Sync storage
            </a>
            <div className="lib-counts">
            {stats.byKind.slice(0, 5).map((entry) => (
              <span key={entry.kind} className="lib-pill">
                {entry.n} {entry.kind}
              </span>
            ))}
            </div>
          </div>
        </header>

        {plan ? (
          <section className="lib-plan" aria-label="The job in progress">
            <p className="lib-eyebrow">Job in progress</p>
            <h2>{plan.goal}</h2>
            <ol>
              {plan.steps.map((step, index) => (
                <li key={`${step.title}-${index}`} data-state={step.state}>
                  <span className="lib-step-icon" aria-hidden>
                    {step.state === "done" ? "✔" : step.state === "doing" ? "▶" : step.state === "blocked" ? "✖" : "○"}
                  </span>
                  <span>{step.title}</span>
                  {step.note ? <em>{step.note}</em> : null}
                </li>
              ))}
            </ol>
            <p className="lib-meta">
              {plan.steps.filter((step) => step.state === "done").length}/{plan.steps.length} done · updated {when(plan.updatedAt)} · the agent moves it, you can ask it “where are we?”
            </p>
          </section>
        ) : null}

        <section className="lib-year" aria-labelledby="lib-year-title">
          <div className="lib-year-head">
            <p className="lib-eyebrow" id="lib-year-title">
              Your year in squares
            </p>
            <p className="lib-year-sub">{yearSentence(year)}</p>
          </div>
          <div className="lib-year-scroll">
            <div className="lib-year-grid" role="img" aria-label={`${year.total} things made between ${prettyDay(year.from)} and ${prettyDay(year.to)}`}>
              <div className="lib-year-months" aria-hidden>
                {year.weeks.map((_, week) => {
                  const label = year.months.find((entry) => entry.week === week);
                  return (
                    <span key={week} className="lib-year-month">
                      {label ? label.label : ""}
                    </span>
                  );
                })}
              </div>
              <div className="lib-year-weeks" aria-hidden>
                {year.weeks.map((week, index) => (
                  <div className="lib-year-week" key={index}>
                    {week.map((cell, day) =>
                      cell.day ? (
                        <span
                          key={cell.day}
                          className="lib-year-cell"
                          data-level={cell.level}
                          data-month-start={cell.monthStart ? "true" : undefined}
                          title={`${prettyDay(cell.day)} — ${cell.count ? `${cell.count} made` : "nothing"}`}
                          data-day={cell.day}
                        />
                      ) : (
                        <span key={`pad-${index}-${day}`} className="lib-year-cell" data-level="pad" />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="lib-year-foot">
            <div className="lib-year-legend" aria-hidden>
              <span>less</span>
              {[0, 1, 2, 3, 4].map((level) => (
                <span key={level} className="lib-year-cell" data-level={level} />
              ))}
              <span>more</span>
            </div>
            {year.monthTotals.length ? (
              <ul className="lib-year-months-list">
                {year.monthTotals.slice(0, 4).map((month) => (
                  <li key={month.key}>
                    <strong>{month.label}</strong> {month.count} made in {month.days} day{month.days === 1 ? "" : "s"}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </section>

        <nav className="lib-filters" aria-label="Filter by kind">
          {FILTERS.map((filter) => (
            <Link key={filter.id} href={filter.id === "all" ? "/library" : `/library?kind=${filter.id}`} aria-current={kind === filter.id ? "page" : undefined}>
              {filter.label}
            </Link>
          ))}
        </nav>

        {assets.length ? (
          <ul className="lib-grid">
            {assets.map((asset) => (
              <Card key={asset.id} asset={asset} />
            ))}
          </ul>
        ) : (
          <p className="lib-empty">
            {stats.total ? "Nothing of that kind yet." : "The library fills itself: the agent's images, videos and voice-overs, the decks from /class, the vaults from /study and every draft it writes."}
          </p>
        )}
      </main>
    </div>
  );
}
