"""
Phase 4 — Layer 5 FastAPI Backend Application
Exposes processed PySpark analytics, trained ML demand & traffic predictions,
Isolation Forest anomalies, rule-based fleet repositioning recommendations,
relational persistence logs, and live 6-layer pipeline diagnostics.
"""

import json
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.db.database import FleetSimulationLog, KafkaReplayLog, SessionLocal, init_and_sync_db
from backend.ml.inference import get_runtime
from backend.optimization.fleet_optimizer import compute_fleet_recommendations
from backend.streaming.kafka_replay import consume_replay_batch, replay_historical_batch

DayOfWeekType = Literal["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
WeatherPredictType = Literal["clear", "light_rain", "heavy_rain", "snow"]
EventType = Literal["none", "msg_event", "parade", "holiday"]
ModelType = Literal["xgboost", "random_forest", "baseline"]
WindowFilterType = Literal["all", "am_peak", "midday", "pm_peak", "late_night"]


class DemandPredictRequest(BaseModel):
    zone_id: int = Field(161, ge=1, le=263)
    day_of_week: DayOfWeekType = "Thursday"
    hour: int = Field(18, ge=0, le=23)
    weather: WeatherPredictType = "clear"
    event_type: EventType = "none"
    model: ModelType = "xgboost"


class FleetSimulateRequest(BaseModel):
    borough: str = "All"
    time_window: WindowFilterType = "pm_peak"
    weather: str = "all"
    horizon_hours: int = Field(1, ge=1, le=6)
    max_distance_km: float = Field(6.5, ge=0.5, le=50.0)
    min_imbalance: int = Field(15, ge=1, le=200)


class KafkaReplayRequest(BaseModel):
    batch_size: int = Field(50, ge=1, le=1000)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_and_sync_db()
    get_runtime()
    yield


app = FastAPI(
    title="NYC Urban Mobility Intelligence API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/v1/system/health")
def system_health(response: Response):
    rt = get_runtime()
    status = rt.get_pipeline_status()
    response.headers["X-Data-Source"] = f"fastapi + {status['storage']['db_engine']}"
    return {
        "connected": True,
        "status": "healthy",
        "service": "NYC Urban Mobility Intelligence FastAPI",
        **status,
    }


@app.get("/api/v1/system/pipeline-status")
def pipeline_status(response: Response):
    rt = get_runtime()
    status = rt.get_pipeline_status()
    response.headers["X-Data-Source"] = f"pyspark-audit + {status['storage']['db_engine']}"
    return status


@app.get("/api/v1/analytics/overview")
def analytics_overview(
    response: Response,
    borough: str = Query("All"),
    window: str = Query("all"),
    day_type: str = Query("all"),
    weather: str = Query("all"),
):
    rt = get_runtime()
    payload = rt.get_overview(borough=borough, window=window, day_type=day_type, weather=weather)
    response.headers["X-Data-Source"] = payload["source"]
    return payload


@app.get("/api/v1/demand/forecast")
def demand_forecast(
    response: Response,
    zone_id: int = Query(161, ge=1, le=263),
    day_of_week: DayOfWeekType = Query("Thursday"),
    hour: int = Query(18, ge=0, le=23),
    weather: WeatherPredictType = Query("clear"),
    event_type: EventType = Query("none"),
    model: ModelType = Query("xgboost"),
):
    rt = get_runtime()
    payload = rt.predict_demand(
        zone_id=zone_id,
        day_of_week=day_of_week,
        hour=hour,
        weather=weather,
        event_type=event_type,
        model=model,
    )
    response.headers["X-Data-Source"] = payload["source"]
    return payload


@app.post("/api/v1/demand/predict")
def demand_predict(req: DemandPredictRequest, response: Response):
    rt = get_runtime()
    payload = rt.predict_demand(
        zone_id=req.zone_id,
        day_of_week=req.day_of_week,
        hour=req.hour,
        weather=req.weather,
        event_type=req.event_type,
        model=req.model,
    )
    response.headers["X-Data-Source"] = payload["source"]
    return payload


@app.get("/api/v1/traffic/anomalies")
def traffic_anomalies(
    response: Response,
    borough: str = Query("All"),
    weather: str = Query("all"),
):
    rt = get_runtime()
    payload = rt.get_traffic_and_anomalies(borough=borough, weather=weather)
    response.headers["X-Data-Source"] = payload["source"]
    return payload


@app.get("/api/v1/fleet/recommendations")
def fleet_recommendations(
    response: Response,
    borough: str = Query("All"),
    window: WindowFilterType = Query("all"),
    weather: str = Query("all"),
    horizon_hours: int = Query(1, ge=1, le=6),
    max_distance_km: float = Query(6.5, ge=0.5, le=50.0),
    min_imbalance: int = Query(15, ge=1, le=200),
):
    payload = compute_fleet_recommendations(
        borough=borough,
        time_window="pm_peak" if window == "all" else window,
        weather=weather,
        horizon_hours=horizon_hours,
        max_distance_km=max_distance_km,
        min_imbalance=min_imbalance,
    )
    response.headers["X-Data-Source"] = "xgboost-demand + turnover-supply-scorer"
    return {
        "isPreview": False,
        "source": "xgboost-demand + turnover-supply-scorer",
        **payload,
    }


@app.post("/api/v1/fleet/recommendations/simulate")
def simulate_fleet_dispatch(req: FleetSimulateRequest, response: Response):
    payload = compute_fleet_recommendations(
        borough=req.borough,
        time_window="pm_peak" if req.time_window == "all" else req.time_window,
        weather=req.weather,
        horizon_hours=req.horizon_hours,
        max_distance_km=req.max_distance_km,
        min_imbalance=req.min_imbalance,
    )

    db = SessionLocal()
    try:
        log = FleetSimulationLog(
            borough=req.borough,
            time_window=req.time_window,
            horizon_hours=req.horizon_hours,
            max_distance_km=req.max_distance_km,
            min_imbalance=req.min_imbalance,
            reallocated_taxis=int(payload["impact"]["reallocatedTaxis"]),
            imbalance_reduction_pct=float(payload["impact"]["imbalanceReductionPct"]),
            summary_json=json.dumps(payload["impact"]),
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        sim_id = log.id
    finally:
        db.close()

    response.headers["X-Data-Source"] = "fleet-scorer + db-persisted"
    return {
        "isPreview": False,
        "simulationId": sim_id,
        "source": "fleet-scorer + db-persisted",
        **payload,
    }


@app.post("/api/v1/streaming/replay")
def trigger_kafka_replay(req: KafkaReplayRequest, response: Response):
    result = replay_historical_batch(batch_size=req.batch_size)
    response.headers["X-Data-Source"] = result["mode"]
    return result


@app.get("/api/v1/streaming/consume")
def consume_kafka_topic(
    response: Response,
    topic: str = Query("nyc.taxi.trips"),
    max_records: int = Query(20),
):
    result = consume_replay_batch(topic=topic, max_records=max_records)
    response.headers["X-Data-Source"] = "kafka-consumer" if result["consumed"] else "broker-offline"
    return result


@app.get("/api/v1/system/activity-logs")
def system_activity_logs(response: Response):
    db = SessionLocal()
    try:
        replays = (
            db.query(KafkaReplayLog)
            .order_by(KafkaReplayLog.id.desc())
            .limit(8)
            .all()
        )
        sims = (
            db.query(FleetSimulationLog)
            .order_by(FleetSimulationLog.id.desc())
            .limit(8)
            .all()
        )
        response.headers["X-Data-Source"] = "relational-db"
        return {
            "connected": True,
            "replayLogs": [
                {
                    "id": r.id,
                    "createdAt": r.created_at.isoformat(),
                    "mode": r.mode,
                    "recordsPublished": r.records_published,
                    "note": r.note,
                }
                for r in replays
            ],
            "fleetSimulations": [
                {
                    "id": s.id,
                    "createdAt": s.created_at.isoformat(),
                    "borough": s.borough,
                    "timeWindow": s.time_window,
                    "reallocatedTaxis": s.reallocated_taxis,
                    "imbalanceReductionPct": s.imbalance_reduction_pct,
                }
                for s in sims
            ],
        }
    finally:
        db.close()
