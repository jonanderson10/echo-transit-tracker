/*
 * Transit display configuration
 * -----------------------------
 * Rolling "next departures" board for one corner: the soonest buses across
 * every route + direction listed in `rows`, merged and sorted by arrival
 * time. Nothing is pinned to a fixed row; when a bus passes, the next one
 * rolls in.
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
 *   routeLabel       route number shown at left (default: route name)
 *   routeColor       optional hex color; defaults to the API's route color
 *   headsignIncludes optional case-insensitive filter, e.g. "Downtown"
 */
window.TRANSIT_CONFIG = {
  apiBase: "https://tt.horner.tj",

  // Browser/page title only; not drawn on the board.
  title: "Queen Anne Transit",

  // Station label shown above the departure rows.
  locationLabel: "Boston St & Queen Anne Ave N",

  // "arrival" or "departure"
  timeMode: "arrival",

  // How many of the soonest departures (across all rows combined) to show.
  // The board re-sorts itself as buses pass: the next 3 buses either way.
  departuresShown: 3,

  // How often to re-fetch live arrivals. Don't go below 15; the public API
  // allows 60 requests/minute and 10 requests/second per client.
  refreshSeconds: 20,

  // Weather (Open-Meteo, no API key, CORS enabled): current conditions,
  // high/low, feels-like, today's total precipitation and an hourly
  // chance-of-precipitation graph. Set enabled: false to hide it.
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
      headsignIncludes: "Downtown"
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
      stopId: "st:1_3920",      // Queen Anne Ave N & W McGraw St (one block north)
      label: "Downtown",
      routeLabel: "13",
      routeColor: "FDB71A",
      headsignIncludes: "Downtown"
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
