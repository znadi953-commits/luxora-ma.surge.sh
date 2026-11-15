# Third-party notice — Live watch and the agent's team

Two MIT projects shaped these features. Neither is vendored: no file of either repository is
copied into this one — what travelled is an approach, plus the public data endpoints.

## God's Eye View — `src/live/earth.ts`, `/watch`, the agent tool `earth_watch`

[github.com/bilawalsidhu/gods-eye-view](https://github.com/bilawalsidhu/gods-eye-view) by Bilawal
Sidhu, MIT (Copyright (c) 2026 Bilawal Sidhu).

Its 3D globe needs Google Photorealistic 3D tiles (a billed key) and a long-lived Node server, so
it cannot run inside this site. What was adapted is its **data layer** and its idea: one glance that
puts every public signal about a place in the same frame. The feeds were found in its
`DATA_SOURCES.md`; each one is fetched directly here, keyless, and cached in memory:

| Layer | Endpoint used here | Licence / terms |
| --- | --- | --- |
| Aircraft | `api.adsb.lol/v2/point/{lat}/{lon}/{nm}` | ODbL 1.0 |
| Satellites | `celestrak.org/NORAD/elements/gp.php` (propagated here) | public GP elements |
| Earthquakes | `earthquake.usgs.gov/.../summary/2.5_day.geojson` | U.S. public domain |
| Tropical systems | `nhc.noaa.gov/CurrentStorms.json` | U.S. public domain (NWS terms) |
| Weather | `api.open-meteo.com` | CC BY 4.0 |
| Place search | Photon (`photon.komoot.io`), Nominatim | © OpenStreetMap contributors, ODbL |

The orbital propagation in `src/live/earth.ts` (Kepler + J2 secular terms) was written here and
checked against the ISS live feed (within ~0.1°). No Google Maps content, no Cesium, no bundled
models, imagery or datasets from the original project are used.

## Paperclip — `src/agent/team.ts`, the agent tool `delegate`

[github.com/paperclipai/paperclip](https://github.com/paperclipai/paperclip), MIT (Copyright (c)
2025 Paperclip AI).

Paperclip orchestrates a company of agents on its own server, database and workers. This site is a
single serverless app, so only its core move was adapted: **give one goal to several specialists at
once, then let a manager weigh what came back.** `runTeam` fans the goal out to an analyst, a
builder and a critic in parallel through the free AI router; the agent writes the answer. No
Paperclip code, schema or UI is copied.
