#!/usr/bin/env python3
"""Find stops and routes near a latitude/longitude.

Uses the public Eastside Urbanism Transit Tracker API (no API key needed).
Run from the echo-transit-tracker folder:

    python3 tools/find_stops.py 47.6386 -122.3567 0.6

Output gives stop IDs (e.g. st:1_3920) and route IDs (e.g. st:1_100219)
to paste into config.js. Routes are looked up one stop at a time with a
small delay to stay under the API's rate limit.
"""

import argparse
import json
import math
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API_BASE = "https://tt.horner.tj"
MAX_TILE_AREA_KM2 = 3.5
USER_AGENT = "echo-transit-tracker/1.0"


def fetch_json(url, attempts=3):
    last_error = None
    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=20) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            last_error = error
            if error.code == 429:
                wait = 2 + attempt * 2
                print(f"  (rate limited, waiting {wait}s...)", file=sys.stderr)
                time.sleep(wait)
                continue
            if error.code == 400:
                body = error.read().decode("utf-8", "replace")
                raise RuntimeError(f"API returned 400: {body}") from error
            raise
        except Exception as error:  # network hiccup; retry
            last_error = error
            time.sleep(1 + attempt)
    raise RuntimeError(f"Request failed after {attempts} attempts: {last_error}")


def haversine_km(lat1, lon1, lat2, lon2):
    radius = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(a))


def make_tiles(lat, lon, radius_km):
    lat_delta = radius_km / 110.574
    lon_delta = radius_km / (111.320 * max(math.cos(math.radians(lat)), 0.01))
    lat1, lat2 = lat - lat_delta, lat + lat_delta
    lon1, lon2 = lon - lon_delta, lon + lon_delta

    mid_lat = (lat1 + lat2) / 2
    width_km = (lon2 - lon1) * 111.320 * math.cos(math.radians(mid_lat))
    height_km = (lat2 - lat1) * 110.574
    area_km2 = width_km * height_km
    steps = max(1, math.ceil(math.sqrt(area_km2 / MAX_TILE_AREA_KM2)))

    tiles = []
    for iy in range(steps):
        for ix in range(steps):
            a_lat = lat1 + (lat2 - lat1) * iy / steps
            b_lat = lat1 + (lat2 - lat1) * (iy + 1) / steps
            a_lon = lon1 + (lon2 - lon1) * ix / steps
            b_lon = lon1 + (lon2 - lon1) * (ix + 1) / steps
            tiles.append((a_lon, a_lat, b_lon, b_lat))
    return tiles


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("lat", type=float, help="latitude, e.g. 47.6386")
    parser.add_argument("lon", type=float, help="longitude, e.g. -122.3567")
    parser.add_argument("radius", nargs="?", type=float, default=0.6, help="search radius in km (default: 0.6)")
    parser.add_argument("--max-stops", type=int, default=8, help="maximum stops to show (default: 8)")
    args = parser.parse_args()

    if args.radius <= 0 or args.radius > 10:
        parser.error("radius must be between 0 and 10 km")

    tiles = make_tiles(args.lat, args.lon, args.radius)
    print(f"Searching {len(tiles)} tile(s) around {args.lat:.5f}, {args.lon:.5f} (radius {args.radius:g} km)...", file=sys.stderr)

    stops = {}
    for lon1, lat1, lon2, lat2 in tiles:
        bbox = f"{lon1:.5f},{lat1:.5f},{lon2:.5f},{lat2:.5f}"
        try:
            result = fetch_json(f"{API_BASE}/stops/within/{bbox}")
        except Exception as error:
            print(f"  tile {bbox} failed: {error}", file=sys.stderr)
            continue
        for stop in result or []:
            stop_id = stop.get("stopId")
            if not stop_id or stop_id in stops:
                continue
            stop_lat = float(stop.get("lat", args.lat))
            stop_lon = float(stop.get("lon", args.lon))
            dist = haversine_km(args.lat, args.lon, stop_lat, stop_lon)
            if dist <= args.radius:
                stop["_dist"] = dist
                stops[stop_id] = stop
        time.sleep(0.25)

    nearby = sorted(stops.values(), key=lambda s: s["_dist"])[: args.max_stops]
    if not nearby:
        print("No stops found. Try a larger radius.")
        return

    for stop in nearby:
        stop_id = stop["stopId"]
        name = stop.get("name", "(unnamed stop)")
        print(f"\n{stop_id}  {name}  ({stop['_dist']:.2f} km)")
        try:
            routes = fetch_json(f"{API_BASE}/stops/{urllib.parse.quote(stop_id, safe=':')}/routes")
        except Exception as error:
            print(f"    routes unavailable: {error}")
            time.sleep(0.4)
            continue
        if not routes:
            print("    (no routes returned)")
        for route in routes:
            headsigns = "; ".join(route.get("headsigns") or [])
            print(
                f"    route {route.get('name', '?'):<8} routeId={route.get('routeId', '?')}"
                + (f"  -> {headsigns}" if headsigns else "")
            )
        time.sleep(0.45)


if __name__ == "__main__":
    main()
