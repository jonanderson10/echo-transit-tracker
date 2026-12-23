# Echo Show 8 Transit Tracker

A single static web page that turns an Echo Show 8 (2nd gen, LineageOS 18.1 +
OpenKiosk) into a pixel-art bus departure board. No build step and no
server-side code: the page calls public CORS-enabled APIs directly.

Live at **<https://jonanderson10.github.io/echo-transit-tracker/>**.

Current setup: a departure board for **Boston St & Queen Anne Ave N**, Upper
Queen Anne, Seattle. Route + direction streams for Routes 4 and 13 in **both
directions** at the four stops the user tracks:

| Stop | Route / direction |
| --- | --- |
| `st:1_3930` Boston St & Queen Anne Ave N | 4 → Downtown |
| `st:1_4370` Boston St & 1st Ave N | 4 → Seattle Pacific |
| `st:1_4500` Queen Anne Ave N & W Crockett St | 13 → Downtown |
| `st:1_4490` Queen Anne Ave N & Crockett St | 13 → Seattle Pacific |

The two **Downtown** streams are permanently pinned to rows 1 and 2, ordered by
soonest next bus (they swap between rows 1 and 2 as buses pass). Row 3 is the
**soonest next Seattle Pacific bus** from either route (the other SPU stream
stays hidden). Each row shows its **next bus big** as relative
minutes — no absolute clock time — laid out in a three-column ETA grid: the
next-departure cell is right-justified (digits align next to `min`), and the
two following buses are left-justified on fixed vertical lines. Columns line up
on every row and the grid ends on the board's right margin. A tiny **two-arc signal icon** sits
at the top-right of the number **only when that arrival is based on live
vehicle data** (no icon for timetable-only). After it, the **following two
buses for that same route + direction** appear as relative-minute numbers in
progressively dimmer shades (reference board style: `8 min ~~~~ 18 28`). Every
departure's minutes are colored by **that departure's own status**: green
shades when real-time, amber shades when timetable-only.

The weather card in the top-right puts the **hourly chance-of-precipitation
graph on the left** (with today's predicted total precipitation and a
plain-language summary, or a `DRY ALL DAY` / `DRY REST OF DAY` state). The
conditions block on the right is a tidy fixed-width column: pixel icon left
and temperature/condition right-aligned on top, with a **two-column meta table
below** (H/L + AQI on the left column, FEELS + UV on the right column, both
right-aligned within their column) covering today's high/low, feels-like, and
**AQI (US AQI + category) and UV index**.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell |
| `style.css` | Pixel board layout and colors |
| `app.js` | Clock, departures, weather, AQI/UV, offline handling |
| `config.js` | Route/direction rows, refresh interval, weather location — edit this |
| `preview.png` | Screenshot of the board at 1280×800 with live data |
| `assets/Pixolletta8px.woff2` | Pixel font from the Eastside Urbanism Transit Tracker project |
| `tools/find_stops.py` | Helper to look up stop/route IDs near any lat/lon |
| `ROOT-GUIDE.md` | Step-by-step Echo Show 8 Gen 2 unlock, LineageOS and OpenKiosk setup on macOS |

## Colors

| Color | Meaning |
| --- | --- |
| Yellow | Route numbers, clock, current temperature |
| White | Destinations |
| Green + two-arc signal icon | Any departure is real-time (live vehicle tracking); LIVE dot |
| Amber, no icon | Departure is scheduled-only (timetable, no live vehicle yet) |
| Dimmer greens / ambers | The following two buses for that direction, each in its **own** status color, stepping down in shade (second brighter, third dimmer) |
| Red (number + matching live icon) | DUE now (live vehicle) / offline; scheduled-only DUE is amber |
| Sky blue | Precipitation total, chance-of-rain graph, rain summary |
| Gray | Date, `min`, updated time, secondary labels |

The API does not expose scheduled-vs-predicted times or delay minutes, so
"late" cannot be calculated. Green therefore means **real-time tracked**, amber
means **timetable only**, and red is reserved for DUE / offline states.

AQI value color: green Good, yellow Moderate, orange Sensitive, red Unhealthy,
purple Very High / Hazardous. UV value color: green Low, yellow Moderate,
orange High, red Very High, purple Extreme.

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
direction at one stop**:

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

Notes:

- `followingShown: 2` is how many later buses for the same route + direction
  appear after the next one (1–3 works; the reference uses 2).
- 3-digit waiting times (100+ min) get a slightly smaller font (`is-wide`) so
  they stay inside their fixed columns instead of spilling past the margin.
- Every stream is fetched with its own small request
  (`/schedule/{routeId,stopId}?limit=10`), so each row has its own next three
  buses for that direction. Requests are sent sequentially with a short gap and
  refreshed every 45 s (~5.3 requests/minute for 4 streams). If the API answers
  `429`, the page pauses schedule requests for `Retry-After` (or 60 seconds) and
  keeps the last known trips until it resumes.
- Add `pinned: true` to a row to keep it in the top group (the two Downtown
  rows use this). Pinned rows are ordered among themselves by next bus arrival
  time; remaining rows fill the rest of the 3-row board by next arrival, and
  rows with no upcoming buses drop to the bottom of their group.
- Use one stop per route + direction: the same bus appears at paired stops
  20–50 s apart, so multiple stops for the same direction would duplicate it.
- The signal icon is shown only when the next bus's `isRealtime` flag is true.
  It is never shown for timetable-only arrivals. Following buses show only
  numbers (no icon), each colored green if that later trip is real-time or
  amber if it is timetable-only.
- `headsignIncludes` is how you pick a direction when both directions share a
  stop ID. Use a word that only appears in the headsign you want.
- Weather is Open-Meteo, refreshed every 15 minutes. AQI (US AQI) and UV index
  come from Open-Meteo's Air Quality API. The precipitation graph sits on the
  left of the weather card and the conditions block is right-aligned in the
  top-right corner. Set `weather.enabled: false` to hide the weather panel.

## Deploying

The page is fully static. This copy is hosted on **GitHub Pages** from
`main` of the public repo `jonanderson10/echo-transit-tracker`: just commit and
push, and Pages rebuilds in under a minute. The OpenKiosk homepage on the Show
points at that URL. On the Show, tap the rectangular **REFRESH** button in the
bottom-right footer to reload immediately with cache-busted HTML, CSS and JS
query URLs, so new deploys are picked up right away; otherwise OpenKiosk's
auto-refresh reloads it every 30 minutes.

Other options: Cloudflare Pages / Netlify Drop (drag the folder in), or any
small web server on your LAN. See [`ROOT-GUIDE.md`](ROOT-GUIDE.md).

## Data sources and credits

- Live arrivals, stop search, route lists: [Eastside Urbanism Transit Tracker
  API](https://github.com/tjhorner/transit-tracker-api), public instance at
  `https://tt.horner.tj`. No API key.
- Weather: [Open-Meteo](https://open-meteo.com/) forecast API.
- AQI and UV index: [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api).
- Font: `Pixolletta8px`, redistributed by the [Eastside Urbanism Transit
  Tracker](https://github.com/EastsideUrbanism/transit-tracker) project (free
  for personal use).
- Layout inspired by the Transit Tracker device and the screenshot from
  @ahmetb's post.

The APIs are community services; be considerate. Don't set the refresh
interval below 30 seconds, and don't open dozens of copies of the page in
parallel. The transit feed can return `429 Too Many Requests` if reloaded
repeatedly; the page backs off automatically when that happens.
