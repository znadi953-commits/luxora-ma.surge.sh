"use client";

import { useEffect, useMemo, useState } from "react";

import { matchLine, watchOptions, type Match } from "@/sports/matches";

/* /match — the window that opens itself onto the match.
 *
 * The server hands over the day's list already ranked; this file only does the two things a server
 * cannot: count down to kick-off in the person's own second, and refresh a live score while they
 * watch. The chosen match is `chosenId`, or the first row when nothing was named — that fallback is
 * the whole point of the task: say "I want to watch today's match", and the window is already on it.
 */

type Day = { date: string; source: string; note: string };

const time = (iso: string) =>
  iso
    ? new Date(iso).toLocaleTimeString("fr-MA", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" })
    : "—";

function until(iso: string, now: number) {
  const gap = new Date(iso).getTime() - now;
  if (!Number.isFinite(gap)) return "";
  const abs = Math.abs(gap);
  const h = Math.floor(abs / 3_600_000);
  const m = Math.floor((abs % 3_600_000) / 60_000);
  const body = h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
  return gap > 0 ? `b9a ${body}` : `bda ${body} hadi`;
}

export default function MatchClient({
  day,
  matches,
  chosenId,
  league,
  from,
}: {
  day: Day;
  matches: Match[];
  chosenId: string | null;
  league: string | null;
  from: string;
}) {
  const [rows, setRows] = useState<Match[]>(matches);
  const [id, setId] = useState<string | null>(chosenId ?? matches[0]?.id ?? null);
  const [now, setNow] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const chosen = useMemo(() => rows.find((row) => row.id === id) ?? rows[0] ?? null, [rows, id]);
  const options = chosen ? watchOptions(chosen) : [];

  /* the clock starts in the browser only: a countdown rendered on the server would be wrong on
     arrival and would hydrate into a mismatch */
  useEffect(() => {
    setNow(Date.now());
    const beat = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(beat);
  }, []);

  /* a live score is only worth showing fresh: one quiet re-read a minute, and only while the page
     is visible — nothing polls in a tab nobody is looking at */
  useEffect(() => {
    const some = rows.some((row) => row.live);
    if (!some) return;
    const beat = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetch(`/api/match${league ? `?league=${encodeURIComponent(league)}` : ""}`)
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { matches?: Match[] } | null) => {
          if (data?.matches?.length) {
            setRows(data.matches.slice(0, 14));
            setTick((value) => value + 1);
          }
        })
        .catch(() => undefined);
    }, 60_000);
    return () => clearInterval(beat);
  }, [rows, league]);

  if (!chosen) {
    return (
      <main className="mt-page">
        <div className="mt-empty">
          <h1>Aucun match aujourd’hui</h1>
          <p>{day.note}</p>
        </div>
      </main>
    );
  }

  const live = chosen.live;
  const finished = chosen.state === "post";
  const countdown = now === null ? "" : until(chosen.kickoff, now);
  /* ESPN sends 0–0 for a match that has not kicked off. Showing that is a lie about a game nobody
     has played: before kick-off the window says "vs" and counts down instead. */
  const score =
    chosen.state === "pre" || chosen.score.home === null || chosen.score.away === null
      ? null
      : `${chosen.score.home} – ${chosen.score.away}`;

  return (
    <main className="mt-page" data-from={from} data-tick={tick}>
      <header className="mt-head">
        <div>
          <p className="mt-kicker">
            {day.date} · {chosen.league.name}
            {live ? <span className="mt-live"> · LIVE</span> : null}
          </p>
          <h1>Le match du jour</h1>
        </div>
        <p className="mt-source">
          {day.source}
          <br />
          {live ? "Le score se met à jour chaque minute" : "Les rencontres se mettent à jour chaque minute"}
        </p>
      </header>

      <section className="mt-card" aria-live="polite">
        <div className="mt-teams">
          <div className="mt-team">
            <span className="mt-name">{chosen.home}</span>
            <span className="mt-side">domicile</span>
          </div>
          <div className="mt-middle">
            {score ? <strong className="mt-score">{score}</strong> : <strong className="mt-vs">vs</strong>}
            <span className="mt-clock">
              {live ? chosen.clock || "maintenant" : finished ? "terminé" : `${time(chosen.kickoff)} · ${countdown}`}
            </span>
          </div>
          <div className="mt-team">
            <span className="mt-name">{chosen.away}</span>
            <span className="mt-side">extérieur</span>
          </div>
        </div>

        <p className="mt-line">{matchLine(chosen)}</p>
        {chosen.venue ? <p className="mt-venue">{chosen.venue}</p> : null}

        <div className="mt-actions">
          {options.map((option) => (
            <a
              key={option.url}
              className={`mt-go mt-${option.kind}`}
              href={option.url}
              target="_blank"
              rel="noreferrer noopener"
              data-kind={option.kind}
            >
              {option.label}
              <span aria-hidden>↗</span>
            </a>
          ))}
        </div>

        <p className="mt-honest">
          Zin ne diffuse aucun match : il vous mène à la page officielle et aux chaînes qui détiennent les
          droits. Si le match n’est pas diffusé dans votre pays, la page officielle vous le dira.
        </p>
      </section>

      {rows.length > 1 ? (
        <section className="mt-list" aria-label="Matches today">
          <h2>Les autres matchs du jour</h2>
          <ul>
            {rows
              .filter((row) => row.id !== chosen.id)
              .map((row) => (
                <li key={row.id}>
                  <button type="button" className="mt-row" onClick={() => setId(row.id)} data-id={row.id}>
                    <span className="mt-row-time">{row.live ? row.clock || "LIVE" : time(row.kickoff)}</span>
                    <span className="mt-row-teams">
                      {row.home} <b>–</b> {row.away}
                    </span>
                    <span className="mt-row-league">{row.league.short}</span>
                    <span className="mt-row-where">
                      {row.state === "in" || row.state === "post"
                        ? `${row.score.home ?? 0}–${row.score.away ?? 0}`
                        : row.broadcasters[0] ?? "rasmi"}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
          {day.note ? <p className="mt-note">{day.note}</p> : null}
        </section>
      ) : null}
    </main>
  );
}
