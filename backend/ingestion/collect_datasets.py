"""
Phase 2 — Layer 1 Data Collection & Multi-Source Preparation
Downloads and prepares:
1. NYC TLC Yellow Taxi Trip Records (January 2024 Parquet)
2. NYC TLC Taxi Zone Lookup Table (from official shapefile metadata)
3. NYC Historical Hourly Weather (Open-Meteo Central Park station)
4. NYC Traffic Corridor Free-Flow Baselines
5. NYC Special Events Calendar (arenas, transit hubs, civic events, holidays)
"""

import json
import urllib.request
from datetime import datetime
from pathlib import Path

import pandas as pd

from backend.config import (
    DATA_RAW_DIR,
    FRONTEND_DATA_DIR,
    TAXI_DATA_URL,
    WEATHER_API_URL,
    ensure_directories,
)


def download_taxi_trips(force: bool = False) -> Path:
    dest = DATA_RAW_DIR / "yellow_tripdata_2024-01.parquet"
    if dest.exists() and dest.stat().st_size > 10_000_000 and not force:
        print(f"[taxi] Already present: {dest} ({dest.stat().st_size:,} bytes)")
        return dest

    print(f"[taxi] Downloading real NYC TLC Yellow Taxi Parquet from {TAXI_DATA_URL}...")
    req = urllib.request.Request(TAXI_DATA_URL, headers={"User-Agent": "NYCMobilityIntelligence/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp, open(dest, "wb") as f:
        while True:
            chunk = resp.read(1024 * 512)
            if not chunk:
                break
            f.write(chunk)
    print(f"[taxi] Saved {dest} ({dest.stat().st_size:,} bytes)")
    return dest


def prepare_zones_table() -> Path:
    meta_json = FRONTEND_DATA_DIR / "nyc_zones_meta.json"
    if not meta_json.exists():
        raise FileNotFoundError(
            f"Missing zone metadata at {meta_json}. Ensure Phase 1 geo conversion ran."
        )
    with open(meta_json, encoding="utf-8") as f:
        zones = json.load(f)
    df = pd.DataFrame(zones)
    df["LocationID"] = df["LocationID"].astype(int)
    dest = DATA_RAW_DIR / "nyc_taxi_zones.parquet"
    df.to_parquet(dest, index=False)
    print(f"[zones] Wrote {len(df)} NYC TLC zones to {dest}")
    return dest


def _classify_weather_condition(rain_mm: float, snow_cm: float, code: int) -> str:
    if snow_cm > 0.05 or code in (71, 73, 75, 77, 85, 86):
        return "snow"
    if rain_mm > 2.5 or code in (63, 65, 81, 82, 95, 96, 99):
        return "heavy_rain"
    if rain_mm > 0.1 or code in (51, 53, 55, 61, 80):
        return "light_rain"
    return "clear"


def fetch_nyc_weather(force: bool = False) -> Path:
    dest = DATA_RAW_DIR / "nyc_weather_2024_01.parquet"
    if dest.exists() and not force:
        print(f"[weather] Already present: {dest}")
        return dest

    print("[weather] Fetching January 2024 NYC hourly weather from Open-Meteo Archive...")
    req = urllib.request.Request(WEATHER_API_URL, headers={"User-Agent": "NYCMobilityIntelligence/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    hourly = payload["hourly"]
    df = pd.DataFrame(
        {
            "timestamp_str": hourly["time"],
            "temperature_c": hourly["temperature_2m"],
            "precipitation_mm": hourly["precipitation"],
            "rain_mm": hourly["rain"],
            "snowfall_cm": hourly["snowfall"],
            "weather_code": hourly["weather_code"],
            "wind_speed_kmh": hourly["wind_speed_10m"],
        }
    )
    dt = pd.to_datetime(df["timestamp_str"])
    df["weather_date"] = dt.dt.strftime("%Y-%m-%d")
    df["weather_hour"] = dt.dt.hour.astype(int)
    df["weather_condition"] = [
        _classify_weather_condition(float(r), float(s), int(c))
        for r, s, c in zip(df["rain_mm"], df["snowfall_cm"], df["weather_code"])
    ]
    df["weather_group"] = df["weather_condition"].replace(
        {"light_rain": "rain", "heavy_rain": "rain"}
    )
    df.to_parquet(dest, index=False)
    df.to_csv(DATA_RAW_DIR / "nyc_weather_2024_01.csv", index=False)
    print(f"[weather] Saved {len(df)} hourly weather rows to {dest}")
    return dest


def build_special_events() -> Path:
    """
    Build structured January 2024 NYC special events calendar mapped to LocationIDs
    (MSG arena nights, Broadway/Times Sq peaks, JFK/LGA holiday return banks, MLK Day).
    """
    rows = []
    # MSG / Penn Station (#186) evening concert & sports exit windows (17 nights in Jan 2024)
    msg_dates = [
        "2024-01-03", "2024-01-05", "2024-01-06", "2024-01-08", "2024-01-11",
        "2024-01-13", "2024-01-15", "2024-01-17", "2024-01-19", "2024-01-21",
        "2024-01-23", "2024-01-25", "2024-01-27", "2024-01-29", "2024-01-30",
    ]
    for d in msg_dates:
        for h in (21, 22, 23):
            rows.append(
                {
                    "event_date": d,
                    "event_hour": h,
                    "LocationID": 186,
                    "event_type": "msg_event",
                    "event_name": "Madison Square Garden Arena Exit",
                }
            )

    # Broadway Theatre District (#230) curtain exits Tue-Sun 22:00-23:00
    for day in range(1, 32):
        dt = datetime(2024, 1, day)
        if dt.weekday() != 0:  # not Monday
            for h in (22, 23):
                rows.append(
                    {
                        "event_date": dt.strftime("%Y-%m-%d"),
                        "event_hour": h,
                        "LocationID": 230,
                        "event_type": "theatre_exit",
                        "event_name": "Broadway Curtain Exit Window",
                    }
                )

    # Holiday travel peaks (New Year's Day Jan 1 & MLK Day Jan 15) across Airports & Midtown
    for d, name in [("2024-01-01", "New Year Holiday Travel"), ("2024-01-15", "MLK Day Holiday")]:
        for loc in (132, 138, 161, 162, 186):
            for h in range(10, 22):
                rows.append(
                    {
                        "event_date": d,
                        "event_hour": h,
                        "LocationID": loc,
                        "event_type": "holiday",
                        "event_name": name,
                    }
                )

    df = pd.DataFrame(rows).drop_duplicates(subset=["event_date", "event_hour", "LocationID"])
    dest = DATA_RAW_DIR / "nyc_events_2024_01.parquet"
    df.to_parquet(dest, index=False)
    df.to_csv(DATA_RAW_DIR / "nyc_events_2024_01.csv", index=False)
    print(f"[events] Saved {len(df)} special event zone-hour rows to {dest}")
    return dest


def build_traffic_baselines() -> Path:
    """Reference free-flow speed & duration baselines for primary NYC corridors."""
    corridors = [
        {"corridor_id": "MID-JFK", "PULocationID": 161, "DOLocationID": 132, "corridor_name": "Midtown Center to JFK Airport", "free_flow_min": 28.0, "free_flow_mph": 37.0},
        {"corridor_id": "JFK-MID", "PULocationID": 132, "DOLocationID": 161, "corridor_name": "JFK Airport to Midtown Center", "free_flow_min": 27.5, "free_flow_mph": 37.5},
        {"corridor_id": "LGA-MID", "PULocationID": 138, "DOLocationID": 162, "corridor_name": "LaGuardia Airport to Midtown East", "free_flow_min": 18.0, "free_flow_mph": 31.0},
        {"corridor_id": "UES-UESS", "PULocationID": 236, "DOLocationID": 237, "corridor_name": "Upper East Side North to South", "free_flow_min": 7.0, "free_flow_mph": 18.0},
        {"corridor_id": "PENN-MID", "PULocationID": 186, "DOLocationID": 161, "corridor_name": "Penn Station to Midtown Center", "free_flow_min": 7.5, "free_flow_mph": 16.0},
        {"corridor_id": "TSQ-FIDI", "PULocationID": 230, "DOLocationID": 87, "corridor_name": "Times Sq to Financial District", "free_flow_min": 16.5, "free_flow_mph": 22.0},
    ]
    df = pd.DataFrame(corridors)
    dest = DATA_RAW_DIR / "nyc_traffic_baselines.parquet"
    df.to_parquet(dest, index=False)
    print(f"[traffic] Saved {len(df)} corridor free-flow baselines to {dest}")
    return dest


def collect_all(force: bool = False) -> dict:
    ensure_directories()
    return {
        "taxi_trips": str(download_taxi_trips(force=force)),
        "taxi_zones": str(prepare_zones_table()),
        "weather": str(fetch_nyc_weather(force=force)),
        "events": str(build_special_events()),
        "traffic_baselines": str(build_traffic_baselines()),
    }


if __name__ == "__main__":
    summary = collect_all()
    print("Layer 1 Data Collection Complete:", json.dumps(summary, indent=2))
