/*
 * Echo Show 8 transit board
 * -------------------------
 * Reads window.TRANSIT_CONFIG from config.js.
 *
 * Departure board: every route+direction listed in cfg.rows is a stream. Rows
 * with `pinned: true` occupy the top slots (ordered by soonest next arrival
 * among themselves); remaining rows fill the rest of the board by soonest next
 * arrival. Each row shows the
 * next bus big, a tiny two-arc signal icon only when that arrival is real-time
 * (never for timetable-only), and the following `followingShown` buses for that
 * same direction as dimmer relative-minute numbers (reference board style:
 * "8 min ~~ 18 28"). Each departure's minute number is colored by that
 * departure's own real-time vs timetable-only status.
 *
 * Live arrivals come from the Eastside Urbanism Transit Tracker API:
 *   GET https://tt.horner.tj/schedule/{routeId,stopId}?limit=10  (one per row)
 * That endpoint is CORS-enabled, so this page needs no server or API key.
 *
 * Weather comes from Open-Meteo (also CORS-enabled, no API key): current
 * conditions, high/low, feels-like, today's precipitation total, and an
 * hourly precipitation-probability chart for the day.
 */
(() => {
  "use strict";

  const cfg = Object.assign(
    {
      apiBase: "https://tt.horner.tj",
      title: "Transit",
      locationLabel: "",
      timeMode: "arrival",
      followingShown: 2,
      refreshSeconds: 45,
      weather: { enabled: false },
      rows: []
    },
    window.TRANSIT_CONFIG || {}
  );

  const streams = Array.isArray(cfg.rows) ? cfg.rows.filter(Boolean) : [];
  const followingShown = Math.max(
    1,
    Math.min(3, Math.floor(Number(cfg.followingShown != null ? cfg.followingShown : 2) || 2))
  );
  const maxRows = 3;
  const refreshMs = Math.max(30, Number(cfg.refreshSeconds) || 45) * 1000;
  const apiBase = String(cfg.apiBase || "https://tt.horner.tj").replace(/\/+$/, "");
  const timeMode = cfg.timeMode === "departure" ? "departure" : "arrival";

  document.title = cfg.title || "Transit";

  const $ = (id) => document.getElementById(id);

  const boardEl = $("board");
  const departuresEl = $("departures");
  const clockTimeEl = $("clock-time");
  const clockDateEl = $("clock-date");
  const liveLabelEl = $("live-label");
  const updatedLabelEl = $("updated-label");
  const updatedSepEl = $("updated-sep");
  const refreshBtnEl = $("refresh-btn");
  const weatherEl = $("weather");
  const weatherIconEl = $("weather-icon");
  const weatherFEl = $("weather-f");
  const weatherCEl = $("weather-c");
  const weatherCondEl = $("weather-cond");
  const weatherHighEl = $("weather-high");
  const weatherLowEl = $("weather-low");
  const weatherFeelsEl = $("weather-feels");
  const weatherMetaEl = document.querySelector(".weather-meta");
  const weatherPrecipEl = $("weather-precip");
  const rainSummaryEl = $("rain-summary");
  const rainGraphEl = $("rain-graph");
  const weatherAqiEl = $("weather-aqi");
  const weatherAqiTagEl = $("weather-aqi-tag");
  const weatherUvEl = $("weather-uv");
  const weatherUvTagEl = $("weather-uv-tag");

  // Up to three rows are shown; keep full size for any configured stream count.
  document.documentElement.style.setProperty("--row-scale", "1");

  // ---------------------------------------------------------------------------
  // DOM setup: one row per route + direction
  // ---------------------------------------------------------------------------

  // Tiny two-arc live signal icon: two nested quarter-circle arcs opening
  // toward the bottom-left, drawn as stair-stepped pixel blocks on a 12x12
  // grid to match the board's pixel type (like the reference radio-wave glyph).
  const SIGNAL_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" ' +
    'shape-rendering="crispEdges" aria-hidden="true">' +
    rects(
      [
        // outer arc
        [0, 0, 4, 1], [0, 1, 6, 1], [3, 2, 4, 1], [5, 3, 3, 1],
        [6, 4, 3, 1], [7, 5, 3, 1], [8, 6, 3, 1], [9, 7, 3, 1],
        [9, 8, 3, 1], [9, 9, 3, 1], [9, 10, 3, 1], [10, 11, 2, 1],
        // inner arc
        [0, 5, 3, 1], [0, 6, 4, 1], [2, 7, 3, 1], [4, 8, 2, 1],
        [4, 9, 3, 1], [5, 10, 2, 1], [6, 11, 2, 1]
      ],
      "currentColor"
    ) +
    "</svg>";

  const depViews = streams.map((row, index) => {
    const el = document.createElement("div");
    el.className = "dep is-empty";

    const routeEl = document.createElement("span");
    routeEl.className = "route";

    const destEl = document.createElement("span");
    destEl.className = "dest";

    const etaEl = document.createElement("span");
    etaEl.className = "eta";

    // "8 [two-arc icon] min"
    const nextEl = document.createElement("span");
    nextEl.className = "next-wrap";
    const nextNumEl = document.createElement("span");
    nextNumEl.className = "next-num";
    const signalEl = document.createElement("span");
    signalEl.className = "signal";
    signalEl.setAttribute("aria-hidden", "true");
    signalEl.innerHTML = SIGNAL_SVG;
    signalEl.hidden = true;
    const unitEl = document.createElement("span");
    unitEl.className = "unit";
    unitEl.textContent = "min";
    const nextMainEl = document.createElement("span");
    nextMainEl.className = "next-main";
    nextMainEl.append(nextNumEl, signalEl);
    nextEl.append(nextMainEl, unitEl);

    // Following buses for the same direction, as dimmer relative minutes.
    const laterEls = [];
    for (let k = 0; k < followingShown; k++) {
      const laterEl = document.createElement("span");
      laterEl.className = `later later-${k + 2}`;
      laterEl.hidden = true;
      laterEls.push(laterEl);
    }

    etaEl.append(nextEl, ...laterEls);
    el.append(routeEl, destEl, etaEl);
    departuresEl.appendChild(el);

    return {
      row,
      index,
      el,
      routeEl,
      destEl,
      nextEl,
      nextNumEl,
      signalEl,
      unitEl,
      laterEls,
      trips: [],
      loaded: false,
      failed: false,
      sig: ""
    };
  });

  if (!depViews.length) {
    const note = document.createElement("div");
    note.className = "dep is-empty no-routes";
    note.textContent = "NO ROUTES CONFIGURED";
    departuresEl.appendChild(note);
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const pad2 = (n) => String(n).padStart(2, "0");

  function formatTime12(tsSeconds) {
    const date = new Date(tsSeconds * 1000);
    let h = date.getHours();
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return `${h}:${pad2(date.getMinutes())} ${ampm}`;
  }

  function pairKey(row) {
    if (!row.routeId || !row.stopId) return "";
    return `${row.routeId},${row.stopId}`;
  }

  function tripTime(trip) {
    const primary = timeMode === "departure" ? trip.departureTime : trip.arrivalTime;
    const fallback = timeMode === "departure" ? trip.arrivalTime : trip.departureTime;
    const value = Number(primary != null ? primary : fallback);
    return Number.isFinite(value) ? value : 0;
  }

  function normalizeColor(value) {
    if (!value) return "";
    const text = String(value).trim();
    if (!text) return "";
    if (text.startsWith("#") || text.startsWith("rgb") || text.startsWith("hsl")) return text;
    if (/^[0-9a-fA-F]{3,8}$/.test(text)) return `#${text}`;
    return "";
  }

  function shortRouteName(name) {
    return String(name || "").replace(/\s*line$/i, "").trim();
  }

  // ---------------------------------------------------------------------------
  // Clock
  // ---------------------------------------------------------------------------

  function tickClock() {
    const now = new Date();
    let h = now.getHours();
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    clockTimeEl.textContent = `${h}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())} ${ampm}`;
    clockDateEl.textContent = `${WEEKDAYS[now.getDay()]} \u00b7 ${MONTHS[now.getMonth()]} ${now.getDate()}`;
  }

  // ---------------------------------------------------------------------------
  // Departures: one row per route + direction, sorted by next arrival
  // ---------------------------------------------------------------------------

  let loadedOnce = false;
  let lastUpdate = null;
  let lastError = false;

  function streamUpcoming(view, nowSec) {
    const row = view.row;
    const needle = row.headsignIncludes ? String(row.headsignIncludes).toLowerCase() : "";
    const seen = new Set();
    const out = [];
    for (const trip of view.trips) {
      if (!trip) continue;
      if (trip.routeId !== row.routeId || trip.stopId !== row.stopId) continue;
      if (needle && !String(trip.headsign || "").toLowerCase().includes(needle)) continue;
      const t = tripTime(trip);
      if (!(t > 0) || t < nowSec - 45) continue;
      if (trip.tripId) {
        if (seen.has(trip.tripId)) continue;
        seen.add(trip.tripId);
      }
      out.push({ trip, t });
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  }

  function streamEmptyMessage(view) {
    if (!view.loaded && view.failed) return "UNAVAILABLE";
    if (!view.loaded) return "CONNECTING...";
    return "NO MORE BUSES";
  }

  function renderDepartures() {
    const nowMs = Date.now();
    const nowSec = nowMs / 1000;

    // Pick each stream's next bus plus its following `followingShown` buses.
    const entries = depViews.map((view) => ({
      view,
      upcoming: streamUpcoming(view, nowSec).slice(0, 1 + followingShown)
    }));

    // Pinned rows fill the top slots, ordered by next arrival among themselves
    // and ahead of all unpinned rows; rows without upcoming buses go last
    // within their group.
    const isPinned = (view) => !!(view.row && view.row.pinned);
    const ordered = entries.slice().sort((a, b) => {
      const pa = isPinned(a.view) ? 0 : 1;
      const pb = isPinned(b.view) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      const ta = a.upcoming.length ? a.upcoming[0].t : Infinity;
      const tb = b.upcoming.length ? b.upcoming[0].t : Infinity;
      if (ta !== tb) return ta - tb;
      return a.view.index - b.view.index;
    });

    // Only the `maxRows` lines with the soonest next buses are shown.
    const shown = ordered.slice(0, maxRows);
    const hiddenViews = ordered.slice(maxRows);
    for (const e of hiddenViews) e.view.el.hidden = true;

    const orderKey = shown.map((e) => e.view.index).join(",");
    if (orderKey !== renderDepartures._orderKey) {
      renderDepartures._orderKey = orderKey;
      for (const e of shown) departuresEl.appendChild(e.view.el);
    }

    for (const { view: views, upcoming } of shown) {
      views.el.hidden = false;
      const el = views.el;
      const next = upcoming[0];

      // Route badge + destination come from config (trip data as fallback).
      const firstTrip = next && next.trip;
      const label = views.row.routeLabel || shortRouteName(firstTrip && firstTrip.routeName) || "?";
      const color =
        normalizeColor(views.row.routeColor) ||
        normalizeColor(firstTrip && firstTrip.routeColor) ||
        "#f6c945";
      const sig = `${label}|${color}`;
      if (views.sig !== sig) {
        views.sig = sig;
        views.routeEl.textContent = label;
        views.routeEl.style.color = color;
      }
      views.destEl.textContent = views.row.label || (firstTrip && firstTrip.headsign) || "";

      // Reset per-row state. The signal icon is hidden unless the next bus is
      // live-tracked — never shown for timetable-only arrivals.
      el.classList.remove("is-empty", "is-live", "is-sched", "is-due");
      views.signalEl.hidden = true;
      views.unitEl.hidden = false;

      if (!next) {
        el.classList.add("is-empty");
        views.nextNumEl.textContent = "--";
        views.nextNumEl.classList.remove("is-wide");
        views.unitEl.hidden = true;
        views.laterEls.forEach((laterEl, k) => {
          laterEl.hidden = k !== 0;
          laterEl.className = "later later-2";
          laterEl.textContent = k === 0 ? streamEmptyMessage(views) : "";
        });
        el.removeAttribute("aria-label");
        continue;
      }

      const live = !!next.trip.isRealtime;
      const mins = Math.floor((next.t * 1000 - nowMs) / 60000);
      const due = mins <= 0;

      el.classList.add(live ? "is-live" : "is-sched");
      if (due) el.classList.add("is-due");

      if (due) {
        views.nextNumEl.textContent = "DUE";
        // Keep the unit element in the layout (CSS hides it visually) so DUE
        // keeps the same cell width/position as numeric minutes.
        views.unitEl.hidden = false;
      } else {
        views.nextNumEl.textContent = String(mins);
        views.unitEl.hidden = false;
      }
      views.nextNumEl.classList.toggle("is-wide", /^\d{3,}$/.test(views.nextNumEl.textContent));
      views.signalEl.hidden = !live;

      // Following buses: relative minutes from now, in dimmer colors.
      const laterMinutes = [];
      views.laterEls.forEach((laterEl, k) => {
        const later = upcoming[k + 1];
        if (!later) {
          laterEl.hidden = true;
          laterEl.textContent = "";
          laterEl.className = `later later-${k + 2}`;
          return;
        }
        const m = Math.max(0, Math.floor((later.t * 1000 - nowMs) / 60000));
        laterMinutes.push(m);
        const text = String(m);
        laterEl.hidden = false;
        laterEl.textContent = text;
        laterEl.className = `later later-${k + 2} ${
          later.trip.isRealtime ? "is-rt" : "is-sched"
        }${text.length >= 3 ? " is-wide" : ""}`;
      });

      const laterText = laterMinutes.length ? `, then ${laterMinutes.join(" and ")} min` : "";
      el.setAttribute(
        "aria-label",
        `Route ${label} to ${views.destEl.textContent}, ${
          due ? "due now" : mins + (mins === 1 ? " minute" : " minutes")
        }${live ? " real-time" : " scheduled"}${laterText}`
      );
    }
  }

  function renderStatus() {
    boardEl.classList.toggle("offline", lastError);
    if (lastError) {
      liveLabelEl.textContent = "OFFLINE";
      updatedLabelEl.textContent = lastUpdate
        ? `LAST UPDATED ${formatTime12(lastUpdate.getTime() / 1000)}`
        : "RETRYING";
    } else if (lastUpdate) {
      liveLabelEl.textContent = "LIVE";
      updatedLabelEl.textContent = `UPDATED ${formatTime12(lastUpdate.getTime() / 1000)}`;
    } else {
      liveLabelEl.textContent = "CONNECTING";
      updatedLabelEl.textContent = "";
    }
    updatedSepEl.hidden = !updatedLabelEl.textContent;
  }

  // ---------------------------------------------------------------------------
  // Live schedule (one small request per route+direction row)
  // ---------------------------------------------------------------------------

  let scheduleInFlight = false;
  let lastScheduleAttempt = 0;
  let throttleUntil = 0;
  let nextStreamOffset = 0;
  let scheduleRetryTimer = null;
  let quickRetries = 0;

  // Give each HTTP request (including reading its JSON body) its own deadline
  // so one slow response never aborts the remaining streams in a poll cycle.
  // Use AbortSignal.timeout when available, with an AbortController fallback
  // for older Android System WebView builds (e.g. LineageOS 18.1).
  async function fetchJsonWithTimeout(url, timeoutMs) {
    const useNative =
      typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function";
    const controller = useNative ? null : new AbortController();
    const timer = useNative ? null : setTimeout(() => controller.abort(), timeoutMs);
    const signal = useNative ? AbortSignal.timeout(timeoutMs) : controller.signal;
    try {
      const res = await fetch(url, { cache: "no-store", signal });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        err.headers = res.headers;
        throw err;
      }
      return await res.json();
    } finally {
      if (timer != null) clearTimeout(timer);
    }
  }

  function orderedStreamIndices() {
    const n = depViews.length;
    const rotated = [];
    for (let k = 0; k < n; k++) {
      rotated.push((nextStreamOffset + k) % n);
    }
    // Always fetch streams that have never loaded ahead of already-loaded ones
    // so a transient failure or 429 cooldown can never starve unloaded rows.
    const unloaded = [];
    const loaded = [];
    for (const idx of rotated) {
      if (!depViews[idx].loaded) unloaded.push(idx);
      else loaded.push(idx);
    }
    return unloaded.concat(loaded);
  }

  async function loadSchedule() {
    if (scheduleInFlight || !depViews.length) return;
    if (!depViews.some((view) => pairKey(view.row))) {
      lastError = true;
      renderStatus();
      return;
    }

    const now = Date.now();
    // Guard against backwards clock jumps (e.g. NTP sync after waking).
    if (throttleUntil - now > 300000) throttleUntil = now + 60000;
    // Respect 429 cooldown and avoid extra requests from visibility/online
    // events firing right after a regular poll.
    if (now < throttleUntil) return;
    const elapsed = now - lastScheduleAttempt;
    if (lastScheduleAttempt && elapsed >= 0 && elapsed < 8000) return;
    lastScheduleAttempt = now;

    if (scheduleRetryTimer != null) {
      clearTimeout(scheduleRetryTimer);
      scheduleRetryTimer = null;
    }

    scheduleInFlight = true;
    let ok = 0;
    let throttled = false;

    try {
      const indices = orderedStreamIndices();

      // Fetch streams one at a time with a short gap so we never send a burst.
      for (let pos = 0; pos < indices.length; pos++) {
        if (throttled) break;
        const idx = indices[pos];
        const view = depViews[idx];
        const key = pairKey(view.row);
        if (!key) {
          view.failed = true;
          continue;
        }
        try {
          // Each stream needs its own next few buses for that direction. The
          // public API caps `limit` at 10 trips per request, plenty here.
          const data = await fetchJsonWithTimeout(
            `${apiBase}/schedule/${key}?limit=10`,
            12000
          );
          view.trips = Array.isArray(data && data.trips) ? data.trips : [];
          view.loaded = true;
          view.failed = false;
          ok++;
          renderDepartures();
        } catch (err) {
          if (err && err.status === 429) {
            // Back off politely. Use Retry-After when exposed by CORS, else
            // 60 s (matching the API's long rate-limit window).
            const retryAfter = err.headers ? Number(err.headers.get("retry-after")) : NaN;
            const rawWait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60;
            const waitSec = Math.max(5, Math.min(300, rawWait));
            throttleUntil = Math.max(throttleUntil, Date.now() + waitSec * 1000);
            nextStreamOffset = idx;
            throttled = true;
          }
          view.failed = true;
          if (window.console) console.warn(`Transit fetch failed for ${key}:`, err);
        }
        if (!throttled && pos < indices.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
      }

      if (!throttled) {
        nextStreamOffset = 0;
      }
    } finally {
      scheduleInFlight = false;
    }

    // Only mark the board offline when every row failed; a single failed row
    // keeps its last known trips until they age out.
    if (ok > 0) {
      loadedOnce = true;
      lastUpdate = new Date();
      lastError = false;
    } else {
      lastError = true;
    }

    const hasUnloadedFailure = depViews.some(
      (view) => pairKey(view.row) && !view.loaded && view.failed
    );
    if (!hasUnloadedFailure) {
      quickRetries = 0;
    } else if (!throttled && quickRetries < 2) {
      quickRetries++;
      scheduleRetryTimer = setTimeout(() => {
        scheduleRetryTimer = null;
        loadSchedule();
      }, 15000);
    }

    renderDepartures();
    renderStatus();
  }

  // ---------------------------------------------------------------------------
  // Weather (Open-Meteo)
  // ---------------------------------------------------------------------------

  const wcfg = cfg.weather || {};
  const weatherEnabled =
    !!wcfg.enabled &&
    Number.isFinite(Number(wcfg.latitude)) &&
    Number.isFinite(Number(wcfg.longitude));

  let weatherInFlight = false;
  let weatherFetchedAt = 0;

  const WMO = {
    0: ["CLEAR", "clear", "clear"],
    1: ["MAINLY CLEAR", "clear", "clear"],
    2: ["PARTLY CLOUDY", "cloud", "partly"],
    3: ["OVERCAST", "cloud", "cloud"],
    45: ["FOG", "fog", "fog"],
    48: ["FREEZING FOG", "fog", "fog"],
    51: ["LIGHT DRIZZLE", "rain", "drizzle"],
    53: ["DRIZZLE", "rain", "drizzle"],
    55: ["HEAVY DRIZZLE", "rain", "drizzle"],
    56: ["FRZ DRIZZLE", "rain", "drizzle"],
    57: ["FRZ DRIZZLE", "rain", "drizzle"],
    61: ["LIGHT RAIN", "rain", "rain"],
    63: ["RAIN", "rain", "rain"],
    65: ["HEAVY RAIN", "rain", "rain"],
    66: ["FRZ RAIN", "rain", "rain"],
    67: ["FRZ RAIN", "rain", "rain"],
    71: ["LIGHT SNOW", "snow", "snow"],
    73: ["SNOW", "snow", "snow"],
    75: ["HEAVY SNOW", "snow", "snow"],
    77: ["SNOW GRAINS", "snow", "snow"],
    80: ["LIGHT SHOWERS", "rain", "showers"],
    81: ["SHOWERS", "rain", "showers"],
    82: ["HEAVY SHOWERS", "rain", "showers"],
    85: ["SNOW SHOWERS", "snow", "snow"],
    86: ["HEAVY SNOW", "snow", "snow"],
    95: ["THUNDERSTORM", "storm", "storm"],
    96: ["STORM + HAIL", "storm", "storm"],
    99: ["STORM + HAIL", "storm", "storm"]
  };

  function weatherMeta(code) {
    const c = Number(code);
    if (WMO[c]) return { label: WMO[c][0], kind: WMO[c][1], icon: WMO[c][2] };
    if (c >= 95) return { label: "THUNDERSTORM", kind: "storm", icon: "storm" };
    if (c >= 80) return { label: "SHOWERS", kind: "rain", icon: "showers" };
    if (c >= 70) return { label: "SNOW", kind: "snow", icon: "snow" };
    if (c >= 60) return { label: "RAIN", kind: "rain", icon: "rain" };
    if (c >= 50) return { label: "DRIZZLE", kind: "rain", icon: "drizzle" };
    if (c === 45 || c === 48) return { label: "FOG", kind: "fog", icon: "fog" };
    return { label: "CLOUDY", kind: "cloud", icon: "cloud" };
  }

  function rects(list, fill) {
    return list
      .map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`)
      .join("");
  }

  function shift(list, dx, dy) {
    return list.map(([x, y, w, h]) => [x + dx, y + dy, w, h]);
  }

  // 16 x 16 pixel-art weather icons.
  function weatherSvg(code, isDay) {
    const meta = weatherMeta(code);
    const isNight = Number(isDay) === 0;
    const C = {
      sun: "#f6c945", moon: "#cfe6f5", star: "#f6c945",
      cloud: "#a9cbd6", cloudHi: "#d6ecf1", cloudShade: "#6f97a5",
      rain: "#6fd0f7", snow: "#f4fbff", bolt: "#f6c945", fog: "#8fb3bd"
    };

    const cloud = [[5, 3, 5, 1], [3, 4, 9, 1], [2, 5, 12, 1], [1, 6, 14, 1], [1, 7, 14, 1], [1, 8, 14, 1], [2, 9, 12, 1]];
    const cloudHi = [[5, 3, 4, 1], [3, 4, 3, 1], [2, 5, 2, 1]];
    const cloudUp = shift(cloud, 0, -2);
    const cloudHiUp = shift(cloudHi, 0, -2);

    const sun = [
      [6, 4, 4, 1], [5, 5, 6, 1], [4, 6, 8, 1], [4, 7, 8, 1], [4, 8, 8, 1], [4, 9, 8, 1], [5, 10, 6, 1], [6, 11, 4, 1],
      [7, 1, 2, 1], [7, 14, 2, 1], [1, 7, 2, 1], [13, 7, 2, 1],
      [3, 3, 2, 1], [11, 3, 2, 1], [3, 12, 2, 1], [11, 12, 2, 1]
    ];
    const moon = [
      [7, 2, 4, 1], [5, 3, 3, 1], [4, 4, 2, 1], [3, 5, 2, 1], [3, 6, 1, 1],
      [3, 7, 1, 2], [3, 9, 1, 1], [4, 10, 2, 1], [5, 11, 2, 1], [7, 12, 4, 1], [9, 12, 2, 1]
    ];
    const stars = [[12, 2, 2, 1], [11, 3, 1, 1], [13, 4, 1, 1], [2, 2, 1, 1]];

    const smallCloud = [[8, 5, 4, 1], [6, 6, 7, 1], [5, 7, 9, 1], [4, 8, 11, 1], [4, 9, 11, 1], [5, 10, 9, 1]];
    const smallCloudHi = [[8, 5, 3, 1], [6, 6, 3, 1]];
    const smallSun = [[2, 1, 4, 1], [1, 2, 6, 1], [1, 3, 6, 1], [1, 4, 6, 1], [2, 5, 4, 1]];
    const smallSunRays = [[4, 0, 2, 1], [0, 2, 1, 4], [7, 2, 1, 2], [4, 6, 2, 1]];
    const smallMoon = [[3, 1, 3, 1], [2, 2, 2, 1], [1, 3, 2, 1], [1, 4, 1, 1], [1, 5, 1, 2], [2, 7, 2, 1], [4, 8, 2, 1]];

    const drops = [[4, 11, 1, 2], [8, 12, 1, 2], [12, 11, 1, 2]];
    const dropsHeavy = [[3, 11, 1, 3], [7, 12, 1, 3], [11, 11, 1, 3], [13, 13, 1, 2]];
    const drizzle = [[4, 10, 1, 1], [8, 11, 1, 1], [12, 10, 1, 1], [6, 12, 1, 1], [10, 12, 1, 1]];
    const flakes = [[4, 11, 1, 1], [8, 12, 1, 1], [12, 11, 1, 1], [6, 13, 1, 1], [10, 14, 1, 1]];
    const bolt = [[8, 8, 3, 1], [8, 9, 2, 1], [7, 10, 2, 1], [8, 11, 1, 1], [7, 12, 2, 1], [7, 13, 2, 1], [6, 14, 2, 1]];
    const fogLines = [[2, 11, 12, 1], [4, 13, 9, 1], [1, 15, 12, 1]];

    let body = "";
    switch (meta.icon) {
      case "clear":
        body = isNight ? rects(moon, C.moon) + rects(stars, C.star) : rects(sun, C.sun);
        break;
      case "partly":
        body = isNight
          ? rects(smallMoon, C.moon) + rects(shift(smallCloud, 0, 2), C.cloud) + rects(shift(smallCloudHi, 0, 2), C.cloudHi)
          : rects(smallSunRays, C.sun) + rects(smallSun, C.sun) +
            rects(shift(smallCloud, 0, 2), C.cloud) + rects(shift(smallCloudHi, 0, 2), C.cloudHi);
        break;
      case "cloud":
        body = rects(shift(smallCloud, -1, -3), C.cloudShade) + rects(smallCloud, C.cloud) + rects(smallCloudHi, C.cloudHi);
        break;
      case "fog":
        body = rects(shift(cloud, 0, -1), C.cloud) + rects(shift(cloudHi, 0, -1), C.cloudHi) + rects(fogLines, C.fog);
        break;
      case "drizzle":
        body = rects(cloudUp, C.cloud) + rects(cloudHiUp, C.cloudHi) + rects(drizzle, C.rain);
        break;
      case "snow":
        body = rects(cloudUp, C.cloud) + rects(cloudHiUp, C.cloudHi) + rects(flakes, C.snow);
        break;
      case "storm":
        body = rects(cloudUp, C.cloud) + rects(cloudHiUp, C.cloudHi) + rects(bolt, C.bolt) +
          rects([[3, 10, 1, 2], [12, 10, 1, 2]], C.rain);
        break;
      case "rain":
      case "showers":
      default:
        body = rects(cloudUp, C.cloud) + rects(cloudHiUp, C.cloudHi) +
          rects(meta.icon === "showers" ? dropsHeavy.slice(0, 3) : drops, C.rain);
        break;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
  }

  function numberAt(arr, index) {
    if (!Array.isArray(arr)) return NaN;
    const v = Number(arr[index]);
    return Number.isFinite(v) ? v : NaN;
  }

  function fmtHourLabel(h) {
    const hour = ((h % 24) + 24) % 24;
    const suffix = hour < 12 ? "A" : "P";
    return `${hour % 12 || 12}${suffix}`;
  }

  function fmtHourRange(start, end) {
    if (start === end) return fmtHourLabel(start);
    return `${fmtHourLabel(start)}-${fmtHourLabel(end + 1)}`;
  }

  function renderRainGraph(probs, nowHour) {
    const n = 24, W = 240, H = 44, baseY = 44, maxH = 38, slot = W / n, barW = 6;
    let bars = "";
    let peak = 0, peakHour = 0;

    for (let i = 0; i < n; i++) {
      const raw = Number(probs[i]);
      const p = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
      if (p > peak) { peak = p; peakHour = i; }
      const h = p <= 0 ? 1 : Math.max(2, Math.round((p / 100) * maxH));
      const x = i * slot + 2;
      let fill;
      if (i === nowHour) fill = "#f6c945";
      else if (i < nowHour) fill = p >= 40 ? "#357087" : "#263f4a";
      else if (p >= 50) fill = "#9fe4ff";
      else if (p >= 20) fill = "#62bfe8";
      else fill = "#33617a";
      bars += `<rect x="${x}" y="${baseY - h}" width="${barW}" height="${h}" fill="${fill}"/>`;
    }

    rainGraphEl.innerHTML =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" ` +
      `aria-label="Hourly chance of precipitation today, peaking at ${peak}% around ${fmtHourLabel(peakHour)}">` +
      `<rect x="0" y="${baseY - 1}" width="${W}" height="1" fill="#1d3a42"/>${bars}</svg>` +
      `<div class="rain-axis"><span>12A</span><span>6A</span><span>12P</span><span>6P</span><span>12A</span></div>`;
  }

  function renderRainSummary(probs, nowHour, precipIn) {
    const vals = Array.from({ length: 24 }, (_, i) => {
      const v = Number(probs[i]);
      return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
    });
    const maxAll = Math.max(...vals, 0);
    const total = Number.isFinite(precipIn) ? precipIn : 0;

    if (total < 0.005 && maxAll < 10) {
      rainSummaryEl.textContent = "DRY ALL DAY";
      rainSummaryEl.dataset.mode = "dry";
      return;
    }

    let maxFuture = 0;
    for (let i = nowHour; i < vals.length; i++) maxFuture = Math.max(maxFuture, vals[i]);
    if (maxFuture < 10) {
      rainSummaryEl.textContent = "DRY REST OF DAY";
      rainSummaryEl.dataset.mode = "dry";
      return;
    }

    const threshold = Math.max(25, Math.min(60, maxFuture * 0.5));
    let start = -1, end = -1;
    for (let i = nowHour; i < vals.length; i++) {
      if (vals[i] >= threshold) {
        if (start < 0) start = i;
        end = i;
      }
    }
    if (start < 0) {
      let peakH = nowHour, peak = -1;
      for (let i = nowHour; i < vals.length; i++) {
        if (vals[i] > peak) { peak = vals[i]; peakH = i; }
      }
      start = end = peakH;
    }

    const likely = maxFuture >= 50;
    rainSummaryEl.textContent = `${likely ? "RAIN LIKELY" : "RAIN CHANCE"} ${fmtHourRange(start, end)}`;
    rainSummaryEl.dataset.mode = likely ? "likely" : "chance";
  }

  function renderWeather(data) {
    const current = data && data.current;
    if (!current || !Number.isFinite(Number(current.temperature_2m))) return;

    const tempF = Number(current.temperature_2m);
    const tempC = ((tempF - 32) * 5) / 9;
    const meta = weatherMeta(current.weather_code);

    weatherFEl.textContent = `${Math.round(tempF)}\u00b0F`;
    weatherCEl.textContent = `${Math.round(tempC)}\u00b0C`;
    weatherIconEl.innerHTML = weatherSvg(current.weather_code, current.is_day);
    weatherCondEl.textContent = meta.label;
    weatherCondEl.dataset.kind = meta.kind;

    const daily = data.daily || {};
    const hi = numberAt(daily.temperature_2m_max, 0);
    const lo = numberAt(daily.temperature_2m_min, 0);
    weatherHighEl.textContent = Number.isFinite(hi) ? `${Math.round(hi)}\u00b0` : "--";
    weatherLowEl.textContent = Number.isFinite(lo) ? `${Math.round(lo)}\u00b0` : "--";

    const feelsF = Number(current.apparent_temperature);
    const showFeels = Number.isFinite(feelsF) && Math.round(feelsF) !== Math.round(tempF);
    weatherFeelsEl.textContent = showFeels ? `FEELS ${Math.round(feelsF)}\u00b0` : "";
    weatherFeelsEl.hidden = !showFeels;
    if (weatherMetaEl) weatherMetaEl.classList.toggle("no-feels", !showFeels);

    const precipIn = numberAt(daily.precipitation_sum, 0);
    weatherPrecipEl.textContent = Number.isFinite(precipIn)
      ? `${precipIn >= 0.005 ? precipIn.toFixed(2) : "0.00"} in`
      : "--";

    const hourly = data.hourly || {};
    let probs = Array.isArray(hourly.precipitation_probability)
      ? hourly.precipitation_probability.slice(0, 24).map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0))
      : null;
    if (!probs && Array.isArray(hourly.precipitation)) {
      const amounts = hourly.precipitation.slice(0, 24).map((v) => Math.max(0, Number(v) || 0));
      const peak = Math.max(...amounts, 0);
      probs = peak > 0 ? amounts.map((a) => Math.round((a / peak) * 100)) : amounts.map(() => 0);
    }
    if (probs && probs.length) {
      const nowHour = new Date().getHours();
      renderRainGraph(probs, nowHour);
      renderRainSummary(probs, nowHour, precipIn);
    }

    weatherEl.hidden = false;
  }

  // AQI (US EPA scale) and UV index come from the Open-Meteo Air Quality API.
  function aqiMeta(v) {
    if (v <= 50) return ["GOOD", "good"];
    if (v <= 100) return ["MODERATE", "moderate"];
    if (v <= 150) return ["SENSITIVE", "usg"];
    if (v <= 200) return ["UNHEALTHY", "unhealthy"];
    if (v <= 300) return ["VERY HIGH", "very"];
    return ["HAZARDOUS", "hazardous"];
  }

  function uvMeta(v) {
    if (v <= 2) return ["LOW", "low"];
    if (v <= 5) return ["MODERATE", "moderate"];
    if (v <= 7) return ["HIGH", "high"];
    if (v <= 10) return ["VERY HIGH", "veryhigh"];
    return ["EXTREME", "extreme"];
  }

  function renderAirQuality(data) {
    const current = data && data.current;
    if (!current) return;

    const aqi = Number(current.us_aqi);
    if (Number.isFinite(aqi)) {
      const value = Math.round(aqi);
      const [label, level] = aqiMeta(value);
      weatherAqiEl.textContent = String(value);
      weatherAqiEl.dataset.level = level;
      weatherAqiTagEl.textContent = label;
    } else {
      weatherAqiEl.textContent = "--";
      delete weatherAqiEl.dataset.level;
      weatherAqiTagEl.textContent = "";
    }

    const uv = Number(current.uv_index);
    if (Number.isFinite(uv)) {
      const value = Math.round(uv);
      const [label, level] = uvMeta(value);
      weatherUvEl.textContent = String(value);
      weatherUvEl.dataset.level = level;
      weatherUvTagEl.textContent = label;
    } else {
      weatherUvEl.textContent = "--";
      delete weatherUvEl.dataset.level;
      weatherUvTagEl.textContent = "";
    }
  }

  async function loadWeather() {
    if (!weatherEnabled || weatherInFlight) return;
    const refreshMinutes = Math.max(5, Number(wcfg.refreshMinutes) || 15);
    const now = Date.now();
    const elapsed = now - weatherFetchedAt;
    if (weatherFetchedAt && elapsed >= 0 && elapsed < refreshMinutes * 60000) return;

    weatherInFlight = true;
    const lat = Number(wcfg.latitude);
    const lon = Number(wcfg.longitude);
    const url =
      "https://api.open-meteo.com/v1/forecast" +
      `?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
      "&current=temperature_2m,apparent_temperature,weather_code,is_day" +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code" +
      "&hourly=precipitation_probability,precipitation" +
      "&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=auto&forecast_days=1";
    const airUrl =
      "https://air-quality-api.open-meteo.com/v1/air-quality" +
      `?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
      "&current=us_aqi,uv_index&timezone=auto";

    try {
      const data = await fetchJsonWithTimeout(url, 10000);
      renderWeather(data);

      // AQI/UV is a bonus: keep the last values if this extra call fails.
      try {
        renderAirQuality(await fetchJsonWithTimeout(airUrl, 10000));
      } catch (err) {
        if (window.console) console.warn("Air quality fetch failed:", err);
      }

      weatherFetchedAt = Date.now();
    } catch (err) {
      if (window.console) console.warn("Weather fetch failed:", err);
      // Keep the last weather if there was one; try again next poll.
      weatherFetchedAt = Date.now() - (refreshMinutes * 60000) + 60000;
    } finally {
      weatherInFlight = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------

  // Kiosks can occasionally register phantom long-presses after waking; never
  // let the touchscreen select text or open a context menu.
  document.addEventListener("selectstart", (e) => e.preventDefault());
  document.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("dragstart", (e) => e.preventDefault());

  tickClock();
  renderStatus();
  renderDepartures();

  // Footer REFRESH button: tap to hard-reload the page (and bust the HTML
  // cache via a timestamp query) so new deploys and fresh data appear at once.
  if (refreshBtnEl) {
    refreshBtnEl.addEventListener("click", () => {
      refreshBtnEl.disabled = true;
      refreshBtnEl.textContent = "REFRESHING";
      const url = new URL(window.location.href);
      url.searchParams.set("refresh", String(Date.now()));
      window.location.replace(url.toString());
    });
  }

  setInterval(() => {
    tickClock();
    renderDepartures();
  }, 1000);

  if (streams.length) loadSchedule();
  loadWeather();

  setInterval(() => {
    loadSchedule();
    loadWeather();
  }, refreshMs);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      tickClock();
      renderDepartures();
      loadSchedule();
      loadWeather();
    }
  });

  window.addEventListener("online", () => {
    quickRetries = 0;
    loadSchedule();
    loadWeather();
  });
})();
