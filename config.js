/*
 * Transit display configuration
 * -----------------------------
 * Departure board for one corner. Every route + direction listed in `rows`
 * is one stream. Rows with `pinned: true` occupy the top slots (ordered by
 * soonest next arrival among themselves); the remaining rows compete for the
 * last slot(s) by soonest next arrival:
 *
 *   - each row shows its next bus big, with a tiny two-arc real-time signal
 *     icon when that arrival is based on live vehicle data (no icon when it
 *     is timetable-only);
 *   - the next-departure minutes of all shown rows start at the same x
 *     position;
 *   - the following `followingShown` buses for that same route+direction are
 *     shown after it as dimmer relative-minute numbers (like the reference
 *     transit board:  "8 min ~~ 18 28");
 *   - every departure's minutes are colored by THAT departure's own status:
 *     green shades for real-time, amber shades for timetable-only.
 *
 * Stop/route IDs come from the Eastside Urbanism Transit Tracker API
 * (https://tt.horner.tj). To look up stops near another address:
 *
 *   python3 tools/find_stops.py <latitude> <longitude> [radius_km]
 *
 * Row fields (one route + direction + stop):
 *   routeId          route ID, e.g. "st:1_100219"
 *   stopId           stop ID,  e.g. "st:1_3930"
 *   label            destination shown next to the route number
 *   routeLabel       route number shown at left (defaults to route name)
 *   routeColor       optional hex color; defaults to the API's route color
 *   headsignIncludes optional case-insensitive filter, e.g. "Downtown"
 *   pinned           optional true; pinned rows always fill the top rows in
 *                    soonest-arrival order (the two Downtown routes stay on
 *                    top, swapping between rows 1 and 2 as buses pass, while
 *                    the 3rd row picks the soonest Seattle Pacific bus)
 */
window.TRANSIT_CONFIG = {
  apiBase: "https://tt.horner.tj",

  // Browser/page title only; not drawn on the board.
  title: "Queen Anne Transit",

  // "arrival" or "departure"
  timeMode: "arrival",

  // How many later buses to show after the next one on each row (1-3).
  // The reference board shows 2:  "8 min ~~ 18 28".
  followingShown: 2,

  // How often to re-fetch live arrivals. Don't go below 30; the public API is
  // easy to trip with 429s. Streams are fetched sequentially with a small gap
  // (4 streams every 45 s = ~5.3 requests/minute) and a 429 pauses requests
  // for Retry-After (or 60 seconds) before trying again.
  refreshSeconds: 45,

  // Weather (Open-Meteo forecast + air-quality APIs, no key, CORS enabled):
  // current conditions, high/low, feels-like, today's total precipitation,
  // hourly chance-of-precipitation graph, AQI (US AQI) and UV index.
  // Set enabled: false to hide it.
  weather: {
    enabled: true,
    latitude: 47.63832,
    longitude: -122.35646,
    refreshMinutes: 15
  },

  // Boston St & Queen Anne Ave N, Upper Queen Anne, Seattle.
  // Each row is one route + direction at its nearest stop to that corner.
  rows: [
    {
      routeId: "st:1_100219",   // Route 4 (Seattle Pacific University - Downtown / Judkins Park)
      stopId: "st:1_3930",      // Boston St & Queen Anne Ave N (corner)
      label: "Downtown",
      routeLabel: "4",
      routeColor: "FDB71A",
      headsignIncludes: "Downtown",
      pinned: true
    },
    {
      routeId: "st:1_100219",   // Route 4 northbound / toward SPU
      stopId: "st:1_4370",      // Boston St & 1st Ave N (return stop at the corner)
      label: "Seattle Pacific",
      routeLabel: "4",
      routeColor: "FDB71A",
      headsignIncludes: "Seattle Pacific University"
    },
    {
      routeId: "st:1_100028",   // Route 13 (Seattle Pacific University - Downtown)
      stopId: "st:1_4500",      // Queen Anne Ave N & W Crockett St (one block south, downtown side)
      label: "Downtown",
      routeLabel: "13",
      routeColor: "FDB71A",
      headsignIncludes: "Downtown",
      pinned: true
    },
    {
      routeId: "st:1_100028",   // Route 13 toward SPU
      stopId: "st:1_4490",      // Queen Anne Ave N & Crockett St (one block south)
      label: "Seattle Pacific",
      routeLabel: "13",
      routeColor: "FDB71A",
      headsignIncludes: "Seattle Pacific University"
    }
  ]
};
