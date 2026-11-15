/* Free, keyless public APIs the agent can really call.
 *
 * The catalogue of free APIs is huge (the public-apis list alone is ~1,400 entries), so this is not a
 * copy of it: it is a short, curated set of endpoints that (a) need no key and no account, (b) answer
 * over plain HTTPS with JSON, (c) are bounded in size, and (d) answer questions people actually ask —
 * weather, a country, a currency rate, a company's world-bank numbers, a paper, a book, an
 * earthquake, a GitHub project, a phone/time zone, a crypto price, a translation.
 *
 * Every call goes through `callService`, which truncates what it returns: a model reading 200 KB of
 * JSON learns less than a model reading the 30 lines that matter.
 */

import { FEEDS as HN_FEEDS, asLines as hnLines, feed as hnFeed, search as hnSearch, story as hnStory } from "./hackernews";

export type Service = {
  id: string;
  what: string;
  params: string[];
  /** one line the model reads to decide whether this is the right service */
  when: string;
  build: (params: Record<string, string>) => { url: string; pick?: (data: unknown) => unknown } | { error: string };
};

const clean = (value: unknown, max = 120) => String(value ?? "").trim().slice(0, max);

export const SERVICES: Service[] = [
  {
    id: "weather",
    what: "current weather + 3-day forecast for a city",
    params: ["city"],
    when: "any question about weather, temperature, rain, wind, today or tomorrow, in a named city",
    build: (params) => {
      const city = clean(params.city, 80);
      if (!city) return { error: "Give a city name." };
      /* two calls: geocoding then forecast — the tool does both, the model gives one name */
      return {
        url: `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
        pick: undefined,
      };
    },
  },
  {
    id: "country",
    what: "a country's capital city, ISO codes, region and income group, plus its flag",
    params: ["country"],
    when: "questions about a country's capital city, its ISO code, its region (population: use worldbank)",
    build: (params) => {
      const country = clean(params.country, 80);
      if (!country) return { error: "Give a country name." };
      /* the World Bank's own country list: one small, stable, keyless call, and it carries
         capitalCity — no per-country request and no rate limit to walk into */
      return { url: "https://api.worldbank.org/v2/country?format=json&per_page=400" };
    },
  },
  {
    id: "currency",
    what: "daily exchange rates for ~160 currencies, and a conversion between two of them",
    params: ["from", "to", "amount"],
    when: "converting money, asking the rate between two currencies, MAD to EUR and similar",
    build: (params) => {
      const from = clean(params.from, 3).toUpperCase() || "MAD";
      return { url: `https://open.er-api.com/v6/latest/${encodeURIComponent(from)}` };
    },
  },
  {
    id: "worldbank",
    what: "a country's World Bank indicator over time (GDP, population, inflation, literacy…)",
    params: ["country", "indicator"],
    when: "population, GDP, inflation, unemployment, life expectancy, school enrolment for a country",
    build: (params) => {
      const country = clean(params.country, 3).toUpperCase() || "MAR";
      const indicator = clean(params.indicator, 30) || "SP.POP.TOTL";
      return { url: `https://api.worldbank.org/v2/country/${country}/indicator/${indicator}?format=json&per_page=8&date=2015:2024` };
    },
  },
  {
    id: "wikipedia",
    what: "the summary of a Wikipedia article, in a chosen language",
    params: ["title", "lang"],
    when: "a definition, who someone is, what something is — the encyclopedic answer in one paragraph",
    build: (params) => {
      const title = clean(params.title, 120);
      if (!title) return { error: "Give an article title." };
      const lang = /^[a-z-]{2,7}$/.test(clean(params.lang, 7)) ? clean(params.lang, 7) : "en";
      return { url: `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, "_"))}` };
    },
  },
  {
    id: "papers",
    what: "scholarly works from OpenAlex: title, year, authors, citations, DOI",
    params: ["query", "year"],
    when: "finding research, a paper, a study, who published what, a DOI",
    build: (params) => {
      const query = clean(params.query, 160);
      if (!query) return { error: "Give a search phrase." };
      const year = clean(params.year, 4);
      const filter = /^\d{4}$/.test(year) ? `&filter=publication_year:${year}` : "";
      return { url: `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=5&select=title,publication_year,cited_by_count,doi,authorships${filter}` };
    },
  },
  {
    id: "books",
    what: "book search: title, author, first publish year, editions, link",
    params: ["query"],
    when: "finding a book, an author's works, an ISBN",
    build: (params) => {
      const query = clean(params.query, 160);
      if (!query) return { error: "Give a title or an author." };
      return { url: `https://openlibrary.org/search.json?limit=5&q=${encodeURIComponent(query)}` };
    },
  },
  {
    id: "earthquakes",
    what: "recent earthquakes from the USGS feed, by magnitude",
    params: ["min_magnitude", "days"],
    when: "any question about earthquakes, tremors, seismic activity, where it shook",
    build: (params) => {
      const min = Math.max(0, Math.min(9, Number(params.min_magnitude) || 4));
      return { url: `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${min.toFixed(1)}_day.geojson` };
    },
  },
  {
    id: "github",
    what: "GitHub repository search: stars, language, description, last push",
    params: ["query", "sort"],
    when: "finding an open-source project, comparing libraries, what a repo is",
    build: (params) => {
      const query = clean(params.query, 120);
      if (!query) return { error: "Give a search phrase." };
      const sort = clean(params.sort, 12) || "stars";
      return { url: `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=${sort}&per_page=5` };
    },
  },
  {
    id: "crypto",
    what: "a cryptocurrency's price in USD and EUR, right now",
    params: ["coin"],
    when: "bitcoin, ethereum or any coin's current price",
    build: (params) => {
      const coin = (clean(params.coin, 30) || "bitcoin").toLowerCase();
      return { url: `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coin)}&vs_currencies=usd,eur&include_last_updated_at=true` };
    },
  },
  {
    id: "translate",
    what: "translate a short text between languages (MyMemory, no key)",
    params: ["text", "from", "to"],
    when: "translating a sentence or a phrase; not for whole documents",
    build: (params) => {
      const text = clean(params.text, 400);
      const to = clean(params.to, 5) || "ar";
      const from = clean(params.from, 5) || "auto";
      if (!text) return { error: "Give the text to translate." };
      return { url: `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(from)}|${encodeURIComponent(to)}` };
    },
  },
  {
    id: "ip",
    what: "where an IP address is: city, country, ASN, timezone",
    params: ["ip"],
    when: "locating an IP address, who owns it, whether it is a VPN or a hosting provider",
    build: (params) => {
      const ip = clean(params.ip, 45);
      if (!/^[0-9a-fA-F:.]{3,45}$/.test(ip)) return { error: "Give an IPv4 or IPv6 address." };
      return { url: `https://ipapi.co/${encodeURIComponent(ip)}/json/` };
    },
  },
  {
    id: "hackernews",
    what: "Hacker News: one of the six front pages, a search of the whole archive, or a single story with its comments",
    params: ["feed", "query", "id"],
    when: "what is on Hacker News, tech news today, what developers are arguing about, a story's discussion, searching HN",
    build: (params) => {
      const id = clean(params.id, 12);
      if (/^\d+$/.test(id)) return { url: `https://hacker-news.firebaseio.com/v0/item/${id}.json` };
      const query = clean(params.query, 120);
      if (query) return { url: `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=8` };
      const feed = clean(params.feed, 8).toLowerCase();
      return { url: `https://hacker-news.firebaseio.com/v0/${(HN_FEEDS as readonly string[]).includes(feed) ? feed : "top"}stories.json` };
    },
  },
  {
    id: "timezone",
    what: "the current local time in a city or a time zone",
    params: ["zone"],
    when: "what time it is somewhere, the offset between two places",
    build: (params) => {
      const zone = clean(params.zone, 40) || "Africa/Casablanca";
      return { url: `https://timeapi.io/api/Time/current/zone?timeZone=${encodeURIComponent(zone)}` };
    },
  },
];

export type ServiceResult = { ok: true; service: string; url: string; text: string } | { ok: false; error: string };

/** What the model reads: a short, labelled, truncated view of the answer, never the whole document. */
function shape(service: Service, data: unknown, params: Record<string, string> = {}): string {
  const cut = (value: unknown, max = 1_200) => JSON.stringify(value, null, 1).slice(0, max);
  if (service.id === "earthquakes") {
    const list = ((data as { features?: { properties?: Record<string, unknown> }[] }).features ?? []).slice(0, 8);
    return list
      .map((entry) => {
        const p = entry.properties ?? {};
        return `- M${p.mag} ${p.place} · ${new Date(Number(p.time)).toISOString().slice(0, 16).replace("T", " ")} UTC`;
      })
      .join("\n");
  }
  if (service.id === "currency") {
    /* the API gives every rate against one base; the conversion is done here so the model gets
       the number it asked for instead of a table it has to divide */
    const body = data as { base_code?: string; time_last_update_utc?: string; rates?: Record<string, number> };
    const rates = body.rates ?? {};
    const lines = [`base: ${body.base_code} · updated ${body.time_last_update_utc ?? "?"}`];
    const to = clean(params.to, 3).toUpperCase();
    const amount = Number(params.amount) || 0;
    if (to && rates[to]) {
      const rate = rates[to];
      lines.push(`1 ${body.base_code} = ${rate} ${to}`);
      if (amount > 0) lines.push(`${amount} ${body.base_code} = ${Math.round(amount * rate * 100) / 100} ${to}`);
    } else {
      for (const code of ["MAD", "EUR", "USD", "GBP", "SAR", "AED", "CAD", "CNY"]) {
        if (rates[code] && code !== body.base_code) lines.push(`1 ${body.base_code} = ${rates[code]} ${code}`);
      }
    }
    return lines.join("\n");
  }
  if (service.id === "country") {
    const wanted = clean(params.country, 80).toLowerCase();
    const rows = ((data as unknown[])[1] ?? []) as { id?: string; iso2Code?: string; name?: string; capitalCity?: string; region?: { value?: string }; incomeLevel?: { value?: string } }[];
    const row =
      rows.find((entry) => (entry.name ?? "").toLowerCase() === wanted) ??
      rows.find((entry) => (entry.name ?? "").toLowerCase().startsWith(wanted)) ??
      rows.find((entry) => (entry.name ?? "").toLowerCase().includes(wanted));
    if (!row?.name) return `No country called “${params.country}” in the World Bank list.`;
    return [
      `name: ${row.name}`,
      `capital: ${row.capitalCity || "not given"}`,
      `ISO: ${row.iso2Code ?? "?"} / ${row.id ?? "?"}`,
      `region: ${row.region?.value ?? "?"} · income: ${row.incomeLevel?.value ?? "?"}`,
      row.iso2Code ? `flag: https://flagcdn.com/w320/${row.iso2Code.toLowerCase()}.png` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (service.id === "papers") {
    const results = ((data as { results?: Record<string, unknown>[] }).results ?? []).slice(0, 5);
    return results
      .map((work) => {
        const authors = ((work.authorships ?? []) as { author?: { display_name?: string } }[]).slice(0, 3).map((a) => a.author?.display_name).filter(Boolean).join(", ");
        return `- ${work.title} (${work.publication_year ?? "?"}) · ${work.cited_by_count ?? 0} citations · ${authors || "authors unknown"} · ${work.doi ?? "no DOI"}`;
      })
      .join("\n");
  }
  if (service.id === "books") {
    const docs = ((data as { docs?: Record<string, unknown>[] }).docs ?? []).slice(0, 5);
    return docs
      .map((book) => `- ${book.title} · ${(book.author_name as string[] | undefined)?.slice(0, 2).join(", ") ?? "author unknown"} · first ${book.first_publish_year ?? "?"} · editions ${book.edition_count ?? "?"}`)
      .join("\n");
  }
  if (service.id === "github") {
    const items = ((data as { items?: Record<string, unknown>[] }).items ?? []).slice(0, 5);
    return items
      .map((repo) => `- ${repo.full_name} ★${repo.stargazers_count} · ${repo.language ?? "?"} · ${clean(repo.description, 120)} · pushed ${clean(repo.pushed_at, 10)}`)
      .join("\n");
  }
  return cut(data);
}

export async function callService(service: string, params: Record<string, string>, signal?: AbortSignal): Promise<ServiceResult> {
  const found = SERVICES.find((entry) => entry.id === service.toLowerCase().trim());
  if (!found) return { ok: false, error: `No service called “${service}”. Pick one of: ${SERVICES.map((entry) => entry.id).join(", ")}.` };
  const built = found.build(params ?? {});
  if ("error" in built) return { ok: false, error: built.error };

  /* Hacker News is the one service whose list endpoint returns ids rather than stories: the reading
     happens in src/live/hackernews.ts, which fetches the items in parallel and hands back the lines. */
  if (found.id === "hackernews") {
    const id = Number(clean(params.id, 12));
    if (Number.isInteger(id) && id > 0) {
      const full = await hnStory(id).catch(() => null);
      if (!full) return { ok: false, error: "No Hacker News story with that id." };
      const comments = full.comments
        .slice(0, 6)
        .map((comment) => `- ${comment.by}: ${comment.text.replace(/\s+/g, " ").slice(0, 220)}`)
        .join("\n");
      return {
        ok: true,
        service: "hackernews",
        url: `https://news.ycombinator.com/item?id=${id}`,
        text: `${full.story.title}\n${full.story.score} points · ${full.story.comments} comments · by ${full.story.by}\n${full.story.url}\ntop comments:\n${comments || "(none yet)"}`,
      };
    }
    const query = clean(params.query, 120);
    const feed = clean(params.feed, 8).toLowerCase();
    const stories = query
      ? await hnSearch(query, 8).catch(() => [])
      : await hnFeed(((HN_FEEDS as readonly string[]).includes(feed) ? feed : "top") as (typeof HN_FEEDS)[number], 10).catch(() => []);
    if (!stories.length) return { ok: false, error: "Hacker News did not answer." };
    return { ok: true, service: "hackernews", url: built.url, text: hnLines(stories, 8) };
  }

  const response = await fetch(built.url, {
    headers: { "user-agent": "Zin/1.0 (free public API client)", accept: "application/json" },
    signal: signal ?? AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!response) return { ok: false, error: "The service did not answer." };
  if (!response.ok) return { ok: false, error: `The service answered ${response.status}.` };
  const raw = (await response.text()).slice(0, 400_000);
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: "The service did not send JSON." };
  }

  /* weather is the one service that needs a second call: geocode the city, then ask for the forecast */
  if (found.id === "weather") {
    const place = ((data as { results?: { latitude?: number; longitude?: number; name?: string; country?: string; timezone?: string }[] }).results ?? [])[0];
    if (!place?.latitude) return { ok: false, error: `No place called “${params.city}” was found.` };
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=auto`;
    const forecast = await fetch(url, { signal: signal ?? AbortSignal.timeout(15_000) }).catch(() => null);
    if (!forecast || !forecast.ok) return { ok: false, error: "The weather service did not answer." };
    const body = (await forecast.json()) as { current?: Record<string, unknown>; daily?: Record<string, unknown[]> };
    const days = (body.daily?.time ?? []).map((day, index) =>
      `- ${day}: ${body.daily?.weather_code?.[index]} · min ${body.daily?.temperature_2m_min?.[index]}°C max ${body.daily?.temperature_2m_max?.[index]}°C · rain ${body.daily?.precipitation_probability_max?.[index]}%`,
    );
    return {
      ok: true,
      service: "weather",
      url,
      text: `${place.name}, ${place.country} (${place.timezone})\nnow: ${JSON.stringify(body.current)}\nforecast:\n${days.join("\n")}`,
    };
  }

  return { ok: true, service: found.id, url: built.url, text: shape(found, data, params) };
}

/** The block the model reads to choose a service. */
export function servicesText(): string {
  return SERVICES.map((service) => `- ${service.id} {${service.params.join(", ")}} — ${service.what}. Use for: ${service.when}`).join("\n");
}
