# NYC Urban Mobility Intelligence

A modular Big Data Analytics and Predictive Fleet Optimization platform for New York City taxi mobility. The system integrates NYC Yellow Taxi trip records, historical NYC hourly weather, corridor traffic baselines, and special-event signals through a PySpark processing pipeline, scikit-learn / XGBoost ML models, Kafka historical replay streams, PostgreSQL/Parquet storage, a FastAPI backend, and an Apple-themed React dashboard.

---

## Current Phase & Connection Status

The project is built phase by phase, with explicit connection diagnostics inside the UI (`Connections` tab) so you can always see what is running live versus using client preview fixtures.

| Phase | Scope | Status | Connected in UI? |
| --- | --- | --- | --- |
| **Phase 1** | Apple-themed React + Vite dashboard, 263-zone NYC TLC GeoJSON map, Recharts analytics, live HTTP probe layer | **Complete** | **Connected** (`http://127.0.0.1:5173`) |
| **Phase 2** | Multi-source data ingestion (NYC Yellow Taxi, Weather, Traffic, Events) + PySpark cleaning, spatial join, and Parquet warehouse | **Complete** | **Connected** (`2.68M` cleaned trips) |
| **Phase 3** | ML Engine: Demand prediction (XGBoost `R²=0.9663`, Random Forest `R²=0.9617`, Baseline, optional LSTM), traffic estimation, Isolation Forest anomalies, fleet optimizer | **Complete** | **Connected** via FastAPI |
| **Phase 4** | FastAPI REST API (`:8000`), SQLAlchemy relational persistence (`SQLite mobility.db` / PostgreSQL), and Apache Kafka historical replay client | **Complete** | **Connected** (`6/6 APIs`; Kafka broker probe live) |
| **Phase 5** | Kafka consumer, relational activity logs UI, `docker-compose.yml` (`Postgres + Kafka`), `pytest` suite, exploratory Jupyter notebook, and `scripts/start_all.ps1` | **Complete** | **Connected & Verified** |
| **Phase 6** | System-wide bug hunt, Pydantic/Query validation bounds, low-volume zone fallback fix, UI empty states, and exhaustive `docs/` codebase reference | **Complete** | **Verified Live** |

> **Important Scope Note on Taxi Supply:** NYC Yellow Taxi trip records do not provide a real-time fleet GPS telemetry feed. Available taxi supply is estimated from historical drop-off cadence and turnover intervals and is explicitly labeled as **Estimated Supply** throughout the platform.

---

## Repository Structure

```text
PAARTH BDA/
├── README.md
├── Project Synopsis.docx
├── docs/
│   ├── ARCHITECTURE.md           # 6-layer data flow, schemas, ML & optimization design
│   └── FRONTEND.md               # Detailed guide to the React + Apple HIG frontend
├── data/
│   ├── raw/                      # Downloaded NYC TLC taxi zones, trip Parquet, weather, traffic, events
│   └── processed/                # PySpark cleaned & aggregated Parquet datasets (Phase 2)
├── backend/                      # PySpark pipeline, ML models, Kafka replay, FastAPI (Phases 2-4)
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js            # Dev server (:5173) + /api proxy to FastAPI (:8000)
    ├── public/data/
    │   ├── nyc_taxi_zones.geojson # 263 official NYC TLC Taxi Zone polygons (EPSG:4326)
    │   └── nyc_zones_meta.json    # Zone ID, borough, name, and centroid coordinates
    └── src/
        ├── App.jsx               # Root state, URL-synced filters, live API probes
        ├── main.jsx
        ├── api/client.js         # Endpoint registry, HTTP probe helpers, fallback handler
        ├── data/previewData.js   # Deterministic client preview fixtures keyed to NYC LocationIDs
        ├── styles/
        │   ├── tokens.css        # Apple HIG OKLCH palette, SF Pro font stack, spacing/radius scales
        │   ├── base.css          # Reset, accessibility focus rings, reduced-motion fallbacks
        │   ├── app.css           # Unified toolbar, sheets, hairline tables, responsive grid
        │   └── themeColors.js    # Runtime CSS custom property reader for Leaflet polygons
        ├── components/
        │   ├── TopBar.jsx        # Sticky toolbar, segmented navigation, live connection pill
        │   ├── SourceBanner.jsx  # Per-view provenance ribbon (Live vs Not Connected preview)
        │   └── NycZoneMap.jsx    # Leaflet + OpenStreetMap 263-zone choropleth & corridor arcs
        └── views/
            ├── OverviewView.jsx      # Spatial hotspots, hourly demand curve, OD corridors
            ├── ForecastView.jsx      # Zone demand estimator & RF/XGBoost/LSTM benchmarks
            ├── TrafficView.jsx       # Travel-time curves & Isolation Forest anomaly monitor
            ├── FleetView.jsx         # Supply-demand imbalance map & repositioning workbench
            └── ConnectionsView.jsx   # 6-layer architecture & endpoint diagnostic matrix
```

---

## Running the Frontend (Phase 1)

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

### Running Phase 2 Data Ingestion & PySpark Pipeline

```bash
# 1. Collect raw NYC Yellow Taxi (Jan 2024), Weather, Zones, Events & Traffic Baselines
python -m backend.ingestion.collect_datasets

# 2. Run PySpark cleaning, multi-source joins, and spatial/temporal aggregations
python -m backend.spark_pipeline.process_mobility
```

Latest verified PySpark `4.3.0` execution summary (`data/processed/pipeline_audit.json`):
- **Raw records read:** `2,964,624` NYC Yellow Taxi trips
- **Cleaned records retained:** `2,684,089` (`90.54%`; filtered `280,535` invalid records)
- **Generated Parquet tables:** `zone_hourly_demand.parquet` (`66,907` rows), `zone_summary.parquet` (`263` rows), `hourly_profile.parquet` (`210` rows), `borough_summary.parquet` (`6` rows), `od_corridors.parquet` (`100` rows), `traffic_hourly.parquet` (`375` rows).

### Verification Commands

```bash
# Production bundle check
cd frontend && npm run build

# Design & accessibility lint check (Hallmark app scope)
node "C:\Users\astro\.agents\skills\hallmark\scripts\sloplint.mjs" frontend/src frontend/index.html --genre modern-minimal --scope app
```
