import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { fetchMatchday, filterByLeague } from "@/sports/matches";
import MatchClient from "@/sports-ui/match-client";

import "@/app-shell/shell.css";
import "@/sports-ui/match.css";

/* The match window: what is on, when it starts, where to watch it.
 *
 * The point of this screen is that nobody has to pick anything after saying "I want to watch today's
 * match". The page reads `?id=`; when there is no id it lands by itself on the first match worth
 * watching (live first, then the biggest league, then the nearest kick-off). Everything is keyless:
 * the fixture list is ESPN's public scoreboard, the buttons go to the competition's own page and to
 * the broadcaster the feed names. No stream is scraped and none is linked — a match is watched where
 * its rights say it is watched, and the page says that plainly instead of pretending.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Match l-yom",
  description: "Ce qui se joue aujourd’hui : l’heure, les chaînes et le lien officiel. Sans rien chercher.",
  robots: { index: false, follow: false },
};

export default async function MatchPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; league?: string; date?: string; from?: string }>;
}) {
  const params = await searchParams;
  const day = await fetchMatchday(params.date ? { date: params.date } : {}).catch(() => null);

  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="match" />
      {day ? (
        <MatchClient
          day={{ date: day.date, source: day.source, note: day.note }}
          matches={params.league ? filterByLeague(day, params.league) : day.matches.slice(0, 14)}
          chosenId={params.id ?? null}
          league={params.league ?? null}
          from={params.from ?? "direct"}
        />
      ) : (
        <main className="mt-page">
          <div className="mt-empty">
            <h1>Ma lqitch l-match l-yom</h1>
            <p>Le flux des rencontres ne répond pas pour l’instant. Réessayez dans un moment — le lien officiel, lui, est toujours là.</p>
          </div>
        </main>
      )}
    </div>
  );
}
