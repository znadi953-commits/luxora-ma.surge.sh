/* Lead finder, in the spirit of github.com/Mahanaicoach/google-maps-scraper-kit (MIT):
   businesses of a kind in a city, with their phone, website, address, rating and opening
   hours. The kit drives a headless browser with Docker on your own computer, which a
   serverless site cannot do; here Google Maps' public page is read through Jina's free
   reader (r.jina.ai, which renders it in a browser) and the results are parsed. When that
   fails, OpenStreetMap (Nominatim + Overpass, free and open) answers instead.
   Server-only module. Use it for a few searches at a time, like a person would. */

export type Place = {
  id: string;
  name: string;
  category: string;
  address: string;
  rating: number | null;
  reviews: number | null;
  status: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string;
  phone?: string;
  website?: string;
  source: "google" | "osm";
};

export type PlaceDetails = {
  name?: string;
  phone?: string;
  website?: string;
  address?: string;
  hours?: string[];
  category?: string;
  rating?: number | null;
  reviews?: number | null;
};

const READER = "https://r.jina.ai/";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

async function readPage(url: string, timeoutMs = 30_000): Promise<string> {
  const response = await fetch(`${READER}${url}`, {
    headers: { Accept: "text/plain", "X-Return-Format": "markdown", "X-Timeout": "25", "User-Agent": UA },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (response.status === 429) throw new Error("The free page reader is busy (too many searches this minute) — wait a minute and try again.");
  if (!response.ok) throw new Error(`The page reader answered ${response.status}`);
  return response.text();
}

export function mapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/${encodeURIComponent(query).replace(/%20/g, "+")}?hl=fr`;
}

const PLACE_LINK = /^\[([^\]]+)\]\((https:\/\/www\.google\.com\/maps\/place\/[^)\s]+)\)\s*$/;
const RATING = /^(\d[,.]\d)\s*\(([\d\s\u00a0\u202f.,]+)\)\s*$/;
const STATUS = /^(Ouvert|Fermé|Ferme|Ouvre|Open|Closed|Opens|Closes|Fermeture|Ouverture)\b/i;
const SKIP = /^(!\[|\*|Sponsoris|Annonce|Partager|Itinéraire|Site Web|Enregistrer|Commander|Réserver|Voir|R[ée]sultats)/i;

function numberOf(text: string): number | null {
  const digits = text.replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
}

function coordinates(url: string): { lat: number | null; lng: number | null } {
  const match = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(url);
  return match ? { lat: Number(match[1]), lng: Number(match[2]) } : { lat: null, lng: null };
}

function placeId(url: string): string {
  return /!19s(ChIJ[\w-]+)/.exec(url)?.[1] ?? /!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i.exec(url)?.[1] ?? url.slice(0, 120);
}

/** The places listed on a Google Maps search page (as markdown). */
export function parseMapsList(markdown: string): Place[] {
  const lines = markdown.split("\n").map((line) => line.trim());
  const places: Place[] = [];
  for (let i = 0; i < lines.length; i++) {
    const link = PLACE_LINK.exec(lines[i]);
    if (!link) continue;
    const url = link[2].replace(/&rclk=1$/, "");
    const id = placeId(url);
    if (places.some((place) => place.id === id)) continue;
    let rating: number | null = null;
    let reviews: number | null = null;
    let category = "";
    let address = "";
    let status = "";
    for (let j = i + 1; j < lines.length && j < i + 14; j++) {
      if (PLACE_LINK.test(lines[j])) break;
      const line = lines[j].replace(/^#+\s*/, "");
      if (!line) continue;
      if (line === link[1] || SKIP.test(line)) continue;
      const rated = RATING.exec(line);
      if (rated) {
        rating = Number(rated[1].replace(",", "."));
        reviews = numberOf(rated[2]);
        continue;
      }
      if (STATUS.test(line)) {
        status ||= line.replace(/\s+/g, " ");
        continue;
      }
      if (!category && line.includes("·")) {
        const parts = line.split("·").map((part) => part.trim());
        category = parts[0] ?? "";
        address = parts.slice(1).filter((part) => part && !/^[€$]+$|MAD|DH/i.test(part)).pop() ?? "";
        continue;
      }
      if (!category && line.length < 60 && !/^\d/.test(line)) category = line;
    }
    places.push({ id, name: link[1].trim(), category, address, rating, reviews, status, mapsUrl: url, source: "google", ...coordinates(url) });
  }
  return places;
}

/** One business's panel (opened by a precise search) → phone, website, address, hours. */
export function parsePlaceDetails(markdown: string): PlaceDetails {
  const lines = markdown.split("\n").map((line) => line.trim());
  const details: PlaceDetails = {};
  const heading = lines.findIndex((line) => /^# \S/.test(line));
  if (heading >= 0) details.name = lines[heading].slice(2).trim();
  const tel = /\]\(tel:(\+?[\d]{6,})\)/.exec(markdown)?.[1];
  const shown = lines.find((line) => /^\+?\d[\d \u00a0.-]{7,}\d$/.test(line));
  if (shown || tel) details.phone = (shown ?? tel)!.replace(/\u00a0/g, " ");
  for (const match of markdown.matchAll(/\[\s*([^\]]*?)\s*\]\((https?:\/\/[^)\s]+)\)/g)) {
    const url = match[2];
    if (!match[1] || /google\.|gstatic\.|googleusercontent\.|goo\.gl|youtube\.com\/(?:about|t\/)|support\./i.test(url)) continue;
    details.website = url;
    break;
  }
  const hours = lines.filter((line) => /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\*?\s{2,}\S/i.test(line));
  if (hours.length) details.hours = hours.map((line) => line.replace(/\*/g, "").replace(/\s{2,}/g, " "));
  const start = Math.max(0, lines.findIndex((line) => line === "Partager"));
  const address = lines
    .slice(start + 1, start + 30)
    .find((line) => line.includes(",") && !line.startsWith("[") && !line.startsWith("!") && !STATUS.test(line) && !/^[A-Z0-9]{4}\+[A-Z0-9]{2,}/.test(line) && line.length < 140);
  if (address) details.address = address;
  const rated = lines.map((line) => RATING.exec(line)).find(Boolean);
  if (rated) {
    details.rating = Number(rated[1].replace(",", "."));
    details.reviews = numberOf(rated[2]);
    const after = lines.indexOf(rated[0]);
    const category = lines.slice(after + 1, after + 4).find((line) => line && !SKIP.test(line) && line.length < 60);
    if (category) details.category = category.replace(/[·\s]+$/, "").split("·")[0].trim();
  }
  return details;
}

export async function searchGoogleMaps(what: string, where: string): Promise<Place[]> {
  const markdown = await readPage(mapsSearchUrl(`${what} ${where}`.trim()));
  return parseMapsList(markdown);
}

export async function googlePlaceDetails(name: string, address: string, where: string): Promise<PlaceDetails> {
  const markdown = await readPage(mapsSearchUrl([name, address, where].filter(Boolean).join(" ")));
  const details = parsePlaceDetails(markdown);
  /* a search that matched several places shows a list: open the first one */
  if (!details.name && !details.phone) {
    const first = parseMapsList(markdown)[0];
    if (first) return parsePlaceDetails(await readPage(mapsSearchUrl(`${first.name} ${first.address} ${where}`)));
  }
  return details;
}

/* ── OpenStreetMap fallback ── */

const OSM_TAGS: [RegExp, string][] = [
  [/restau|resto|tajine|pizz|sushi|grill|snack/i, '["amenity"~"^(restaurant|fast_food)$"]'],
  [/caf[eé]|coffee|salon de th[eé]/i, '["amenity"="cafe"]'],
  [/h[oô]tel|riad|maison d'h/i, '["tourism"~"^(hotel|guest_house)$"]'],
  [/dent/i, '["amenity"="dentist"]'],
  [/pharma/i, '["amenity"="pharmacy"]'],
  [/m[eé]decin|docteur|clinique|doctor/i, '["amenity"~"^(doctors|clinic)$"]'],
  [/coiff|barb|hair/i, '["shop"="hairdresser"]'],
  [/beaut|esth[eé]ti|spa|hammam/i, '["shop"~"^(beauty|massage)$"]'],
  [/gym|sport|fitness|salle de sport/i, '["leisure"="fitness_centre"]'],
  [/garage|m[eé]cani|auto/i, '["shop"~"^(car_repair|car)$"]'],
  [/immobili|real estate/i, '["office"="estate_agent"]'],
  [/[eé]cole|school|formation/i, '["amenity"~"^(school|language_school|driving_school)$"]'],
  [/boulang|bakery|p[aâ]tisser/i, '["shop"~"^(bakery|pastry)$"]'],
  [/avocat|lawyer|notaire/i, '["office"~"^(lawyer|notary)$"]'],
  [/v[eê]tement|boutique|clothes|mode/i, '["shop"~"^(clothes|boutique)$"]'],
];

export async function searchOpenStreetMap(what: string, where: string): Promise<Place[]> {
  const geo = (await (
    await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(where || "Casablanca")}`, {
      headers: { "User-Agent": "OpenHiggsfield-leads/1.0 (lead finder)", "Accept-Language": "fr" },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    })
  ).json()) as { osm_type?: string; osm_id?: number; boundingbox?: string[] }[];
  const area = geo[0];
  if (!area?.boundingbox) throw new Error(`OpenStreetMap does not know “${where}”`);
  const [south, north, west, east] = area.boundingbox.map(Number);
  const tag = OSM_TAGS.find(([pattern]) => pattern.test(what))?.[1];
  const filter = tag ?? `["name"~"${what.replace(/["\\]/g, "").slice(0, 40)}",i]`;
  const query = `[out:json][timeout:20];nwr${filter}["name"](${south},${west},${north},${east});out center tags 60;`;
  const response = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "OpenHiggsfield-leads/1.0" },
    body: `data=${encodeURIComponent(query)}`,
    signal: AbortSignal.timeout(28_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`OpenStreetMap answered ${response.status}`);
  const json = (await response.json()) as { elements?: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
  return (json.elements ?? [])
    .filter((element) => element.tags?.name)
    .map((element) => {
      const tags = element.tags!;
      const lat = element.lat ?? element.center?.lat ?? null;
      const lng = element.lon ?? element.center?.lon ?? null;
      const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
      return {
        id: `osm-${element.type}-${element.id}`,
        name: tags.name,
        category: (tags.cuisine ? `${tags.amenity ?? tags.shop ?? ""} · ${tags.cuisine}` : tags.amenity ?? tags.shop ?? tags.tourism ?? tags.office ?? tags.leisure ?? "").replace(/_/g, " "),
        address: [street, tags["addr:city"]].filter(Boolean).join(", "),
        rating: null,
        reviews: null,
        status: tags.opening_hours ?? "",
        lat,
        lng,
        mapsUrl: mapsSearchUrl(`${tags.name} ${street} ${where}`),
        phone: tags.phone ?? tags["contact:phone"],
        website: tags.website ?? tags["contact:website"],
        source: "osm" as const,
      };
    });
}
