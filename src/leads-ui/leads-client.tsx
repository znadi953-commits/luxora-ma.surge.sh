"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CHAT_PREFILL_KEY } from "@/router-ui/prefill";

import { GlyphMark } from "@/visual/glyphs";

import { LeadsMap } from "./leads-map";

/* Leads: businesses of a kind in a city — name, phone, e-mail, website, socials, address,
   rating — in the spirit of google-maps-scraper-kit (MIT). Search, fetch the contacts,
   keep the ones without a website, export a CSV, or build a site for one in the chat. */

type Place = {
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
  /* filled in by "Contacts" */
  emails?: string[];
  instagram?: string;
  facebook?: string;
  linkedin?: string;
  tiktok?: string;
  whatsapp?: string;
  hours?: string[];
  fullAddress?: string;
  checked?: "busy" | "done" | "error";
  note?: string;
};

type Saved = { what: string; where: string; source: string; places: Place[]; at: number };

const STORE = "leads.last.v1";
const LISTS = "leads.lists.v1";
const KINDS = ["Restaurants", "Cafés", "Salons de coiffure", "Dentistes", "Salles de sport", "Hôtels & riads", "Agences immobilières", "Garages auto", "Boulangeries", "Instituts de beauté"];

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* full */
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (response.status === 401) throw new Error("Your session ended — open the studio and sign in again.");
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? `Failed (${response.status})`);
  return data;
}

function csvCell(value: unknown): string {
  const text = Array.isArray(value) ? value.join(" ") : value === null || value === undefined ? "" : String(value);
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(places: Place[]): string {
  const head = ["name", "phone", "email", "website", "category", "address", "rating", "reviews", "instagram", "facebook", "linkedin", "tiktok", "whatsapp", "hours", "maps_url", "source"];
  const rows = places.map((p) => [
    p.name,
    p.phone,
    p.emails,
    p.website,
    p.category,
    p.fullAddress || p.address,
    p.rating,
    p.reviews,
    p.instagram,
    p.facebook,
    p.linkedin,
    p.tiktok,
    p.whatsapp,
    p.hours?.join(" | "),
    p.mapsUrl,
    p.source,
  ]);
  return "\ufeff" + [head, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function whatsappLink(phone: string): string {
  let digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("0")) digits = `212${digits.slice(1)}`; // Moroccan local numbers
  return `https://wa.me/${digits}`;
}

function sitePrompt(place: Place, where: string): string {
  const facts = [
    `adresse : ${place.fullAddress || place.address || where}`,
    place.phone ? `téléphone : ${place.phone}` : "",
    place.emails?.length ? `e-mail : ${place.emails[0]}` : "",
    place.hours?.length ? `horaires : ${place.hours.join(", ")}` : "",
    place.rating ? `note Google : ${place.rating}/5 (${place.reviews ?? 0} avis)` : "",
    place.instagram ? `Instagram : ${place.instagram}` : "",
    place.website ? `site actuel : ${place.website}` : "",
  ].filter(Boolean);
  return [
    `Crée un site web professionnel pour « ${place.name} »${place.category ? `, ${place.category.toLowerCase()}` : ""} à ${where || "Casablanca"}.`,
    `Informations réelles à utiliser : ${facts.join(" · ")}.`,
    "Sections : accueil avec un titre fort, services ou carte avec des prix réalistes, galerie, avis clients, horaires, contact avec carte Google Maps intégrée et bouton WhatsApp. En français, moderne et parfait sur téléphone.",
  ].join("\n");
}

export function LeadsClient() {
  const [what, setWhat] = useState("Restaurants");
  const [where, setWhere] = useState("Casablanca");
  const [places, setPlaces] = useState<Place[]>([]);
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [filter, setFilter] = useState<"all" | "nosite" | "phone" | "top">("all");
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);
  const [lists, setLists] = useState<Saved[]>([]);
  const [pick, setPick] = useState<string | null>(null);
  const stop = useRef(false);

  useEffect(() => {
    const last = load<Saved | null>(STORE, null);
    if (last) {
      setWhat(last.what);
      setWhere(last.where);
      setPlaces(last.places);
      setSource(last.source);
    }
    setLists(load<Saved[]>(LISTS, []));
  }, []);

  useEffect(() => {
    if (places.length) save(STORE, { what, where, source, places, at: Date.now() } satisfies Saved);
  }, [places, what, where, source]);

  const search = async (kind = what, place = where, from?: "osm") => {
    if (!kind.trim() || busy) return;
    setBusy(true);
    setError("");
    setNotes([]);
    setFilter("all");
    try {
      const data = await post<{ places: Place[]; source: string; notes?: string[] }>("/api/leads/search", { what: kind, where: place, source: from });
      setPlaces(data.places);
      setSource(data.source);
      setNotes(data.notes ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const patch = useCallback((id: string, change: Partial<Place>) => {
    setPlaces((list) => list.map((place) => (place.id === id ? { ...place, ...change } : place)));
  }, []);

  /* phone, website and hours from the business's own panel, then e-mail and socials from its site */
  const contacts = useCallback(
    async (place: Place) => {
      patch(place.id, { checked: "busy", note: "" });
      let current = place;
      try {
        if (place.source === "google" || !place.phone) {
          const details = await post<{ phone?: string; website?: string; address?: string; hours?: string[] }>("/api/leads/details", {
            name: place.name,
            address: place.address,
            where,
          });
          current = {
            ...current,
            phone: details.phone || current.phone,
            website: details.website || current.website,
            fullAddress: details.address || current.fullAddress,
            hours: details.hours?.length ? details.hours : current.hours,
          };
          patch(place.id, current);
        }
        if (current.website) {
          const site = await post<{ emails: string[]; instagram?: string; facebook?: string; linkedin?: string; tiktok?: string; whatsapp?: string; phones: string[]; error?: string }>(
            "/api/leads/contacts",
            { website: current.website },
          );
          current = {
            ...current,
            emails: site.emails,
            instagram: site.instagram,
            facebook: site.facebook,
            linkedin: site.linkedin,
            tiktok: site.tiktok,
            whatsapp: site.whatsapp,
            phone: current.phone || site.phones[0],
            note: site.error ?? "",
          };
        }
        patch(place.id, { ...current, checked: "done" });
      } catch (caught) {
        patch(place.id, { checked: "error", note: caught instanceof Error ? caught.message : String(caught) });
      }
    },
    [patch, where],
  );

  const allContacts = async () => {
    const todo = places.filter((place) => place.checked !== "done");
    if (!todo.length) return;
    stop.current = false;
    setBulk({ done: 0, total: todo.length });
    let done = 0;
    /* two at a time: the free page reader allows about 20 pages a minute */
    const queue = [...todo];
    const worker = async () => {
      for (let next = queue.shift(); next && !stop.current; next = queue.shift()) {
        await contacts(next);
        done++;
        setBulk({ done, total: todo.length });
      }
    };
    await Promise.all([worker(), worker()]);
    setBulk(null);
  };

  const shown = useMemo(() => {
    if (filter === "nosite") return places.filter((place) => !place.website);
    if (filter === "phone") return places.filter((place) => place.phone);
    if (filter === "top") return places.filter((place) => (place.rating ?? 0) >= 4.5);
    return places;
  }, [places, filter]);

  const keepList = () => {
    if (!places.length) return;
    const next = [{ what, where, source, places, at: Date.now() }, ...lists.filter((list) => !(list.what === what && list.where === where))].slice(0, 12);
    setLists(next);
    save(LISTS, next);
  };

  const buildSite = (place: Place) => {
    sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify({ text: sitePrompt(place, where), mode: "site", send: true }));
    window.location.href = "/chat";
  };

  const checked = places.filter((place) => place.checked === "done").length;
  const prospects = places.filter((place) => place.checked === "done" && !place.website).length;
  const withPhone = places.filter((place) => place.phone).length;
  const withMail = places.filter((place) => place.emails?.length).length;
  const onMap = places.filter((place) => place.lat !== null && place.lng !== null).length;
  const chosen = pick ? places.find((place) => place.id === pick) ?? null : null;
  const roster = chosen ? [chosen, ...shown.filter((place) => place.id !== chosen.id)] : shown;

  return (
    <main className="rt-page ld-page vz">
      <header className="ld-console-head">
        <div>
          <span className="vz-kicker">the territory · {where || "anywhere"} · {places.length ? `${onMap} on the plate` : "no search yet"}</span>
          <h1>Leads</h1>
          <p>
            Find businesses in any city — phone, e-mail, website, Instagram, rating — then export them or build a website for one. In the spirit of{" "}
            <a href="https://github.com/Mahanaicoach/google-maps-scraper-kit" target="_blank" rel="noreferrer noopener">
              google-maps-scraper-kit
            </a>
            , without Docker: it runs here, free.
          </p>
        </div>
        <div className="ld-stats">
          <div className="ld-stat">
            <span>places</span>
            <b>{places.length}</b>
            <i data-tone="plain">{source === "osm" ? "OSM" : source === "google" ? "Maps" : "—"}</i>
          </div>
          <div className="ld-stat">
            <span>phone</span>
            <b>{withPhone}</b>
            <i data-tone="lime">{places.length ? `${Math.round((withPhone / places.length) * 100)} %` : "—"}</i>
          </div>
          <div className="ld-stat">
            <span>e-mail</span>
            <b>{withMail}</b>
            <i data-tone="plain">{checked ? `${checked} read` : "not yet"}</i>
          </div>
          <div className="ld-stat">
            <span>prospects</span>
            <b>{prospects}</b>
            <i data-tone="amber">no site</i>
          </div>
        </div>
      </header>

      <form
        className="rt-card ld-search ld-panel"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <label>
          <span>What</span>
          <input className="rt-input" value={what} onChange={(event) => setWhat(event.target.value)} placeholder="Restaurants, dentistes, salons…" />
        </label>
        <label>
          <span>Where</span>
          <input className="rt-input" value={where} onChange={(event) => setWhere(event.target.value)} placeholder="Casablanca, Maarif, Rabat Agdal…" />
        </label>
        <button type="submit" className="rt-btn rt-btn--primary" disabled={busy || !what.trim()}>
          {busy ? "Searching…" : (<><GlyphMark id="search" className="ld-ico" /> Search</>)}
        </button>
        <div className="ld-kinds">
          {KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className="rt-chip"
              disabled={busy}
              onClick={() => {
                setWhat(kind);
                void search(kind, where);
              }}
            >
              {kind}
            </button>
          ))}
        </div>
      </form>

      {error ? (
        <p className="rt-error">
          ⚠ {error}{" "}
          <button type="button" className="rt-btn rt-btn--sm" onClick={() => void search(what, where, "osm")}>
            Try OpenStreetMap
          </button>
        </p>
      ) : null}
      {notes.length && source === "osm" ? <p className="rt-faint">{notes.join(" ")} — showing OpenStreetMap instead (phones are rarer there).</p> : null}

      {places.length || (!busy && !error) ? (
        <section className="ld-results">
          {places.length ? (
          <div className="ld-toolbar ld-panel">
            <b>
              {places.length} {source === "osm" ? "places (OpenStreetMap)" : "places (Google Maps)"}
              {checked ? ` · ${checked} with contacts` : ""}
            </b>
            <div className="rt-seg" role="group" aria-label="Filter">
              {(
                [
                  ["all", "All"],
                  ["nosite", "No website"],
                  ["phone", "Has phone"],
                  ["top", "★ 4.5+"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
                  {label}
                </button>
              ))}
            </div>
            <span className="rt-site-spacer" />
            {bulk ? (
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => (stop.current = true)}>
                ⏹ Stop ({bulk.done}/{bulk.total})
              </button>
            ) : (
              <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => void allContacts()} disabled={busy || checked === places.length}>
                <GlyphMark id="data" className="ld-ico" /> Get all contacts
              </button>
            )}
            <button type="button" className="rt-btn rt-btn--sm" onClick={() => download(`leads-${what}-${where}.csv`.replace(/\s+/g, "-").toLowerCase(), toCsv(shown), "text/csv;charset=utf-8")}>
              <GlyphMark id="data" className="ld-ico" /> CSV
            </button>
            <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={keepList} title="Keep this list in this browser">
              Keep
            </button>
          </div>
          ) : null}
          {filter === "nosite" && places.length ? <p className="rt-faint ld-tip">Businesses without a website are the ones to offer one to — “Make a site” builds it in the chat with their real details.</p> : null}

          <div className="ld-split">
            <div className="ld-plate-wrap">
              <LeadsMap
                pins={places.map((place) => ({ id: place.id, name: place.name, lat: place.lat, lng: place.lng, noSite: place.checked === "done" && !place.website, rating: place.rating }))}
                city={where}
                selected={pick}
                onSelect={(id) => setPick((current) => (current === id ? null : id))}
              />
              {chosen ? (
                <aside className="ld-focus">
                  <div className="ld-focus-head">
                    <b>{chosen.name}</b>
                    <button type="button" className="ld-focus-x" onClick={() => setPick(null)} aria-label="Clear selection">
                      ×
                    </button>
                  </div>
                  <div className="ld-focus-rows">
                    <span>kind</span>
                    <b>{chosen.category || "—"}</b>
                    <span>phone</span>
                    <b>{chosen.phone || "—"}</b>
                    <span>site</span>
                    <b>{chosen.website ? "yes" : "none — a prospect"}</b>
                    <span>rating</span>
                    <b>{chosen.rating ? `${chosen.rating.toFixed(1)} ★` : "—"}</b>
                  </div>
                  <div className="ld-focus-acts">
                    <button type="button" className="rt-btn rt-btn--sm" onClick={() => void contacts(chosen)} disabled={chosen.checked === "busy" || Boolean(bulk)}>
                      <GlyphMark id="data" className="ld-ico" /> Contacts
                    </button>
                    <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => buildSite(chosen)}>
                      <GlyphMark id="site" className="ld-ico" /> Make a site
                    </button>
                  </div>
                </aside>
              ) : null}
            </div>
            <div className="ld-grid">
            {!places.length ? (
              <div className="rt-card ld-empty">
                <p>Type a kind of business and a city — or tap one of the chips above.</p>
                <p className="rt-faint">Tip: search a neighbourhood (“Maarif”, “Gauthier”, “Agdal”) to get other businesses than the most famous ones.</p>
              </div>
            ) : null}
            {roster.map((place) => (
              <article key={place.id} className="rt-card ld-card" data-state={place.checked ?? ""} data-pick={pick === place.id ? "1" : "0"}>
                <div className="ld-card-head">
                  <h3>
                    <button
                      type="button"
                      className="ld-card-pick"
                      aria-pressed={pick === place.id}
                      title="Show it on the plate"
                      onClick={() => setPick((current) => (current === place.id ? null : place.id))}
                    >
                      <i aria-hidden />
                      {place.name}
                    </button>
                  </h3>
                  {place.rating ? (
                    <span className="ld-rating" title={`${place.reviews ?? 0} reviews`}>
                      ★ {place.rating.toFixed(1)} <small>({place.reviews ?? 0})</small>
                    </span>
                  ) : null}
                </div>
                <p className="ld-meta">
                  {[place.category, place.fullAddress || place.address].filter(Boolean).join(" · ")}
                  {place.status ? <span className="ld-status"> · {place.status}</span> : null}
                </p>
                <ul className="ld-facts">
                  {place.phone ? (
                    <li>
                      <i className="ld-fact-k">tel</i> <a href={`tel:${place.phone.replace(/\s+/g, "")}`}>{place.phone}</a> ·{" "}
                      <a href={place.whatsapp ?? whatsappLink(place.phone)} target="_blank" rel="noreferrer noopener">
                        WhatsApp
                      </a>
                    </li>
                  ) : null}
                  {place.emails?.length ? (
                    <li>
                      <i className="ld-fact-k">mail</i>{" "}
                      {place.emails.map((email) => (
                        <a key={email} href={`mailto:${email}`}>
                          {email}{" "}
                        </a>
                      ))}
                    </li>
                  ) : null}
                  {place.website ? (
                    <li>
                      <i className="ld-fact-k">web</i>{" "}
                      <a href={place.website} target="_blank" rel="noreferrer noopener">
                        {place.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                      </a>
                    </li>
                  ) : place.checked === "done" ? (
                    <li className="ld-nosite">
                      <i className="ld-fact-k">web</i> No website — a prospect
                    </li>
                  ) : null}
                  {place.instagram || place.facebook || place.linkedin || place.tiktok ? (
                    <li className="ld-socials">
                      {place.instagram ? (
                        <a href={place.instagram} target="_blank" rel="noreferrer noopener">
                          Instagram
                        </a>
                      ) : null}
                      {place.facebook ? (
                        <a href={place.facebook} target="_blank" rel="noreferrer noopener">
                          Facebook
                        </a>
                      ) : null}
                      {place.linkedin ? (
                        <a href={place.linkedin} target="_blank" rel="noreferrer noopener">
                          LinkedIn
                        </a>
                      ) : null}
                      {place.tiktok ? (
                        <a href={place.tiktok} target="_blank" rel="noreferrer noopener">
                          TikTok
                        </a>
                      ) : null}
                    </li>
                  ) : null}
                  {place.hours?.length ? (
                    <li>
                      <details>
                        <summary><i className="ld-fact-k">hre</i> Opening hours</summary>
                        {place.hours.map((line) => (
                          <div key={line}>{line}</div>
                        ))}
                      </details>
                    </li>
                  ) : null}
                </ul>
                {place.note ? <p className="rt-faint ld-note">{place.note}</p> : null}
                <div className="ld-actions">
                  <button type="button" className="rt-btn rt-btn--sm" onClick={() => void contacts(place)} disabled={place.checked === "busy" || Boolean(bulk)}>
                    {place.checked === "busy" ? "…" : place.checked === "done" ? "↻ Contacts" : (<><GlyphMark id="data" className="ld-ico" /> Contacts</>)}
                  </button>
                  <a className="rt-btn rt-btn--sm rt-btn--ghost" href={place.mapsUrl} target="_blank" rel="noreferrer noopener">
                    <GlyphMark id="map" className="ld-ico" /> Maps
                  </a>
                  <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => buildSite(place)}>
                    <GlyphMark id="site" className="ld-ico" /> Make a site
                  </button>
                </div>
              </article>
            ))}
            </div>
          </div>
        </section>
      ) : null}

      {lists.length ? (
        <section className="rt-card ld-lists">
          <b>Kept lists</b>
          <div className="ld-list-row">
            {lists.map((list) => (
              <button
                key={`${list.what}-${list.where}-${list.at}`}
                type="button"
                className="rt-chip"
                onClick={() => {
                  setWhat(list.what);
                  setWhere(list.where);
                  setPlaces(list.places);
                  setSource(list.source);
                  setFilter("all");
                }}
              >
                {list.what} · {list.where} ({list.places.length})
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <p className="rt-faint ld-legal">
        Use it like a person would: a few searches at a time. Phones and e-mails are personal data — contact businesses politely, follow Morocco's law 09-08 (CNDP)
        and remove anyone who asks. Data comes from public pages (Google Maps through the free r.jina.ai reader, OpenStreetMap, the businesses' own websites).
      </p>
    </main>
  );
}
