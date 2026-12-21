/*
 * Transit display configuration
 * -----------------------------
 * Stop/route IDs below come from the Eastside Urbanism Transit Tracker API
 * (https://tt.horner.tj). To change stops or routes:
 *
 *   python3 tools/find_stops.py <latitude> <longitude> [radius_km]
 *
 * ...then put the stopId and routeId it prints into a row below.
 *
 * Row fields:
 *   routeId          route ID, e.g. "st:1_100219"
 *   stopId           stop ID,  e.g. "st:1_3920"
 *   label            text shown next to the route number (falls back to headsign)
 *   routeLabel       text shown on the left (defaults to route name, "Line" removed)
 *   routeColor       optional hex color; defaults to the color the API returns
 *   badge            true = draw routeLabel in a filled circle (like the D Line in the demo)
 *   headsignIncludes optional case-insensitive filter, e.g. "Downtown"
 */
window.TRANSIT_CONFIG = {
  apiBase: "https://tt.horner.tj",

  // Shown as the browser/page title only; not drawn on the board.
  title: "Queen Anne Transit",

  // "arrival" or "departure"
  timeMode: "arrival",

  // Number of times per route: 1 big "next" time + (timesShown - 1) later times.
  // 1 to 5 works well on the Echo Show 8; 3 matches the demo screenshot.
  timesShown: 3,

  // How often to re-fetch live arrivals. Don't go below 15; the public API
  // allows 60 requests/minute and 10 requests/second per client.
  refreshSeconds: 20,

  // Weather in the top-right corner (Open-Meteo, no API key, CORS enabled).
  // Set enabled: false to hide it.
  weather: {
    enabled: true,
    latitude: 47.6386,
    longitude: -122.3567,
    refreshMinutes: 15
  },

  // Rows are displayed top to bottom in this order.
  // Current setup: Routes 4 and 13 southbound to Downtown from
  // Queen Anne Ave N & W McGraw St (one block north of Boston St),
  // Upper Queen Anne, Seattle.
  rows: [
    {
      routeId: "st:1_100219",   // Route 4 (Seattle Pacific University - Downtown / Judkins Park)
      stopId: "st:1_3920",      // Queen Anne Ave N & W McGraw St
      label: "Downtown",
      routeLabel: "4",
      routeColor: "FDB71A",
      headsignIncludes: "Downtown"
    },
    {
      routeId: "st:1_100028",   // Route 13 (Seattle Pacific University - Downtown)
      stopId: "st:1_3920",      // Queen Anne Ave N & W McGraw St
      label: "Downtown",
      routeLabel: "13",
      routeColor: "FDB71A",
      headsignIncludes: "Downtown"
    }
  ]
};
