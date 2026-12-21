# Echo Show 8 Transit Tracker

A single static web page that turns an Echo Show 8 (2nd gen, LineageOS 18.1 +
OpenKiosk) into a pixel-art bus departure board. No build step and no
server-side code: the page calls public CORS-enabled APIs directly.

Live at **<https://jonanderson10.github.io/echo-transit-tracker/>**.

Current setup: a rolling **next 3 departures** board for
**Boston St & Queen Anne Ave N**, Upper Queen Anne, Seattle — Routes 4 and 13
in **both directions**, merged and sorted by arrival time. Nothing is pinned
to a row: whichever three buses leave soonest are shown, and the list shifts as
buses pass.

Weather in the top-right shows current conditions (pixel icon, °F/°C, label),
today's high/low and feels-like, today's predicted total precipitation, and an
hourly chance-of-precipitation graph with a plain-language summary (or a
`DRY ALL DAY` / `DRY REST OF DAY` state).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell |
| `style.css` | Pixel board layout and colors |
| `app.js` | Clock, rolling departures, weather, offline handling |
| `config.js` | Route/direction streams, refresh interval, weather location — edit this |
| `preview.png` | Screenshot of the board at 1280×800 with live data |
| `assets/Pixolletta8px.woff2` | Pixel font from the Eastside Urbanism Transit Tracker project |
| `tools/find_stops.py` | Helper to look up stop/route IDs near any lat/lon |
| `ROOT-GUIDE.md` | Step-by-step Echo Show 8 Gen 2 unlock, LineageOS and OpenKiosk setup on macOS |

## Colors

| Color | Meaning |
| --- | --- |
| Yellow | Route numbers, clock, current temperature |
| White | Destinations |
| Green + full signal bars | Real-time arrival (live vehicle tracking) and the LIVE dot |
| Amber + dim signal bars | Scheduled-only arrival (no live vehicle yet) |
| Red | DUE now (live) / offline |
| Sky blue | Precipitation total, chance-of-rain graph, rain summary |
| Gray | Date, minute-of-day clock times, updated time, secondary labels |

The API does not expose scheduled-vs-predicted times or delay minutes, so
"late" cannot be calculated. Green therefore means **real-time tracked**, amber
means **timetable only**, and red is reserved for DUE / offline states.

## Preview on your Mac

```sh
cd ~/echo-transit-tracker
python3 -m http.server 8080
```

Open <http://localhost:8080/> in a browser. Resize the window to something
16:10 (or use device toolbar at 1280×800) to see it as it will appear on the
Show. Click around until it fits; there is no UI on the page itself.

To regenerate `preview.png` headlessly with the cached Playwright Chromium:

```sh
CHROME="$HOME/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1280,800 --virtual-time-budget=9000 \
  --screenshot="$PWD/preview.png" http://localhost:8080/
```

## Changing stops or routes

Run the helper with the latitude and longitude of the corner:

```sh
cd ~/echo-transit-tracker
python3 tools/find_stops.py 47.6386 -122.3567 0.6
```

It prints nearby stops with their `stopId`, each route's `routeId`, and the
headsigns. Then edit `rows` in `config.js`. Each row is **one route + one
direction at one stop**, closest to the corner:

```js
{
  routeId: "st:1_100219",          // route 4
  stopId: "st:1_3930",             // Boston St & Queen Anne Ave N
  label: "Downtown",               // destination shown after the route number
  routeLabel: "4",                 // route number shown at left
  routeColor: "FDB71A",            // optional hex (defaults to API route color)
  headsignIncludes: "Downtown"     // direction filter (case-insensitive)
}
```

The shipped config uses four streams:

| Route | Direction | Stop | Headsign filter |
| --- | --- | --- | --- |
| 4 | Downtown | `st:1_3930` Boston St & Queen Anne Ave N | `Downtown` |
| 4 | Seattle Pacific | `st:1_4370` Boston St & 1st Ave N | `Seattle Pacific University` |
| 13 | Downtown | `st:1_3920` Queen Anne Ave N & W McGraw St | `Downtown` |
| 13 | Seattle Pacific | `st:1_4490` Queen Anne Ave N & Crockett St | `Seattle Pacific University` |

Notes:

- `departuresShown: 3` is how many of the soonest trips across all rows are
  shown. Up to 6 works; above 3 the layout automatically shrinks the type.
- The page makes **one** combined schedule request for every row
  (`/schedule/{pairs}?limit=10`); the API caps `limit` at 10 trips total,
  which is plenty to fill the top 3 across these streams. Trips are deduped by
  `tripId`, matched back to their row, sorted by time, and past trips drop off
  (a trip within the last 45 s shows `DUE`).
- Use one stop per route+direction: the same bus appears at paired stops
  20–50 s apart, so multiple stops for the same direction would duplicate it.
- `headsignIncludes` is how you pick a direction when both directions share a
  stop ID. Use a word that only appears in the headsign you want.
- The default poll is every 20 seconds (the API allows 60/min and 10/sec).
- Weather is Open-Meteo, refreshed every 15 minutes. Set `weather.enabled:
  false` to hide the weather panel.

## Deploying

The page is fully static. This copy is hosted on **GitHub Pages** from
`main` of the public repo `jonanderson10/echo-transit-tracker`: just commit and
push, and Pages rebuilds in under a minute. The OpenKiosk homepage on the Show
points at that URL.

Other options: Cloudflare Pages / Netlify Drop (drag the folder in), or any
small web server on your LAN. See [`ROOT-GUIDE.md`](ROOT-GUIDE.md).

## Data sources and credits

- Live arrivals, stop search, route lists: [Eastside Urbanism Transit Tracker
  API](https://github.com/tjhorner/transit-tracker-api), public instance at
  `https://tt.horner.tj`. No API key.
- Weather: [Open-Meteo](https://open-meteo.com/) (no key).
- Font: `Pixolletta8px`, redistributed by the [Eastside Urbanism Transit
  Tracker](https://github.com/EastsideUrbanism/transit-tracker) project (free
  for personal use).
- Layout inspired by the Transit Tracker device and the screenshot from
  @ahmetb's post.

The Transit Tracker API is a community service; be considerate. Don't set the
refresh interval below 15 seconds, and don't open dozens of copies of the page
in parallel.
