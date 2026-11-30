# Frontend Architecture & Design Guide

The frontend is a standalone **React 19 + Vite** single-page analytical workbench styled after Apple Human Interface Guidelines (macOS / iPadOS light studio aesthetic). It intentionally avoids heavy frontend frameworks (no TanStack Query, no Redux, no React Router), relying instead on standard React hooks, `fetch`, URL search parameter synchronization, **Recharts**, and **Leaflet**.

---

## 1. Apple HIG Visual System (`src/styles/`)

All visual tokens live in `frontend/src/styles/tokens.css` using perceptual **OKLCH** values derived from Apple's public web stylesheets:

- **Studio Light Canvas & Elevated Sheets:**
  - `--color-paper`: neutral cool light grey (`oklch(97.0% 0.005 260)`)
  - `--color-paper-2`: subtle recessed control wells (`oklch(94.6% 0.007 265)`)
  - `--color-paper-3`: crisp elevated sheet surfaces (`oklch(98.9% 0.005 260)`)
- **Typography:**
  - Display & UI: `"SF Pro Display"`, `"SF Pro Text"`, `-apple-system`, `BlinkMacSystemFont`, `"Helvetica Neue"`, `sans-serif`
  - Technical / tabular telemetry: `"SF Mono"`, `ui-monospace`, `SFMono-Regular`, `Menlo`, `monospace`
  - Numeric comparison tables, KPI figures, and axis ticks use `font-variant-numeric: tabular-nums`.
- **Restrained Signal Palette:**
  - Primary interactive signal (`--color-accent`): Apple Blue (`oklch(52.5% 0.19 253)`), chosen to keep text/button contrast above 4.5:1.
  - Semantic status colors (`--color-success`, `--color-warning`, `--color-error`) are reserved strictly for connection states, supply shortages/surpluses, and anomaly severity.
- **Anti-Slop Guardrails:**
  - Single-layer elevated sheets separated by 1px hairline borders (`--color-rule`), never nested cards.
  - Zero decorative glow shadows, zero purple-blue gradients, zero emoji icons (uses `lucide-react` 1.5–1.8px stroke icons only), and `prefers-reduced-motion` support built into `base.css`.

---

## 2. How Connection Transparency Works (`src/api/client.js` & `vite.config.js`)

A core requirement of the project is showing **exactly what is connected vs disconnected** at every step of the phase-by-phase build:

1. **Vite Proxy Handling (`frontend/vite.config.js`):**
   - Requests to `/api/v1/*` proxy to `http://127.0.0.1:8000` (FastAPI).
   - When the FastAPI backend is offline, the proxy catches `ECONNREFUSED` and returns a clean JSON offline descriptor (`{ connected: false, status: "disconnected", httpStatus: 503 }`) so DevTools stays free of unhandled network exceptions while preserving exact `503` diagnostic status.
2. **Parallel Endpoint Registry (`ENDPOINT_REGISTRY` in `client.js`):**
   - On initial load and whenever the user clicks **Probe** or **Probe All Endpoints Now**, `probeAllEndpoints()` tests all 6 backend endpoints:
     - `GET /api/v1/system/health`
     - `GET /api/v1/system/pipeline-status`
     - `GET /api/v1/analytics/overview`
     - `GET /api/v1/demand/forecast`
     - `GET /api/v1/traffic/anomalies`
     - `GET /api/v1/fleet/recommendations`
3. **Three Honest Visibility Layers in the UI:**
   - **TopBar Status Pill (`TopBar.jsx`):** Shows `Preview Mode (0/6 Live)`, `Partial (N/6 Live)`, or `Connected (6/6 APIs)` in real time.
   - **Per-Workspace Provenance Bar (`SourceBanner.jsx`):** Every analytical view states the exact `/api/v1/...` route queried, whether it received live backend data (`x-data-source` + latency in ms) or fell back to local preview fixtures (`src/data/previewData.js`).
   - **6-Layer Connection Matrix (`ConnectionsView.jsx`):** Breaks down all 6 architectural layers (Data Sources, Kafka Topics, PySpark Jobs, ML Models, FastAPI + Storage, React Frontend) and exposes a live HTTP Probe Telemetry JSON inspector.
4. **Honest Form Submissions (`ForecastView.jsx` & `FleetView.jsx`):**
   - Interactive prediction (`POST /api/v1/demand/predict`) and fleet dispatch (`POST /api/v1/fleet/recommendations/simulate`) forms explicitly attempt the backend call and report `"not connected yet"` when offline rather than faking a successful backend save.

---

## 3. Workspaces & Components

| Workspace | File | Functionality |
| --- | --- | --- |
| **Overview** | `src/views/OverviewView.jsx` | 263-zone Leaflet choropleth (`Zones` / `OD Routes`), Zone Inspector, Top Hotspots table, Weekday vs Weekend hourly demand `AreaChart`, Borough pickup/drop-off `BarChart`, OD corridor table |
| **Forecast & ML** | `src/views/ForecastView.jsx` | Interactive Zone + Day + Hour + Weather + Event + Model estimator, 24h Actual vs XGBoost vs Random Forest `LineChart`, MAE/RMSE/R² benchmark table |
| **Traffic & Anomalies** | `src/views/TrafficView.jsx` | Free-flow vs observed travel-time `LineChart`, hourly arterial speed `LineChart`, filterable Isolation Forest anomaly log and context inspector |
| **Fleet Optimization** | `src/views/FleetView.jsx` | Imbalance choropleth + dashed repositioning arcs, estimated-supply methodology note, horizon/distance/threshold sliders, ranked donor-to-shortage pairings |
| **Connections** | `src/views/ConnectionsView.jsx` | 6-layer architecture cards, live FastAPI endpoint probe table, raw JSON telemetry inspector |

### Real NYC Geospatial Assets (`NycZoneMap.jsx`)

- `frontend/public/data/nyc_taxi_zones.geojson` contains the **263 official NYC TLC Taxi Zone polygons** converted from the official TLC shapefile into WGS84 (`EPSG:4326`) with simplified vertices (~416 KB).
- OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) are styled with a subtle CSS desaturation filter (`.leaflet-tile-pane`) so colored zone polygons, hover tooltips, OD corridors, and dashed fleet repositioning arcs remain crisp and legible.
- Color values for Leaflet SVG polygons are read dynamically from CSS custom properties via `src/styles/themeColors.js`.

### URL-Synchronized Filter State (`App.jsx`)

Active tab, borough, time window, day profile, weather filter, and selected `LocationID` sync directly into `window.location.search` (`?tab=...&borough=...&window=...&day=...&weather=...&zone=...`) using `window.history.replaceState`.
