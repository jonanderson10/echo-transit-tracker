/*
 * Echo Show 8 transit board
 * -------------------------
 * Reads window.TRANSIT_CONFIG from config.js.
 *
 * Live arrivals come from the Eastside Urbanism Transit Tracker API:
 *   GET https://tt.horner.tj/schedule/{routeId,stopId;...}?limit=N
 * That endpoint is CORS-enabled, so this page needs no server or API key.
 */
(() => {
  "use strict";

  const cfg = Object.assign(
    {
      apiBase: "https://tt.horner.tj",
      title: "Transit",
      timeMode: "arrival",
      timesShown: 3,
      refreshSeconds: 20,
      weather: { enabled: false },
      rows: []
    },
    window.TRANSIT_CONFIG || {}
  );

  const rows = Array.isArray(cfg.rows) ? cfg.rows.filter(Boolean) : [];
  const timesShown = Math.max(1, Math.min(6, Math.floor(Number(cfg.timesShown) || 3)));
  const refreshMs = Math.max(8, Number(cfg.refreshSeconds) || 20) * 1000;
  const apiBase = String(cfg.apiBase || "https://tt.horner.tj").replace(/\/+$/, "");
  const timeMode = cfg.timeMode === "departure" ? "departure" : "arrival";

  document.title = cfg.title || "Transit";

  const boardEl = document.getElementById("board");
  const rowsEl = document.getElementById("rows");
  const clockTimeEl = document.getElementById("clock-time");
  const clockDateEl = document.getElementById("clock-date");
  const liveLabelEl = document.getElementById("live-label");
  const updatedLabelEl = document.getElementById("updated-label");
  const updatedSepEl = document.getElementById("updated-sep");
  const weatherEl = document.getElementById("weather");
  const weatherIconEl = document.getElementById("weather-icon");
  const weatherFEl = document.getElementById("weather-f");
  const weatherCEl = document.getElementById("weather-c");

  // Rows shrink when there are more than 3 so everything fits on 1280x800.
  document.documentElement.style.setProperty(
    "--row-scale",
    Math.min(1, 3.15 / Math.max(1, rows.length)).toFixed(3)
  );

  // ---------------------------------------------------------------------------
  // DOM setup
  // ---------------------------------------------------------------------------

  const rowViews = rows.map((row) => {
    const el = document.createElement("div");
    el.className = "row";

    const routeEl = document.createElement("div");
    routeEl.className = "route";

    const destEl = document.createElement("div");
    destEl.className = "dest";

    const timesEl = document.createElement("div");
    timesEl.className = "times";

    const nextEl = document.createElement("span");
    nextEl.className = "time-next";
    const nextNumEl = document.createElement("span");
    nextNumEl.className = "next-num";
    nextNumEl.textContent = "--";
    const nextUnitEl = document.createElement("span");
    nextUnitEl.className = "unit";
    nextUnitEl.textContent = "min";
    nextEl.append(nextNumEl, nextUnitEl);
    timesEl.appendChild(nextEl);

    const laterEls = [];
    for (let i = 1; i < timesShown; i++) {
      const laterEl = document.createElement("span");
      laterEl.className = "time-later";
      laterEl.hidden = true;
      timesEl.appendChild(laterEl);
      laterEls.push(laterEl);
    }

    el.append(routeEl, destEl, timesEl);
    rowsEl.appendChild(el);

    return { el, routeEl, destEl, nextEl, nextNumEl, nextUnitEl, laterEls, routeSig: "" };
  });

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const pad2 = (n) => String(n).padStart(2, "0");

  function formatHM(date) {
    let h = date.getHours();
    const m = pad2(date.getMinutes());
    h = h % 12 || 12;
    return `${h}:${m}`;
  }

  function pairKey(row) {
    if (!row.routeId || !row.stopId) return "";
    return `${row.routeId},${row.stopId}`;
  }

  function tripTime(trip) {
    const primary = timeMode === "departure" ? trip.departureTime : trip.arrivalTime;
    const fallback = timeMode === "departure" ? trip.arrivalTime : trip.departureTime;
    const value = Number(primary ?? fallback);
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
    clockDateEl.textContent = `${MONTHS[now.getMonth()]} ${now.getDate()}`;
  }

  // ---------------------------------------------------------------------------
  // Arrival rendering
  // ---------------------------------------------------------------------------

  let tripsByRow = rows.map(() => []);
  let loadedOnce = false;
  let lastUpdate = null;
  let lastError = false;

  function renderRoute(views, row, trip) {
    const label = row.routeLabel || shortRouteName(trip && trip.routeName) || "?";
    const color =
      normalizeColor(row.routeColor) ||
      normalizeColor(trip && trip.routeColor) ||
      (row.badge ? "#9c182f" : "#f1d45a");

    const sig = `${label}|${color}|${row.badge ? "b" : "t"}`;
    if (views.routeSig === sig) return;
    views.routeSig = sig;

    views.routeEl.textContent = "";
    const span = document.createElement("span");
    if (row.badge) {
      span.className = "route-badge";
      span.style.background = color;
    } else {
      span.className = "route-text";
      if (row.routeColor || (trip && trip.routeColor)) span.style.color = color;
    }
    span.textContent = label;
    views.routeEl.appendChild(span);
  }

  function renderTimes() {
    const nowMs = Date.now();
    const nowSec = nowMs / 1000;

    rows.forEach((row, index) => {
      const views = rowViews[index];
      const filtered = tripsByRow[index] || [];
      const upcoming = filtered.filter((trip) => tripTime(trip) >= nowSec - 60);
      const shown = upcoming.slice(0, timesShown);
      const first = shown[0];

      if (!first) {
        views.nextNumEl.textContent = loadedOnce ? "--" : "..";
        views.nextUnitEl.hidden = true;
        views.nextEl.classList.remove("is-due");
        views.laterEls.forEach((el) => (el.hidden = true));
        views.destEl.textContent = row.label || "";
        renderRoute(views, row, null);
        return;
      }

      const firstMins = Math.floor((tripTime(first) * 1000 - nowMs) / 60000);
      if (firstMins <= 0) {
        views.nextNumEl.textContent = "DUE";
        views.nextUnitEl.hidden = true;
        views.nextEl.classList.add("is-due");
      } else {
        views.nextNumEl.textContent = String(firstMins);
        views.nextUnitEl.hidden = false;
        views.nextEl.classList.remove("is-due");
      }

      views.destEl.textContent = row.label || first.headsign || row.stopName || "";
      renderRoute(views, row, first);

      views.laterEls.forEach((el, i) => {
        const trip = shown[i + 1];
        if (!trip) {
          el.hidden = true;
          return;
        }
        const mins = Math.max(0, Math.floor((tripTime(trip) * 1000 - nowMs) / 60000));
        el.textContent = String(mins);
        el.hidden = false;
      });
    });
  }

  function renderStatus() {
    boardEl.classList.toggle("offline", lastError);

    if (lastError) {
      liveLabelEl.textContent = "OFFLINE";
      updatedLabelEl.textContent = lastUpdate ? `LAST UPDATED ${formatHM(lastUpdate)}` : "RETRYING";
    } else if (lastUpdate) {
      liveLabelEl.textContent = "LIVE";
      updatedLabelEl.textContent = `UPDATED ${formatHM(lastUpdate)}`;
    } else {
      liveLabelEl.textContent = "CONNECTING";
      updatedLabelEl.textContent = "";
    }
    updatedSepEl.hidden = !updatedLabelEl.textContent;
  }

  // ---------------------------------------------------------------------------
  // Live schedule
  // ---------------------------------------------------------------------------

  let scheduleInFlight = false;

  async function loadSchedule() {
    if (scheduleInFlight || !rows.length) return;
    const pairs = Array.from(
      new Set(rows.map(pairKey).filter(Boolean))
    ).join(";");
    if (!pairs) {
      lastError = true;
      renderStatus();
      return;
    }

    scheduleInFlight = true;
    const limit = Math.min(100, Math.max(timesShown, rows.length * timesShown * 4));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch(`${apiBase}/schedule/${pairs}?limit=${limit}`, {
        cache: "no-store",
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const trips = Array.isArray(data && data.trips) ? data.trips : [];

      tripsByRow = rows.map((row) => {
        if (!row.routeId || !row.stopId) return [];
        const needle = row.headsignIncludes
          ? String(row.headsignIncludes).toLowerCase()
          : "";
        const seen = new Set();
        return trips
          .filter((trip) => {
            if (trip.routeId !== row.routeId || trip.stopId !== row.stopId) return false;
            if (needle && !String(trip.headsign || "").toLowerCase().includes(needle)) return false;
            if (trip.tripId) {
              if (seen.has(trip.tripId)) return false;
              seen.add(trip.tripId);
            }
            return tripTime(trip) > 0;
          })
          .sort((a, b) => tripTime(a) - tripTime(b));
      });

      loadedOnce = true;
      lastUpdate = new Date();
      lastError = false;
    } catch (err) {
      lastError = true;
      if (window.console) console.warn("Transit fetch failed:", err);
    } finally {
      clearTimeout(timer);
      scheduleInFlight = false;
      renderTimes();
      renderStatus();
    }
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

  function rects(list, fill) {
    return list.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`).join("");
  }

  function weatherSvg(code, isDay) {
    const sun = "#f1d45a";
    const cloud = "#a5d8d4";
    const rain = "#7fe9e0";
    const snow = "#e8fbf9";
    const bolt = "#f1d45a";
    const night = "#b9dfe8";

    const c = Number(code);
    const isNight = Number(isDay) === 0;
    const clear = c === 0 || c === 1;
    const cloudOnly = c === 2 || c === 3 || c === 45 || c === 48;
    const rainy = (c >= 51 && c <= 67) || (c >= 80 && c <= 82);
    const snowy = (c >= 71 && c <= 77) || c === 85 || c === 86;
    const storm = c >= 95;

    const cloudRects = [
      [5, 3, 5, 1], [3, 4, 9, 1], [2, 5, 12, 1], [1, 6, 14, 1],
      [1, 7, 14, 1], [1, 8, 14, 1], [2, 9, 12, 1]
    ];
    const sunRects = [
      [6, 5, 4, 1], [4, 6, 8, 1], [4, 7, 8, 1], [4, 8, 8, 1],
      [4, 9, 8, 1], [6, 10, 4, 1],
      [7, 1, 2, 1], [7, 14, 2, 1], [1, 7, 1, 2], [14, 7, 1, 2],
      [3, 3, 1, 1], [12, 3, 1, 1], [3, 12, 1, 1], [12, 12, 1, 1]
    ];
    const moonRects = [
      [6, 2, 5, 1], [4, 3, 3, 1], [3, 4, 2, 1], [2, 5, 2, 1],
      [2, 6, 1, 1], [2, 7, 1, 2], [2, 9, 1, 1], [2, 10, 2, 1],
      [3, 11, 2, 1], [4, 12, 3, 1], [6, 13, 5, 1]
    ];
    let body = "";

    if (clear) {
      body = isNight ? rects(moonRects, night) : rects(sunRects, sun);
    } else if (cloudOnly) {
      body = rects(cloudRects, cloud);
    } else if (snowy) {
      const cloudUp = cloudRects.map(([x, y, w, h]) => [x, y - 1, w, h]);
      const flakes = [[4, 12, 1, 1], [8, 13, 1, 1], [12, 12, 1, 1], [6, 14, 1, 1], [10, 14, 1, 1]];
      body = rects(cloudUp, cloud) + rects(flakes, snow);
    } else if (storm) {
      const cloudUp = cloudRects.map(([x, y, w, h]) => [x, y - 1, w, h]);
      const flashes = [[8, 10, 2, 1], [7, 11, 2, 1], [7, 12, 2, 1], [9, 13, 1, 1], [8, 14, 1, 1]];
      body = rects(cloudUp, cloud) + rects(flashes, bolt);
    } else if (rainy) {
      const cloudUp = cloudRects.map(([x, y, w, h]) => [x, y - 1, w, h]);
      const drops = [[4, 12, 1, 2], [8, 12, 1, 2], [12, 12, 1, 2]];
      body = rects(cloudUp, cloud) + rects(drops, rain);
    } else {
      body = rects(cloudRects, cloud);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
  }

  function renderWeather(data) {
    const current = data && data.current;
    if (!current || !Number.isFinite(Number(current.temperature_2m))) return;
    const tempF = Number(current.temperature_2m);
    const tempC = (tempF - 32) * 5 / 9;
    weatherFEl.textContent = `${Math.round(tempF)}\u00b0F`;
    weatherCEl.textContent = `${Math.round(tempC)}\u00b0C`;
    weatherIconEl.innerHTML = weatherSvg(current.weather_code, current.is_day);
    weatherEl.hidden = false;
  }

  async function loadWeather() {
    if (!weatherEnabled || weatherInFlight) return;
    const refreshMinutes = Math.max(5, Number(wcfg.refreshMinutes) || 15);
    if (weatherFetchedAt && Date.now() - weatherFetchedAt < refreshMinutes * 60000) return;

    weatherInFlight = true;
    const lat = Number(wcfg.latitude);
    const lon = Number(wcfg.longitude);
    const url =
      "https://api.open-meteo.com/v1/forecast" +
      `?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
      "&current=temperature_2m,weather_code,is_day" +
      "&temperature_unit=fahrenheit&timezone=auto";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(url, { cache: "no-store", signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      renderWeather(data);
      weatherFetchedAt = Date.now();
    } catch (err) {
      if (window.console) console.warn("Weather fetch failed:", err);
      // Keep the last temperature if there was one; try again next poll.
      weatherFetchedAt = Date.now() - (refreshMinutes * 60000) + 60000;
    } finally {
      clearTimeout(timer);
      weatherInFlight = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------

  tickClock();
  renderStatus();
  renderTimes();

  setInterval(() => {
    tickClock();
    renderTimes();
  }, 1000);

  if (rows.length) loadSchedule();
  loadWeather();

  setInterval(() => {
    loadSchedule();
    loadWeather();
  }, refreshMs);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      tickClock();
      renderTimes();
      loadSchedule();
      loadWeather();
    }
  });

  window.addEventListener("online", () => {
    loadSchedule();
    loadWeather();
  });
})();
