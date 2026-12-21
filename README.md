# Echo Show 8 Transit Tracker

A single static web page that turns an Echo Show 8 (2nd gen, LineageOS 18.1 +
OpenKiosk) into a pixel-art bus arrival board. No build step and no server-side
code: the page calls a public CORS-enabled API directly.

Current config: **Routes 4 and 13 southbound to Downtown**, from the stop at
**Queen Anne Ave N & W McGraw St** (one block north of Boston St), Upper Queen
Anne, Seattle.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell |
| `style.css` | Pixel board layout and colors |
| `app.js` | Clock, live arrivals, weather, offline handling |
| `config.js` | Routes/stops, refresh interval, weather location — edit this |
| `preview.png` | Screenshot of the board at 1280×800 with live data |
| `assets/Pixolletta8px.woff2` | Pixel font from the Eastside Urbanism Transit Tracker project |
| `tools/find_stops.py` | Helper to look up stop/route IDs near any lat/lon |
| `ROOT-GUIDE.md` | Step-by-step Echo Show 8 Gen 2 unlock, LineageOS and OpenKiosk setup on macOS |

## Preview on your Mac

```sh
cd ~/echo-transit-tracker
python3 -m http.server 8080
```

Open <http://localhost:8080/> in a browser. Resize the window to something
16:10 (or use device toolbar at 1280×800) to see it as it will appear on the
Show. Click around until it fits; there is no UI on the page itself.

## Changing stops or routes

Run the helper with the latitude and longitude of where you are leaving from:

```sh
cd ~/echo-transit-tracker
python3 tools/find_stops.py 47.6386 -122.3567 0.6
```

It prints nearby stops with their `stopId`, each route's `routeId`, and the
headsigns. Example output line:

```
st:1_3920  Queen Anne Ave N & W McGraw St  (0.16 km)
    route 4        routeId=st:1_100219  -> Judkins Park Downtown Seattle; ...
    route 13       routeId=st:1_100028  -> Downtown Seattle; Downtown Only; ...
```

Then edit `rows` in `config.js`:

```js
{
  routeId: "st:1_100219",
  stopId: "st:1_3920",
  label: "Downtown",             // fixed label shown after the route number
  routeLabel: "4",               // shown at left
  routeColor: "FDB71A",          // optional hex (no # needed)
  badge: false,                  // true = filled circle, e.g. D Line demo
  headsignIncludes: "Downtown"   // optional direction filter (case-insensitive)
}
```

Notes:

- `timesShown: 3` shows the next bus big, plus two later ones. Up to 5 works;
  with more than 3 rows the layout automatically shrinks the type.
- `headsignIncludes` is how you pick a direction when both directions use the
  same stop ID. Use a word that only appears in the headsign you want.
- For the D Line badge look from the screenshot, set
  `badge: true`, `routeLabel: "D"`, `routeColor: "9C182F"`.
- Multiple rows can point at the same stop; the page makes one combined API
  request for all of them.
- The default poll is every 20 seconds (the API allows 60/min and 10/sec).

## Deploying

The page is fully static. Any of these works:

- **GitHub Pages** (free): create a repo, push this folder, enable Pages.
- **Cloudflare Pages / Netlify Drop**: drag the `echo-transit-tracker` folder in.
- **Any small web server** on your LAN, if you don't mind keeping it running.

Use the resulting URL as the OpenKiosk homepage on the Show. See
[`ROOT-GUIDE.md`](ROOT-GUIDE.md).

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
