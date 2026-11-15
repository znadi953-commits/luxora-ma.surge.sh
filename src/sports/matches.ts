/* Today's football, and the way to it.
 *
 * The ask that produced this was short and practical: "I say: I want to watch today's match, open the
 * window and take me straight to it." So Zin needs three things and no more:
 *
 *   1. what is on today — fixtures, leagues, kick-off times, and where it is broadcast;
 *   2. a way to take the person THERE in one move — a link that opens the match itself;
 *   3. and honesty about the last step: Zin never embeds an unofficial stream. It takes a person to
 *      the official page of the broadcaster or the competition, and says which one it is.
 *
 * The data is ESPN's public scoreboard — keyless, no account, the same JSON their own site reads. It
 * is normalised here once, so every caller (the page, the agent, the face) sees one shape.
 */

export type Match = {
  id: string;
  league: { id: string; name: string; short: string };
  home: string;
  away: string;
  /** ISO instant */
  kickoff: string;
  /** pre | in | post — and the minute when it is being played */
  state: "pre" | "in" | "post";
  detail: string;
  clock: string;
  score: { home: number | null; away: number | null };
  venue: string;
  /** who is showing it, in the feed's own words */
  broadcasters: string[];
  /** the competition's own page for this match */
  page: string;
  /** true when a match is being played right now */
  live: boolean;
};

export type Matchday = {
  /** the civil date the answer is about */
  date: string;
  /** where the data came from, and that it is public */
  source: string;
  matches: Match[];
  /** which leagues are in the list, in the order they are ranked */
  leagues: { id: string; name: string; count: number }[];
  /** the phrase to search a broadcaster's own site when the feed names none */
  note: string;
};

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard";

/** League names by ESPN's own id, from their public league list. Names are facts; the ids are the
 *  feed's, and an id we do not know is shown as "Football" rather than invented. */
const LEAGUES: Record<string, { name: string; short: string }> = {
  "606": { name: "FIFA World Cup", short: "World Cup" },
  "5501": { name: "FIFA Club World Cup", short: "Club WC" },
  "775": { name: "UEFA Champions League", short: "UCL" },
  "776": { name: "UEFA Europa League", short: "UEL" },
  "2395": { name: "UEFA Nations League", short: "Nations" },
  "700": { name: "Premier League", short: "PL" },
  "740": { name: "LALIGA", short: "LALIGA" },
  "730": { name: "Serie A", short: "Serie A" },
  "720": { name: "Bundesliga", short: "Bundesliga" },
  "710": { name: "Ligue 1", short: "Ligue 1" },
  "715": { name: "Primeira Liga", short: "Primeira" },
  "725": { name: "Eredivisie", short: "Eredivisie" },
  "3946": { name: "Süper Lig", short: "Süper Lig" },
  "735": { name: "Scottish Premiership", short: "Sco. Prem" },
  "3901": { name: "Belgian Pro League", short: "Pro League" },
  "3914": { name: "League Championship", short: "Championship" },
  "3920": { name: "English Carabao Cup", short: "Carabao" },
  "3918": { name: "FA Cup", short: "FA Cup" },
  "3951": { name: "Copa del Rey", short: "Copa" },
  /* the women's game, in its own names — a fixture list that calls these "Football" is worse than
     one that names them */
  "19483": { name: "UEFA Women's Champions League", short: "UWCL" },
  "24079": { name: "UEFA Women's Europa Cup", short: "UWEC" },
  "23390": { name: "English WSL Players Cup", short: "WSL Cup" },
  "3954": { name: "DFB Pokal", short: "Pokal" },
  "3957": { name: "KNVB Beker", short: "Beker" },
  "770": { name: "MLS", short: "MLS" },
  "760": { name: "Liga MX", short: "Liga MX" },
  "745": { name: "Liga Profesional", short: "Argentina" },
  "630": { name: "Brasileirão", short: "Brasil" },
  "21231": { name: "Saudi Pro League", short: "Saudi" },
  "2391": { name: "CAF Champions League", short: "CAF CL" },
  "3902": { name: "AFC Champions League Elite", short: "AFC CL" },
  "2466": { name: "AFC Champions League Two", short: "AFC Cup" },
};

/** The leagues a person in Morocco is most likely to be asking about, first. Ranking is by how
 *  likely it is the person means THIS match when they say "the match today". */
const PRIORITY = ["606", "775", "776", "2391", "700", "740", "730", "720", "710", "5501", "21231", "770", "760", "3920", "3951"];

function leagueOf(uid: string): { id: string; name: string; short: string } {
  const id = uid.split("~").find((part) => part.startsWith("l:"))?.slice(2) ?? "";
  const known = LEAGUES[id];
  return { id, name: known?.name ?? "Football", short: known?.short ?? "Football" };
}

type EspnTeam = { team?: { displayName?: string; shortDisplayName?: string; name?: string } };
type EspnEvent = {
  id?: string;
  date?: string;
  competitions?: {
    uid?: string;
    status?: { type?: { state?: string; detail?: string; shortDetail?: string }; displayClock?: string };
    competitors?: (EspnTeam & { homeAway?: string; score?: string; winner?: boolean })[];
    venue?: { fullName?: string };
    broadcasts?: { names?: string[] }[];
  }[];
  links?: { href?: string; rel?: string[] }[];
};

/** One event of the feed, in our shape. Pure, so the rules below are testable without a network. */
export function normaliseEvent(event: EspnEvent): Match | null {
  const competition = event.competitions?.[0];
  const competitors = competition?.competitors ?? [];
  const home = competitors.find((row) => row.homeAway === "home") ?? competitors[0];
  const away = competitors.find((row) => row.homeAway === "away") ?? competitors[1];
  if (!event.id || !home?.team?.displayName || !away?.team?.displayName) return null;
  const state = competition?.status?.type?.state;
  const link = (event.links ?? []).find((row) => row.rel?.includes("event"))?.href ?? (event.links ?? [])[0]?.href ?? "";
  return {
    id: event.id,
    league: leagueOf(competition?.uid ?? ""),
    home: home.team.displayName,
    away: away.team.displayName,
    kickoff: event.date ?? "",
    state: state === "in" ? "in" : state === "post" ? "post" : "pre",
    detail: competition?.status?.type?.shortDetail ?? competition?.status?.type?.detail ?? "",
    clock: competition?.status?.displayClock ?? "",
    score: {
      home: home.score !== undefined && home.score !== "" ? Number(home.score) : null,
      away: away.score !== undefined && away.score !== "" ? Number(away.score) : null,
    },
    venue: competition?.venue?.fullName ?? "",
    broadcasters: [...new Set((competition?.broadcasts ?? []).flatMap((row) => row.names ?? []))].slice(0, 3),
    page: link,
    live: state === "in",
  };
}

/** Rank what a person probably means: a match being played beats a big league, which beats a small
 *  one, and a kick-off still to come beats one that finished. */
export function rankMatches(matches: Match[], now = new Date()): Match[] {
  const weight = (match: Match) => {
    let score = 0;
    /* a match being played wins over everything: if something is on right now, that is the match
       somebody means when they say "today's match" — a bigger league tomorrow is not */
    if (match.live) return 1000 + (match.league.id ? 40 - Math.max(0, PRIORITY.indexOf(match.league.id)) : 0);
    if (match.state === "pre" && Date.parse(match.kickoff) > now.getTime()) score += 60;
    else if (match.state === "pre") score += 45;
    const place = PRIORITY.indexOf(match.league.id);
    if (place >= 0) score += 40 - place;
    /* a kick-off inside the next six hours is what "today's match" almost always means */
    const hours = (Date.parse(match.kickoff) - now.getTime()) / 3_600_000;
    if (match.state === "pre" && hours >= 0 && hours <= 6) score += 18;
    return score;
  };
  return [...matches].sort((a, b) => weight(b) - weight(a) || Date.parse(a.kickoff) - Date.parse(b.kickoff));
}

/** Would this question have an answer from a fixture list at all? */
export function asksForMatch(text: string): boolean {
  return /(\bmatch|\bmatchi|matche|\bmatchs?\b|مباراة|ماتش|\bfixture|\bgame\b.*\b(today|lyom|lyoum)|kora|كورة|دور[يت]|ntfarrej|nchouf.*(match|kora)|\bwatch\b.*\b(match|game|foot)|بغيت نشوف|ntferrej)/i.test(
    text,
  );
}

/** An explicit "take me there": the difference between being told and being taken. */
export function wantsToOpen(text: string): boolean {
  return /(\bholl\b|\bfta7\b|\bfte7\b|\bftaḥ\b|open|dini|dina|wrek liya|وريني|حل|افتح|\bla page\b|\bchouf\b)/i.test(text);
}

/** A league named in the question, if any — "match dyal l-Botola", "the Premier League game". */
export function leagueAsked(text: string): string | null {
  const lower = text.toLowerCase();
  /* the Botola is asked about by name more than by any other: it is not in this feed, and saying so
     is the honest answer — so the id is still recognised, and the empty list is what comes back */
  if (/(botola|maroc|morocco)/.test(lower)) return "mar.1";
  if (/(champions league|ucl|ligue des champions)/.test(lower)) return "775";
  if (/(premier league|\bpl\b|england|anglais)/.test(lower)) return "700";
  if (/(laliga|liga|spain|espagne)/.test(lower)) return "740";
  if (/(serie a|italy|italie)/.test(lower)) return "730";
  if (/(bundesliga|germany|allemagne)/.test(lower)) return "720";
  if (/(ligue 1|france|francais|français)/.test(lower)) return "710";
  if (/(world cup|coupe du monde|mondial)/.test(lower)) return "606";
  if (/(europa league|uel)/.test(lower)) return "776";
  if (/(caf|africa|afrique)/.test(lower)) return "2391";
  return null;
}

/** Where a person can legally watch it: the competition page the feed gives, plus the broadcaster it
 *  names. Nothing else is invented — no unofficial stream is ever linked. */
export function watchOptions(match: Match): { label: string; url: string; kind: "page" | "broadcaster" | "search" }[] {
  const options: { label: string; url: string; kind: "page" | "broadcaster" | "search" }[] = [];
  if (match.page) options.push({ label: `Page du match (${match.league.short} · ESPN)`, url: match.page, kind: "page" });
  for (const name of match.broadcasters) {
    options.push({ label: `Chaîne : ${name}`, url: `https://www.google.com/search?q=${encodeURIComponent(`${name} ${match.home} ${match.away} live`)}`, kind: "broadcaster" });
  }
  options.push({
    label: "Chercher la diffusion sur YouTube",
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${match.home} vs ${match.away} live official`)}&sp=EgJAAQ%253D%253D`,
    kind: "search",
  });
  return options;
}

/** One line for the voice, and one for the screen — French by default, English on request. */
export function matchLine(match: Match, dialect: "fr" | "english" = "fr"): string {
  const at = match.kickoff ? new Date(match.kickoff) : null;
  const time = at
    ? at.toLocaleTimeString(dialect === "fr" ? "fr-MA" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" })
    : "";
  if (dialect === "english") {
    const where = match.broadcasters.length ? `on ${match.broadcasters[0]}` : "at its official page";
    return match.live ? `${match.home} ${match.score.home ?? 0}–${match.score.away ?? 0} ${match.away}, ${match.clock} — live now.` : `${match.home} vs ${match.away}, ${time}, ${match.league.short}, ${where}.`;
  }
  if (match.live) return `${match.home} ${match.score.home ?? 0}–${match.score.away ?? 0} ${match.away} — en direct${match.clock ? `, ${match.clock}` : ""}.`;
  const where = match.broadcasters.length ? `sur ${match.broadcasters[0]}` : "sur la page officielle de la compétition";
  return `${match.home} vs ${match.away} — ${time}, ${match.league.short}, ${where}.`;
}

/** The answer the face speaks when somebody says "today's matches". */
export function matchdayText(day: Matchday, limit = 3, dialect: "fr" | "english" = "fr"): string {
  if (!day.matches.length) {
    return dialect === "english"
      ? `No fixture in the free feed for ${day.date}. ${day.note}`
      : `Aucun match dans le flux gratuit pour le ${day.date}. ${day.note}`;
  }
  const lines = day.matches.slice(0, limit).map((match) => matchLine(match, dialect));
  const head =
    dialect === "english"
      ? `${day.matches.length} match${day.matches.length === 1 ? "" : "es"} today. The nearest:`
      : `${day.matches.length} matchs aujourd’hui. Le plus proche :`;
  return [head, ...lines].join("\n");
}

/* ── the network half, server only ──────────────────────────────────────────── */

function isoDate(now = new Date()): string {
  return `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
}

export async function fetchMatchday(options: { date?: string; signal?: AbortSignal } = {}): Promise<Matchday> {
  const date = (options.date ?? isoDate()).replace(/-/g, "").slice(0, 8);
  const url = `${ESPN}?dates=${date}`;
  const response = await fetch(url, {
    signal: options.signal,
    headers: { accept: "application/json" },
    /* a scoreboard is worth a minute of staleness and not a second more: the route and the page both
       re-read it, and a finished match must stop looking live before the next question arrives */
    next: { revalidate: 60 },
  } as RequestInit);
  if (!response.ok) throw new Error(`the fixture feed answered ${response.status}`);
  const data = (await response.json()) as { events?: EspnEvent[] };
  const matches = (data.events ?? []).map(normaliseEvent).filter((row): row is Match => Boolean(row));
  const byLeague = new Map<string, { id: string; name: string; count: number }>();
  for (const match of matches) {
    const row = byLeague.get(match.league.id) ?? { id: match.league.id, name: match.league.name, count: 0 };
    row.count += 1;
    byLeague.set(match.league.id, row);
  }
  return {
    date: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`,
    source: "ESPN public scoreboard — no key, no account",
    matches: rankMatches(matches),
    leagues: [...byLeague.values()].sort((a, b) => b.count - a.count),
    note: "La Botola et plusieurs championnats ne figurent pas dans ce flux ; le lien officiel ci-dessus mène à la source reconnue.",
  };
}

/** Today's matches in a league the person named, or all of them. */
export function filterByLeague(day: Matchday, kind: string | null): Match[] {
  if (!kind) return day.matches;
  const wanted = kind.trim().toLowerCase();
  /* three ways a league arrives: the feed's own id ("700", "mar.1"), its name ("Premier League"),
     or the short badge the page shows ("PL"). All three have to work, because the id is the feed's
     business and the name is the person's. An unknown league returns nothing — never everything,
     because "no match in that league today" and "these matches" must not be the same answer. */
  const alias: Record<string, string> = {
    botola: "mar.1",
    "botola pro": "mar.1",
    maroc: "mar.1",
    morocco: "mar.1",
    pl: "700",
    epl: "700",
    "premier league": "700",
    ucl: "775",
    "champions league": "775",
    laliga: "740",
    "la liga": "740",
    "serie a": "730",
    bundesliga: "720",
    "ligue 1": "710",
    mls: "770",
  };
  const id = alias[wanted] ?? wanted;
  return day.matches.filter(
    (match) =>
      match.league.id.toLowerCase() === id ||
      match.league.name.toLowerCase() === wanted ||
      match.league.short.toLowerCase() === wanted,
  );
}
