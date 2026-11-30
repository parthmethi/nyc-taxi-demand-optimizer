# Phase 2: Data Sources & PySpark Processing Pipeline

Phase 2 implements **Layer 1 (Data Sources)** and **Layer 3 (Big Data Processing)** using real public NYC Yellow Taxi trip records, official NYC TLC spatial polygons, Open-Meteo historical NYC weather, traffic corridor baselines, and structured city events.

---

## 1. Layer 1 — Multi-Source Data Ingestion (`backend/ingestion/collect_datasets.py`)

| Dataset | Source | Saved Artifact | Records |
| --- | --- | --- | --- |
| **NYC Yellow Taxi Trips** | Official NYC TLC CloudFront (`yellow_tripdata_2024-01.parquet`) | `data/raw/yellow_tripdata_2024-01.parquet` (49.96 MB) | `2,964,624` raw trips |
| **NYC TLC Taxi Zones** | Official NYC TLC Shapefile (`taxi_zones.zip`) converted via GeoPandas | `data/raw/nyc_taxi_zones.parquet` & `frontend/public/data/nyc_taxi_zones.geojson` | `263` zones (`EPSG:4326`) |
| **NYC Hourly Weather** | Open-Meteo Archive API (Central Park `40.7812, -73.9665`, Jan 2024) | `data/raw/nyc_weather_2024_01.parquet` & `.csv` | `744` hourly rows |
| **NYC Special Events** | Structured Jan 2024 NYC calendar (MSG arena nights, Broadway exits, holidays) | `data/raw/nyc_events_2024_01.parquet` & `.csv` | `216` zone-hour windows |
| **Traffic Baselines** | Free-flow duration and speed reference for major NYC corridors | `data/raw/nyc_traffic_baselines.parquet` | `6` reference corridors |

---

## 2. Windows PySpark Configuration (`backend/config.py`)

To run PySpark `4.3.0` reliably on Windows:
- `configure_spark_env()` resolves Windows 8.3 short paths (`GetShortPathNameW`) for `PYSPARK_PYTHON`, `PYSPARK_DRIVER_PYTHON`, `SPARK_HOME`, and `JAVA_HOME` (JDK 24 at `C:\PROGRA~1\Java\jdk-24`), preventing space-in-path failures or stale system `JAVA_HOME` errors.
- `save_parquet_safe()` runs all filtering, joins, window functions, and aggregations in Spark, and serializes the compact aggregated tables cleanly via PyArrow (`snappy` compression) without requiring `winutils.exe`.

---

## 3. Layer 3 — PySpark Processing & Spatial Analytics (`backend/spark_pipeline/process_mobility.py`)

### Cleaning & Validation Rules
1. Non-null timestamps and `PULocationID` / `DOLocationID`.
2. Pickup timestamp strictly inside `2024-01-01` to `2024-01-31`.
3. Valid TLC zone range (`1 <= LocationID <= 263`).
4. Valid passenger count (`1 <= passenger_count <= 8`), distance (`0.1 < trip_distance <= 120.0` mi), fare (`2.5 <= fare_amount <= 500.0`), total amount (`> 0`).
5. Derived trip duration (`1.0 <= trip_duration_min <= 180.0`) and speed (`1.0 <= avg_speed_mph <= 75.0`).
6. Deduplication on `(VendorID, tpep_pickup_datetime, tpep_dropoff_datetime, PULocationID, DOLocationID, total_amount)`.

### Verified Execution Audit (`data/processed/pipeline_audit.json`)
- **Spark Version:** `4.3.0`
- **Elapsed Time:** `56.03 s`
- **Raw Trips Read:** `2,964,624`
- **Valid Deduplicated Trips:** `2,684,089` (`90.54%` retention; `280,535` invalid rows filtered)
- **Top 3 Pickup Zones:** Upper East Side South `#237` (`134,617` pickups), Midtown Center `#161` (`134,050`), JFK Airport `#132` (`129,391`)
- **Borough Pickups:** Manhattan (`2,422,353`), Queens (`240,705`), Brooklyn (`16,252`), Bronx (`4,759`), Staten Island (`11`), EWR (`9`)

### Processed Parquet Warehouse (`data/processed/`)

| Output File | Rows | Purpose |
| --- | --- | --- |
| `zone_hourly_demand.parquet` | `66,907` | Zone-date-hour pickups, drop-offs, `estimated_supply_proxy`, lag features (`1h`, `2h`, `24h`), weather & event joins for ML training |
| `zone_summary.parquet` | `263` | Per-zone pickups, drop-offs, mean speed, distance, duration, fare, tip share |
| `hourly_profile.parquet` | `210` | 24-hour weekday vs weekend demand & speed profile by borough |
| `borough_summary.parquet` | `6` | Borough-level totals and mean trip metrics |
| `od_corridors.parquet` | `100` | Top 100 origin-destination pairs by trip volume |
| `traffic_hourly.parquet` | `375` | Hourly observed travel time and speed vs free-flow corridor baselines |

---

## 4. Running Phase 2

```bash
python -m backend.ingestion.collect_datasets
python -m backend.spark_pipeline.process_mobility
```
