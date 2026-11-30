# Exhaustive Codebase & Operations Reference

Complete module-by-module, function-by-function, and artifact-by-artifact reference for **NYC Urban Mobility Intelligence**.

---

## 1. Backend Python Modules (`backend/`)

### `backend/config.py`
- **Paths:** `ROOT_DIR`, `DATA_RAW_DIR` (`data/raw`), `DATA_PROCESSED_DIR` (`data/processed`), `MODELS_DIR` (`models`), `FRONTEND_DATA_DIR` (`frontend/public/data`), `DB_PATH` (`data/processed/mobility.db`).
- **Environment variables:**
  - `DATABASE_URL` (optional PostgreSQL connection string; defaults to SQLite when unset).
  - `KAFKA_BOOTSTRAP_SERVERS` (defaults to `127.0.0.1:9092`).
- **Functions:**
  - `_win_short_path(path_str)`: Resolves Windows 8.3 short paths via `kernel32.GetShortPathNameW`.
  - `configure_spark_env()`: Sets `PYSPARK_PYTHON`, `PYSPARK_DRIVER_PYTHON`, `SPARK_HOME`, and verifies/overrides `JAVA_HOME` (falling back to existing JDK 24/21/17 installs if system `JAVA_HOME` points to a missing folder).
  - `ensure_directories()`: Creates `data/raw`, `data/processed`, and `models`.

### `backend/ingestion/collect_datasets.py`
- `download_taxi_trips(force=False)`: Downloads `yellow_tripdata_2024-01.parquet` (49.96 MB, `2,964,624` rows) from NYC TLC CloudFront.
- `prepare_zones_table()`: Converts `frontend/public/data/nyc_zones_meta.json` (`263` zones) into `data/raw/nyc_taxi_zones.parquet`.
- `fetch_nyc_weather(force=False)`: Calls Open-Meteo Archive API for January 2024 Central Park hourly weather (`744` rows), classifies `clear`, `light_rain`, `heavy_rain`, `snow`, and writes `nyc_weather_2024_01.parquet` + `.csv`.
- `build_special_events()`: Generates `216` zone-hour special event windows (`MSG Arena`, `Broadway Curtain Exit`, `New Year`, `MLK Day`) in `nyc_events_2024_01.parquet` + `.csv`.
- `build_traffic_baselines()`: Writes `6` reference corridor free-flow benchmarks (`MID-JFK`, `JFK-MID`, `LGA-MID`, `UES-UESS`, `PENN-MID`, `TSQ-FIDI`) to `nyc_traffic_baselines.parquet`.
- `collect_all(force=False)`: Orchestrates all 5 collectors.

### `backend/spark_pipeline/process_mobility.py`
- `create_spark_session(app_name)`: Configures Spark `4.3.0` (`local[*]`, `4g` driver memory, `16` shuffle partitions).
- `save_parquet_safe(df, output_path)`: Serializes aggregated Spark DataFrames cleanly via PyArrow (`snappy`) for Windows portability without `winutils.exe`.
- `run_pipeline()`:
  - Reads `2,964,624` raw taxi records, filters invalid timestamps/zones/distances/fares/durations/speeds, deduplicates (`2,684,089` valid rows retained, `90.54%`), enriches with broadcast joins (`nyc_taxi_zones`, `nyc_weather_2024_01`, `nyc_events_2024_01`), and writes:
    - `zone_hourly_demand.parquet` (`66,907` rows)
    - `zone_summary.parquet` (`263` rows)
    - `hourly_profile.parquet` (`210` rows)
    - `borough_summary.parquet` (`6` rows)
    - `od_corridors.parquet` (`100` rows)
    - `traffic_hourly.parquet` (`375` rows)
    - `pipeline_audit.json`

### `backend/ml/train_demand_models.py`
- `DemandLSTM(nn.Module)`: Optional PyTorch 24-hour sequence model (`LSTM(hidden=32)` + MLP head).
- `build_dense_zone_hour_panel()`: Builds dense `200`-zone x `744`-hour grid (`148,800` rows) with exact clock-hour lags (`prev_1h_demand`, `prev_2h_demand`, `prev_24h_demand`), cyclical hour encoding, weather, and event flags.
- `train_and_evaluate()`: Chronological train (`Jan 1-24`, `115,200` rows) / test (`Jan 25-31`, `33,600` rows) evaluation of Historical Baseline (`R²=0.9234`), Random Forest (`R²=0.9617`), XGBoost (`R²=0.9663`, primary), and optional PyTorch LSTM (`R²=0.9244` on top 40 zones). Saves `demand_xgboost.joblib`, `demand_random_forest.joblib`, `demand_lstm.pt`, `demand_lookup_profile.parquet`, `demand_eval_24h.parquet`, `demand_test_predictions.parquet`, and `model_benchmarks.json`.

### `backend/ml/train_traffic_model.py`
- `train_traffic_model()`: Trains `RandomForestRegressor` on `traffic_hourly.parquet` (`375` rows), evaluates `MAE=2.76 min`, `RMSE=3.87 min`, writes `traffic_model.joblib`, `traffic_hourly_scored.parquet`, and `traffic_evaluation.json`.

### `backend/ml/train_anomaly_detector.py`
- `train_anomaly_detector(contamination=0.025)`: Runs `IsolationForest` (`180` trees) + `StandardScaler` on `40,737` high-signal zone-hour windows (`>= 2,000` monthly trips per zone), flags `1,019` anomalies, classifies into `Demand Surge`, `Demand Drop`, and `Travel-Time Spike`, and exports top `250` rows to `detected_anomalies.parquet`, `anomaly_isolation_forest.joblib`, and `anomaly_summary.json`.

### `backend/optimization/fleet_optimizer.py`
- `haversine_km(...)`: Geodesic distance between zone centroids.
- `compute_fleet_recommendations(borough, time_window, weather, horizon_hours, max_distance_km, min_imbalance)`: Compares XGBoost predicted demand against `estimated_supply_proxy` (explicitly marked as drop-off turnover estimate, not GPS telemetry) and greedily pairs surplus donor zones to nearby shortage zones.
- `evaluate_and_export_default_fleet()`: Exports `fleet_recommendations.parquet`, `zone_supply_demand.parquet`, and `fleet_evaluation.json` (`37.0%` imbalance reduction, `14 / 16` shortage zones covered).

### `backend/db/database.py`
- ORM Models: `ZoneSummaryRecord`, `ModelBenchmarkRecord`, `AnomalyEventRecord`, `FleetSimulationLog`, `KafkaReplayLog`.
- `resolve_database_url()`: Selects PostgreSQL if `DATABASE_URL` is set, otherwise SQLite `data/processed/mobility.db`.
- `init_and_sync_db()` & `get_db_status()`: Creates tables, syncs Parquet/JSON summaries, and reports active relational engine (`postgresql` or `sqlite`).

### `backend/streaming/kafka_replay.py`
- Topics: `nyc.taxi.trips`, `nyc.weather.updates`, `nyc.traffic.segments`, `nyc.city.events`.
- `check_kafka_broker(bootstrap_servers)`: Live TCP probe against `:9092`.
- `replay_historical_batch(batch_size)` & `consume_replay_batch(topic, max_records)`: `KafkaProducer` / `KafkaConsumer` replay logic with honest `broker-offline-not-published` logging when no broker daemon is running.

### `backend/ml/inference.py` & `backend/api/main.py`
- `MobilityRuntime`: Cached in-memory loader serving sub-50ms analytical slices and live ML predictions, with safe fallback to zone historical averages (`avg_hourly_demand`) for low-volume outer zones.
- FastAPI Request Validation: Typed `Literal` enums and `Field`/`Query` numeric bounds (`zone_id` `1..263`, `hour` `0..23`, `horizon_hours` `1..6`, `max_distance_km` `0.5..50`, `min_imbalance` `1..200`, `batch_size` `1..1000`).

---

## 2. Frontend Modules (`frontend/src/`)

- `api/client.js`: `ENDPOINT_REGISTRY`, `probeEndpoint()`, `probeAllEndpoints()`, `fetchWithFallback()`.
- `data/previewData.js`: Deterministic offline fallback generators keyed to real NYC TLC LocationIDs.
- `styles/tokens.css`, `base.css`, `app.css`, `themeColors.js`: Apple HIG light OKLCH design system + CSS variable bridge for Leaflet.
- `components/TopBar.jsx`: Sticky translucent-feel Apple toolbar, 5-tab segmented control, live API status pill, and manual `Probe` button.
- `components/SourceBanner.jsx`: Honest per-view provenance bar (`Connected` vs `Not Connected` fallback).
- `components/NycZoneMap.jsx`: Leaflet + OpenStreetMap map rendering `263` NYC TLC GeoJSON polygons, `Zones` / `OD Routes` toggle, imbalance coloring, and dashed repositioning arcs.
- `views/OverviewView.jsx`, `ForecastView.jsx`, `TrafficView.jsx`, `FleetView.jsx`, `ConnectionsView.jsx`: Full 5-workspace dashboard with empty states, Recharts `minWidth={260}` sizing, and persisted activity logs.

---

## 3. Infrastructure, Notebooks & Tests

- `requirements.txt`: Python dependencies.
- `docker-compose.yml`: Optional PostgreSQL 16 + Apache Kafka 3.8 (KRaft) services (note: Docker is optional; on machines without Docker, SQLite + offline broker telemetry work out of the box).
- `scripts/start_all.ps1`: Single-command Windows launcher starting FastAPI (`:8000`) and Vite (`:5173`).
- `notebooks/01_mobility_analysis_and_evaluation.ipynb`: Exploratory Jupyter notebook inspecting PySpark audits, zone hotspots, ML benchmarks, anomalies, and fleet optimization.
- `tests/test_platform.py`: Pytest suite verifying Parquet outputs, ML/fleet invariants, input validation (`422`), low-volume zone predictions, and all FastAPI endpoints.
