# System Architecture & Data Flow

NYC Urban Mobility Intelligence follows a 6-layer modular Big Data architecture designed to stay practical, reproducible, and verifiable on a single workstation without Kubernetes or microservices overhead.

---

## Layer-by-Layer Architecture

1. **Layer 1 — Data Sources (`data/raw/`)**
   - **NYC Yellow Taxi Trip Records:** Official NYC TLC Parquet trip records (`tpep_pickup_datetime`, `tpep_dropoff_datetime`, `passenger_count`, `trip_distance`, `PULocationID`, `DOLocationID`, `fare_amount`, `tip_amount`, `total_amount`, `payment_type`).
   - **NYC TLC Taxi Zones:** Official shapefile & lookup metadata (`263` zones across Manhattan, Queens, Brooklyn, Bronx, Staten Island, and EWR).
   - **Weather Data:** Historical NYC hourly weather from Open-Meteo Archive (`temperature_2m`, `precipitation`, `rain`, `snowfall`, `weather_code`, `wind_speed_10m`).
   - **Traffic Data:** Corridor speed and free-flow baseline benchmarks derived from historical trip duration/distance and arterial speed baselines.
   - **Special-Event Data:** Structured NYC event calendar (arenas, civic parades, airport arrival banks, public holidays) mapped by `LocationID` and hour window.

2. **Layer 2 — Data Ingestion (`Apache Kafka`)**
   - Topics: `nyc.taxi.trips`, `nyc.weather.updates`, `nyc.traffic.segments`, `nyc.city.events`.
   - Uses historical data replay at controlled intervals when live streaming feeds are unavailable.

3. **Layer 3 — Big Data Processing (`PySpark` -> `data/processed/`)**
   - Distributed schema normalization, invalid record filtering, and deduplication.
   - Feature engineering (`pickup_hour`, `day_of_week`, `is_weekend`, `time_window`, `trip_duration_min`, `avg_speed_mph`).
   - Multi-source enrichment joining trips with NYC zone metadata, hourly weather, and event indicators.
   - Aggregated analytical Parquet tables for fast querying and ML training.

4. **Layer 4 — Analytics & Machine Learning**
   - **Demand Prediction:** Random Forest, XGBoost, and optional sequence forecasting evaluated with MAE, RMSE, and R² against a historical zone-hour baseline.
   - **Traffic Analysis:** Corridor travel-time estimation and congestion profiling evaluated with MAE and RMSE.
   - **Anomaly Detection:** Isolation Forest flagging demand surges, sudden drops, and abnormal travel-time spikes.
   - **Supply-Demand & Fleet Optimization:** Rule-based scoring matching surplus donor zones (estimated from drop-off turnover) to nearby shortage zones based on deficit severity, distance, and travel time.

5. **Layer 5 — Backend & Storage (`FastAPI` + `PostgreSQL` + `Parquet`)**
   - Modular FastAPI endpoints (`/api/v1/system/*`, `/api/v1/analytics/*`, `/api/v1/demand/*`, `/api/v1/traffic/*`, `/api/v1/fleet/*`).
   - Structured analytical summaries and predictions stored in PostgreSQL (with local relational fallback when PostgreSQL is absent) and bulk datasets stored as Parquet.

6. **Layer 6 — Frontend Dashboard (`React` + `Vite` + `Leaflet` + `Recharts`)**
   - Interactive Apple-themed analytics dashboard with live connection diagnostics across all 6 layers.
