/* Free APIs, listed the way this site lists everything else: with the catch next to the name.
 *
 * Sources the owner sent: the official Hacker News API (github.com/HackerNews/API) and the "free
 * APIs" writing that circulates every year (devfreehub and the DEV posts it repeats). Those lists
 * are useful and they are also unreliable: they are copied from each other, and by the time you read
 * one, three of the twenty want a key, one wants a credit card, and one is gone. worldtimeapi is the
 * clearest example — it is on the list, and it does not answer.
 *
 * So this file is not a copy of a list. Every entry here was called from this machine on 2026-10-28
 * and the /apis page calls them again on every visit (cached for ten minutes). The catalogue is the
 * claim; the page is the evidence.
 */

export type Category = "news" | "geo" | "science" | "code" | "security" | "money" | "time" | "words";

export type FreeApi = {
  id: string;
  name: string;
  /** what you get, in one line */
  what: string;
  category: Category;
  /** the host+path template. {q} is replaced with the encoded query, if the API takes one. */
  url: string;
  /** the parameter a person can type, or null when the call has a fixed sample */
  param?: { label: string; sample: string; placeholder: string };
  /** "no key" / what it actually costs */
  access: string;
  /** the honest catch */
  catch?: string;
  /** where the documentation is */
  docs: string;
  /** plain text, not JSON (HIBP answers "HASH:count" lines) */
  text?: boolean;
  /** the value is a path with slashes in it (owner/repo): encode each segment, keep the slashes */
  segments?: boolean;
};

export const CATEGORIES: { id: Category; label: string; line: string }[] = [
  { id: "news", label: "News & discussion", line: "what the internet is talking about" },
  { id: "geo", label: "Maps & places", line: "coordinates, routes, weather, addresses" },
  { id: "science", label: "Research & books", line: "papers, DOIs, archives, books" },
  { id: "code", label: "Code & packages", line: "repos, npm, PyPI" },
  { id: "security", label: "Security", line: "breaches, certificates, open ports" },
  { id: "money", label: "Money", line: "rates and prices, MAD included" },
  { id: "time", label: "Time & calendar", line: "holidays, sunrise, sunset" },
  { id: "words", label: "Words", line: "dictionaries, encyclopaedias" },
];

export const APIS: FreeApi[] = [
  {
    id: "hn",
    name: "Hacker News — Firebase",
    what: "the six front pages, every story and every comment, as JSON",
    category: "news",
    url: "https://hacker-news.firebaseio.com/v0/topstories.json",
    access: "no key, no limit, CORS open",
    catch: "gives ids only: a page of 30 stories is 31 requests — do it server-side, as /news does",
    docs: "https://github.com/HackerNews/API",
  },
  {
    id: "hn-search",
    name: "Hacker News — Algolia",
    what: "full-text search over the entire HN archive, with dates and points",
    category: "news",
    url: "https://hn.algolia.com/api/v1/search?query={q}&tags=story&hitsPerPage=5",
    param: { label: "search", sample: "sqlite", placeholder: "sqlite, darija, compiler…" },
    access: "no key",
    catch: "third-party mirror of HN (official enough to be the one everyone uses); comments live under /search?tags=comment",
    docs: "https://hn.algolia.com/api",
  },
  {
    id: "openmeteo",
    name: "Open-Meteo",
    what: "current weather and a 16-day forecast anywhere, no key at all",
    category: "geo",
    url: "https://api.open-meteo.com/v1/forecast?latitude=33.57&longitude=-7.59&current=temperature_2m,wind_speed_10m&timezone=auto",
    access: "no key · ~10 000 calls/day fair use",
    catch: "free for non-commercial use; commercial use needs their paid plan",
    docs: "https://open-meteo.com/en/docs",
  },
  {
    id: "nominatim",
    name: "Nominatim (OpenStreetMap)",
    what: "a name → coordinates: “Rue 12, Casablanca” becomes lat/lon",
    category: "geo",
    url: "https://nominatim.openstreetmap.org/search?q={q}&format=json&limit=3",
    param: { label: "place", sample: "Casablanca", placeholder: "a city, a street, a shop" },
    access: "no key · 1 request/second",
    catch: "they require a real User-Agent and no bulk use — this site sends both",
    docs: "https://nominatim.org/release-docs/develop/api/Overview/",
  },
  {
    id: "osrm",
    name: "OSRM route",
    what: "driving distance and duration between two points",
    category: "geo",
    url: "https://router.project-osrm.org/route/v1/driving/-7.59,33.57;-6.84,33.99?overview=false",
    access: "no key",
    catch: "the public demo server is for light use — self-host OSRM if you get traffic",
    docs: "http://project-osrm.org/docs/v5.24.0/api/",
  },
  {
    id: "sunrise",
    name: "Sunrise-Sunset",
    what: "sunrise, sunset, solar noon and daylight length for a point and a date",
    category: "time",
    url: "https://api.sunrise-sunset.org/json?lat=33.57&lng=-7.59&formatted=0",
    access: "no key",
    catch: "occasionally slow (a second or two); cache the answer for the day",
    docs: "https://sunrise-sunset.org/api",
  },
  {
    id: "nager",
    name: "Nager.Date holidays",
    what: "the public holidays of a country and a year — Morocco included",
    category: "time",
    url: "https://date.nager.at/api/v3/PublicHolidays/2026/MA",
    access: "no key",
    catch: "about 100 countries; religious dates are the officially published ones",
    docs: "https://date.nager.at/Api",
  },
  {
    id: "openalex",
    name: "OpenAlex",
    what: "250M scholarly works: title, year, authors, citations, DOI",
    category: "science",
    url: "https://api.openalex.org/works?search={q}&per-page=3&select=title,publication_year,cited_by_count,doi",
    param: { label: "topic", sample: "retrieval augmented generation", placeholder: "a topic or a title" },
    access: "no key · 100 000/day",
    catch: "put your e-mail in `mailto` if you call it a lot — it earns you the polite lane",
    docs: "https://docs.openalex.org/",
  },
  {
    id: "crossref",
    name: "Crossref",
    what: "140M DOIs: the canonical record of a paper",
    category: "science",
    url: "https://api.crossref.org/works?query={q}&rows=2&select=DOI,title,author,issued",
    param: { label: "title", sample: "attention is all you need", placeholder: "a paper title or DOI" },
    access: "no key · 50 requests/second",
    catch: "polite pool wants a mailto too; old records are uneven",
    docs: "https://api.crossref.org/swagger-ui/index.html",
  },
  {
    id: "archive",
    name: "Internet Archive",
    what: "what the Wayback Machine and its book/film collections hold",
    category: "science",
    url: "https://archive.org/advancedsearch.php?q={q}&fl%5B%5D=identifier&fl%5B%5D=title&rows=3&output=json",
    param: { label: "search", sample: "morocco", placeholder: "anything" },
    access: "no key",
    catch: "the search answers in a nested response.docs shape; some items are lending-only",
    docs: "https://archive.org/advancedsearch.php",
  },
  {
    id: "openlibrary",
    name: "Open Library",
    what: "20M+ books: title, author, first publication year, editions",
    category: "science",
    url: "https://openlibrary.org/search.json?q={q}&limit=3&fields=title,author_name,first_publish_year,edition_count,key",
    param: { label: "book", sample: "dune", placeholder: "a title or an author" },
    access: "no key",
    catch: "covers and borrowable texts are a different service with different rules",
    docs: "https://openlibrary.org/developers/api",
  },
  {
    id: "github",
    name: "GitHub REST",
    what: "repos, users, issues, releases",
    category: "code",
    url: "https://api.github.com/repos/{q}",
    param: { label: "owner/repo", sample: "HackerNews/API", placeholder: "vercel/next.js" },
    segments: true,
    access: "no key · 60 requests/hour",
    catch: "60/hour unsigned is enough to read and not enough to build on: a token raises it to 5 000",
    docs: "https://docs.github.com/rest",
  },
  {
    id: "npm",
    name: "npm registry",
    what: "a package's latest version, dependencies and publish date",
    category: "code",
    url: "https://registry.npmjs.org/{q}/latest",
    param: { label: "package", sample: "next", placeholder: "next, react, zod…" },
    access: "no key",
    catch: "scoped packages need %2F in the path (`@types%2Fnode`)",
    docs: "https://github.com/npm/registry/blob/main/docs/REGISTRY-API.md",
  },
  {
    id: "pypi",
    name: "PyPI JSON",
    what: "a Python package: version, author, licence, files",
    category: "code",
    url: "https://pypi.org/pypi/{q}/json",
    param: { label: "package", sample: "fastapi", placeholder: "fastapi, pandas…" },
    access: "no key",
    catch: "the answer is large (hundreds of KB for a big package) — ask for the fields you need",
    docs: "https://docs.pypi.org/api/json/",
  },
  {
    id: "internetdb",
    name: "InternetDB (Shodan)",
    what: "open ports, known CVEs and tags for one IP — the free shard of Shodan",
    category: "security",
    url: "https://internetdb.shodan.io/{q}",
    param: { label: "IP", sample: "8.8.8.8", placeholder: "an IPv4 address" },
    access: "no key, no rate limit",
    catch: "no scan on demand: it answers what Shodan already saw",
    docs: "https://internetdb.shodan.io/",
  },
  {
    id: "rdap",
    name: "RDAP",
    what: "who owns a domain — registration and expiry dates, in JSON (the modern WHOIS)",
    category: "security",
    url: "https://rdap.org/domain/{q}",
    param: { label: "domain", sample: "vercel.app", placeholder: "example.com" },
    access: "no key",
    catch: "rdap.org is a redirector: follow the 302 or you get nothing",
    docs: "https://about.rdap.org/",
  },
  {
    id: "hibp",
    name: "Have I Been Pwned — passwords",
    what: "whether a password appears in a breach, by 5-character SHA-1 prefix, k-anonymity",
    category: "security",
    url: "https://api.pwnedpasswords.com/range/{q}",
    param: { label: "SHA-1 prefix", sample: "21BD1", placeholder: "first 5 hex chars of the SHA-1" },
    access: "no key",
    catch: "the password itself must never be sent — only the first five characters of its hash",
    docs: "https://haveibeenpwned.com/API/v3#PwnedPasswords",
    text: true,
  },
  {
    id: "erapi",
    name: "Open Exchange Rates (er-api)",
    what: "daily rates for ~160 currencies — MAD to EUR, USD to MAD",
    category: "money",
    url: "https://open.er-api.com/v6/latest/USD",
    access: "no key",
    catch: "updates once a day; not a trading feed",
    docs: "https://www.exchangerate-api.com/docs/free",
  },
  {
    id: "frankfurter",
    name: "Frankfurter",
    what: "ECB reference rates, no key, no attribution",
    category: "money",
    url: "https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,GBP",
    access: "no key",
    catch: "ECB currencies only — no MAD, no AED; the old .app domain now 301s",
    docs: "https://frankfurter.dev/",
  },
  {
    id: "coingecko",
    name: "CoinGecko",
    what: "crypto prices in USD and EUR",
    category: "money",
    url: "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,eur",
    access: "no key · ~10-30 calls/minute",
    catch: "the free lane is rate-limited hard and will answer 429 if you poll it",
    docs: "https://docs.coingecko.com/",
  },
  {
    id: "wikipedia",
    name: "Wikipedia REST",
    what: "the summary of an article in any language, as clean text",
    category: "words",
    url: "https://en.wikipedia.org/api/rest_v1/page/summary/{q}",
    param: { label: "article", sample: "Casablanca", placeholder: "an article title" },
    access: "no key",
    catch: "send a User-Agent; they will block scrapers that do not identify themselves",
    docs: "https://en.wikipedia.org/api/rest_v1/",
  },
  {
    id: "wiktionary",
    name: "Wiktionary (Wikimedia)",
    what: "definitions by part of speech, from the dictionary Wikimedia runs",
    category: "words",
    url: "https://en.wiktionary.org/api/rest_v1/page/definition/{q}",
    param: { label: "word", sample: "agent", placeholder: "an English word" },
    access: "no key",
    catch: "the answer is nested by language then part of speech; a word that is not there answers 404, not an empty list",
    docs: "https://en.wiktionary.org/api/rest_v1/",
  },
  {
    id: "datamuse",
    name: "Datamuse",
    what: "words that mean, rhyme with or follow another word — and their definitions",
    category: "words",
    url: "https://api.datamuse.com/words?sp={q}&md=d&max=5",
    param: { label: "word", sample: "agent", placeholder: "any word" },
    access: "no key · 100 000/day",
    catch: "it is a word-finder first and a dictionary second; definitions are one line each",
    docs: "https://www.datamuse.com/api/",
  },
  {
    id: "dictionary",
    name: "Free Dictionary",
    what: "definitions, phonetics and examples for an English word",
    category: "words",
    url: "https://api.dictionaryapi.dev/api/v2/entries/en/{q}",
    param: { label: "word", sample: "agent", placeholder: "an English word" },
    access: "no key",
    catch: "answers 200 from a home connection and 403 (Cloudflare) from a datacenter — Vercel is a datacenter, so on the deployed site this row is red while it works on your laptop",
    docs: "https://dictionaryapi.dev/",
  },
  {
    id: "ip-api",
    name: "ip-api.com",
    what: "where an IP is: city, country, ISP, timezone",
    category: "geo",
    url: "http://ip-api.com/json/{q}",
    param: { label: "IP", sample: "8.8.8.8", placeholder: "an IPv4 address" },
    access: "no key · 45 requests/minute",
    catch: "the free lane is HTTP-only (no TLS) and forbids commercial use — proxied here so the page can still be HTTPS",
    docs: "https://ip-api.com/docs",
  },
  {
    id: "ipify",
    name: "ipify",
    what: "the address you are coming from",
    category: "geo",
    url: "https://api.ipify.org?format=json",
    access: "no key",
    catch: "one job, done; no geolocation",
    docs: "https://www.ipify.org/",
  },
];

/** APIs that were on the circulating lists and are no longer free, or no longer answer.
 *  Kept in the file on purpose: a list that only shows the winners is a brochure, not an audit. */
export const GONE: { name: string; what: string; verdict: string; measured: string }[] = [
  {
    name: "worldtimeapi.org",
    what: "“current time in any zone, no key” — on almost every free-API list",
    verdict: "does not answer",
    measured: "connection timed out after 20 s, twice, on 2026-10-28",
  },
  {
    name: "exchangerate.host",
    what: "“free currency rates, no key” — the list favourite until 2024",
    verdict: "now wants a key",
    measured: "answered { success: false, error: { code: 101, type: missing_access_key } }",
  },
  {
    name: "dictionaryapi.dev (from a server)",
    what: "the dictionary the free lists recommend — fine in a browser",
    verdict: "403 behind Cloudflare",
    measured: "answered 200 in 190 ms from a home connection, 403 “Just a moment…” from Vercel's IPs — the two rows above replace it",
  },
  {
    name: "crt.sh",
    what: "certificate-transparency search with ?output=json",
    verdict: "alive but unusable from here",
    measured: "20 s timeout on three attempts; the HTML UI answers, the JSON endpoint does not",
  },
  {
    name: "frankfurter.app",
    what: "the ECB rate API — the domain most tutorials still print",
    verdict: "moved",
    measured: "301 → api.frankfurter.dev (this catalogue uses the new host)",
  },
];
