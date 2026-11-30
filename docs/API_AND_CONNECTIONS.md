# API Contracts, Kafka Streaming & Connection Diagnostics

This document specifies **Layer 2 (Apache Kafka)**, **Layer 5 (FastAPI + PostgreSQL/SQLite Storage)**, and how the React dashboard detects and visualizes exact component connectivity.

---

## 1. FastAPI REST API Contract (`/api/v1`)

All endpoints run under `/api/v1` on `http://127.0.0.1:8000` (proxied by Vite at `/api` during development).

| Method | Path | Purpose | Dependencies |
| --- | --- | --- | --- |
| `GET` | `/api/v1/system/health` | Gateway health check & active storage/engine flags | FastAPI Uvicorn `:8000` |
| `GET` | `/api/v1/system/pipeline-status` | Live state of Data Sources, Kafka, PySpark audit, ML artifacts, Storage | PostgreSQL/SQLite, Parquet, Kafka, Models |
| `GET` | `/api/v1/analytics/overview` | Filtered KPIs, 263-zone metrics, hourly curves, borough bars, top OD corridors | Processed Parquet / DB |
| `GET` | `/api/v1/demand/forecast` | 24-hour forecast comparison & model evaluation benchmarks (MAE, RMSE, R²) | Demand ML Models |
| `POST` | `/api/v1/demand/predict` | Single zone-day-hour-weather-event demand prediction with confidence interval | Trained XGBoost / RF |
| `GET` | `/api/v1/traffic/anomalies` | Corridor travel-time series and Isolation Forest anomaly events | Traffic Model, Isolation Forest |
| `GET` | `/api/v1/fleet/recommendations` | Supply-demand zone balances and ranked donor-to-shortage repositioning moves | Supply Estimator, Fleet Scorer |
| `POST` | `/api/v1/fleet/recommendations/simulate` | Re-score and optionally log a repositioning simulation scenario | Fleet Scorer, DB |
| `POST` | `/api/v1/streaming/replay` | Publish historical events to Kafka topics or log offline-broker check | Kafka Producer, DB |
| `GET` | `/api/v1/streaming/consume` | Consume recent replayed events from a Kafka topic | Kafka Consumer |
| `GET` | `/api/v1/system/activity-logs` | Read recent persisted Kafka replay checks and Fleet dispatch batches | Relational DB |

---

## 2. Apache Kafka Topics (Layer 2 — Historical Replay)

When live municipal feeds are unavailable, historical records from January 2024 are replayed at controlled intervals across four Kafka topics:

- `nyc.taxi.trips`: Replays trip pickup/dropoff events keyed by `PULocationID`.
- `nyc.weather.updates`: Publishes hourly NYC weather observations (`temperature_c`, `precipitation_mm`, `snowfall_cm`, `weather_condition`).
- `nyc.traffic.segments`: Publishes corridor travel-time and speed snapshots.
- `nyc.city.events`: Publishes scheduled arena, parade, and holiday demand windows.

The frontend explicitly displays whether the Kafka broker (`127.0.0.1:9092`) is **Connected** or **Not Connected** in the `Connections` workspace.

---

## 3. Relational Persistence (PostgreSQL with Local Fallback)

- Primary target: **PostgreSQL** (`DATABASE_URL` environment variable) storing `zone_summary`, `od_corridors`, `model_benchmarks`, `anomaly_events`, and `fleet_recommendations`.
- Local fallback when PostgreSQL server is absent on the workstation: SQLite (`data/processed/mobility.db`) via SQLAlchemy, with `ConnectionsView` explicitly reporting whether `PostgreSQL` or `SQLite Fallback` is active.

### Running Backend & Frontend Together

```bash
# Optional: start PostgreSQL + Apache Kafka (KRaft) via Docker Compose
docker compose up -d

# One-command launcher on Windows (starts FastAPI :8000 and Vite :5173)
.\scripts\start_all.ps1

# Or manually in separate terminals:
# Terminal 1: FastAPI backend (:8000)
python -m uvicorn backend.api.main:app --host 127.0.0.1 --port 8000

# Terminal 2: Apple-themed React frontend (:5173)
cd frontend && npm run dev
```

### Automated Verification

```bash
python -m pytest -v tests/test_platform.py
cd frontend && npm run build
node "C:\Users\astro\.agents\skills\hallmark\scripts\sloplint.mjs" frontend/src frontend/index.html --genre modern-minimal --scope app
```

When PostgreSQL is configured (`DATABASE_URL=...`) and/or a Kafka broker is running on `127.0.0.1:9092`, the `Connections` workspace automatically updates Layer 2 (`Kafka`) and Layer 5 (`PostgreSQL`) from `Offline` / `SQLite` to live status without code changes.

---

## 4. How the Frontend Verifies Connected vs Not Connected

1. `frontend/src/api/client.js` executes `probeAllEndpoints()` against all 6 GET endpoints on load and on demand (`Probe` button).
2. Responses include `connected` boolean, `httpStatus`, `latencyMs`, and `x-data-source`.
3. If `127.0.0.1:8000` is unreachable, Vite's proxy returns `{ connected: false, status: "disconnected", httpStatus: 503 }` and the UI displays `Not Connected` on the `SourceBanner`, `Preview Mode` in `TopBar`, and exact component states inside `ConnectionsView`.
