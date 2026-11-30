"""
Automated verification suite across Data Warehouse (Phase 2),
ML & Fleet Optimization (Phase 3), and FastAPI/DB/Kafka APIs (Phase 4/5).
"""

import asyncio
import json

import httpx
import pandas as pd

from backend.api.main import app
from backend.config import DATA_PROCESSED_DIR, MODELS_DIR
from backend.optimization.fleet_optimizer import compute_fleet_recommendations


def test_phase2_parquet_warehouse():
    audit_path = DATA_PROCESSED_DIR / "pipeline_audit.json"
    assert audit_path.exists()
    with open(audit_path, encoding="utf-8") as f:
        audit = json.load(f)
    assert audit["raw_records"] == 2964624
    assert audit["cleaned_deduplicated_records"] == 2684089

    zones = pd.read_parquet(DATA_PROCESSED_DIR / "zone_summary.parquet")
    assert len(zones) == 263
    od = pd.read_parquet(DATA_PROCESSED_DIR / "od_corridors.parquet")
    assert len(od) == 100


def test_phase3_ml_benchmarks_and_fleet_constraints():
    with open(MODELS_DIR / "model_benchmarks.json", encoding="utf-8") as f:
        bench = json.load(f)
    by_id = {b["id"]: b for b in bench["benchmarks"]}
    assert by_id["xgboost"]["r2"] > 0.90
    assert by_id["xgboost"]["rmse"] < by_id["baseline"]["rmse"]

    fleet = compute_fleet_recommendations(
        borough="All",
        time_window="pm_peak",
        weather="all",
        horizon_hours=1,
        max_distance_km=5.0,
        min_imbalance=15,
    )
    assert "not real-time vehicle GPS telemetry" in fleet["supplyDisclaimer"]
    assert fleet["impact"]["reallocatedTaxis"] > 0
    for rec in fleet["recommendations"]:
        assert rec["distanceKm"] <= 5.0
        assert rec["recommendedTaxis"] > 0


def test_phase4_fastapi_endpoints():
    async def _run():
        async with app.router.lifespan_context(app):
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
                r_health = await client.get("/api/v1/system/health")
                assert r_health.status_code == 200
                assert r_health.json()["connected"] is True

                r_pipe = await client.get("/api/v1/system/pipeline-status")
                assert r_pipe.status_code == 200
                pipe = r_pipe.json()
                assert pipe["spark"]["cleaned_records"] == 2684089
                assert pipe["storage"]["database"] is True

                r_ov = await client.get("/api/v1/analytics/overview?borough=Manhattan&window=pm_peak")
                assert r_ov.status_code == 200
                ov = r_ov.json()
                assert ov["isPreview"] is False
                assert ov["summary"]["totalTrips"] > 0

                r_pred = await client.post(
                    "/api/v1/demand/predict",
                    json={
                        "zone_id": 161,
                        "day_of_week": "Thursday",
                        "hour": 18,
                        "weather": "heavy_rain",
                        "event_type": "none",
                        "model": "xgboost",
                    },
                )
                assert r_pred.status_code == 200
                pred = r_pred.json()
                assert pred["predictedTrips"] > 0
                assert len(pred["series24h"]) == 24

                r_traf = await client.get("/api/v1/traffic/anomalies")
                assert r_traf.status_code == 200
                assert len(r_traf.json()["anomalies"]) > 0

                r_sim = await client.post(
                    "/api/v1/fleet/recommendations/simulate",
                    json={
                        "borough": "All",
                        "time_window": "pm_peak",
                        "weather": "all",
                        "horizon_hours": 1,
                        "max_distance_km": 6.5,
                        "min_imbalance": 15,
                    },
                )
                assert r_sim.status_code == 200
                assert "simulationId" in r_sim.json()

                r_rep = await client.post("/api/v1/streaming/replay", json={"batch_size": 25})
                assert r_rep.status_code == 200
                assert "mode" in r_rep.json()

                r_con = await client.get("/api/v1/streaming/consume?topic=nyc.taxi.trips")
                assert r_con.status_code == 200

                r_logs = await client.get("/api/v1/system/activity-logs")
                assert r_logs.status_code == 200
                assert len(r_logs.json()["fleetSimulations"]) >= 1

                # Edge-case validation & low-volume/empty slice safety
                r_bad = await client.post(
                    "/api/v1/demand/predict",
                    json={"zone_id": 999, "day_of_week": "Thursday", "hour": 25, "weather": "clear", "event_type": "none", "model": "xgboost"},
                )
                assert r_bad.status_code == 422

                r_low = await client.get("/api/v1/demand/forecast?zone_id=5&day_of_week=Sunday&hour=3&weather=clear&event_type=none&model=xgboost")
                assert r_low.status_code == 200
                assert r_low.json()["predictedTrips"] <= 5

                r_zero = await client.get("/api/v1/analytics/overview?borough=Staten%20Island&window=late_night&day_type=weekend&weather=snow")
                assert r_zero.status_code == 200
                assert r_zero.json()["summary"]["totalTrips"] == 0
                assert r_zero.json()["summary"]["meanFareUsd"] == 0.0

                r_empty_fleet = await client.get("/api/v1/fleet/recommendations?borough=Queens&window=late_night&weather=snow&horizon_hours=1&max_distance_km=2.0&min_imbalance=40")
                assert r_empty_fleet.status_code == 200
                assert r_empty_fleet.json()["recommendations"] == []

    asyncio.run(_run())
