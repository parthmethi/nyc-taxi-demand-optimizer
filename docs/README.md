# NYC Urban Mobility Intelligence — Complete Documentation

**NYC Urban Mobility Intelligence** is a Big Data Analytics and Predictive Fleet Optimization platform for New York City taxi mobility. It combines historical NYC Yellow Taxi trip records, historical hourly weather, traffic corridor baselines, and city special-event context through an Apache Spark processing pipeline, machine learning models, Kafka historical replay streams, PostgreSQL/Parquet storage, a FastAPI backend, and an Apple-themed React dashboard.

This `docs/` folder is the sole, self-contained documentation index for every layer and build phase of the project.

---

## Documentation Index

| Document | Scope |
| --- | --- |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 6-layer system architecture, data flow, tech stack rationale, and supply estimation scope |
| [FRONTEND.md](./FRONTEND.md) | Apple-themed React + Vite UI, OKLCH design tokens, Leaflet 263-zone map, Recharts, and live connection probes |
| [DATA_AND_SPARK.md](./DATA_AND_SPARK.md) | Phase 2 multi-source ingestion (TLC Yellow Taxi, Open-Meteo weather, events, traffic) and PySpark 4.3.0 Parquet warehouse |
| [ML_AND_OPTIMIZATION.md](./ML_AND_OPTIMIZATION.md) | Phase 3 demand forecasting (Baseline, RF, XGBoost), traffic travel-time, Isolation Forest anomaly detection, and fleet optimization |
| [API_AND_CONNECTIONS.md](./API_AND_CONNECTIONS.md) | FastAPI REST endpoint contracts, Kafka historical replay topics, storage schema, and live UI connection diagnostics |
| [CODEBASE_REFERENCE.md](./CODEBASE_REFERENCE.md) | Exhaustive file-by-file reference for all Python modules, React views, notebook, tests, and launch scripts |

---

## Problem Statement & Objectives

Analysing historical taxi trips alone is insufficient for predicting upcoming demand or guiding fleet distribution, because demand fluctuates sharply by zone, hour, weekday/weekend cycle, weather, traffic congestion, and special events.

1. Collect and integrate NYC taxi trips, weather, traffic baselines, and special-event datasets.
2. Process multi-million-row trip data in a reproducible PySpark pipeline with explicit quality auditing.
3. Analyse pickup/drop-off hotspots, temporal cadence, and popular origin-destination corridors across all 263 NYC TLC zones.
4. Predict zone-level hourly taxi demand using machine learning models evaluated against historical baselines.
5. Analyse corridor traffic congestion and estimate travel-time variation.
6. Detect anomalous demand surges, drops, and travel-time spikes via Isolation Forest.
7. Compare predicted demand with estimated available taxi supply to identify shortage and surplus zones.
8. Recommend nearby donor-to-shortage taxi repositioning moves using a transparent rule-based scoring engine.
9. Present analytics, predictions, maps, recommendations, and exact live backend connectivity inside an Apple-themed dashboard.

---

## Phase-by-Phase Build & Live Connection Status

| Phase | Deliverables | Status | Connected in Frontend UI? |
| --- | --- | --- | --- |
| **Phase 1** | Apple HIG React + Vite UI, 263-zone NYC GeoJSON, Recharts visualizers, live HTTP connection matrix | **Complete** | **Connected** (`http://127.0.0.1:5173`) |
| **Phase 2** | Real Jan 2024 NYC Yellow Taxi (`2.96M` rows), Open-Meteo weather, events, traffic baselines + PySpark Parquet warehouse | **Complete** | Pending Phase 4 FastAPI |
| **Phase 3** | Demand ML (XGBoost `R²=0.9663`, RF `R²=0.9617`, Baseline, optional LSTM), Traffic model, Isolation Forest anomalies, Fleet optimization engine | **Complete** | **Connected** via FastAPI |
| **Phase 4** | FastAPI REST server (`:8000`), SQLAlchemy relational store (`SQLite mobility.db` / PostgreSQL), Apache Kafka historical replay client | **Complete** | **Connected** (`6/6 APIs`; Kafka `:9092` honestly shown offline if no broker) |
| **Phase 5** | Kafka consumer, persisted replay/dispatch logs in UI, Docker Compose (`Postgres + Kafka`), `pytest` verification suite, Jupyter notebook, one-command launcher | **Complete** | **Connected & Tested** |
| **Phase 6** | Full-system bug audit, FastAPI input bounds (`422`), low-volume zone inference fix, UI empty states, and exhaustive codebase reference | **Complete** | **Verified Live** |
