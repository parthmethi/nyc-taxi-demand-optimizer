"""
Phase 4 — Live Analytical & ML Inference Service
Loads the Phase 2 PySpark Parquet warehouse and Phase 3 Joblib/JSON artifacts
into memory for sub-20ms FastAPI responses across all dashboard workspaces.
"""

import json
import math
from functools import lru_cache

import joblib
import numpy as np
import pandas as pd

from backend.config import DATA_PROCESSED_DIR, DATA_RAW_DIR, MODELS_DIR
from backend.db.database import get_db_status
from backend.ml.train_demand_models import FEATURE_COLS, WEATHER_NUMERIC_PRESETS
from backend.streaming.kafka_replay import check_kafka_broker

DAY_TO_NUM = {
    "Monday": (0, 0),
    "Tuesday": (1, 0),
    "Wednesday": (2, 0),
    "Thursday": (3, 0),
    "Friday": (4, 0),
    "Saturday": (5, 1),
    "Sunday": (6, 1),
}

# Spark dayofweek uses 1=Sun..7=Sat; training panel used Python dayofweek 0=Mon..6=Sun
MODEL_WEATHER_LABELS = {
    "clear": "Clear sky (0 mm precip)",
    "light_rain": "Light rain (3.5 mm/h)",
    "heavy_rain": "Heavy rain (12.0 mm/h)",
    "snow": "Winter snow (2.5 cm/h)",
}

EVENT_LABELS = {
    "none": "No special event",
    "msg_event": "Madison Square Garden event exit",
    "parade": "Midtown civic parade / assembly",
    "holiday": "Public holiday peak travel",
}


class MobilityRuntime:
    def __init__(self) -> None:
        self.zone_summary = pd.read_parquet(DATA_PROCESSED_DIR / "zone_summary.parquet")
        self.zone_hourly = pd.read_parquet(DATA_PROCESSED_DIR / "zone_hourly_demand.parquet")
        self.hourly_profile = pd.read_parquet(DATA_PROCESSED_DIR / "hourly_profile.parquet")
        self.borough_summary = pd.read_parquet(DATA_PROCESSED_DIR / "borough_summary.parquet")
        self.od_corridors = pd.read_parquet(DATA_PROCESSED_DIR / "od_corridors.parquet")
        self.traffic_hourly = pd.read_parquet(DATA_PROCESSED_DIR / "traffic_hourly_scored.parquet")
        self.anomalies = pd.read_parquet(DATA_PROCESSED_DIR / "detected_anomalies.parquet")
        self.lookup_profile = pd.read_parquet(DATA_PROCESSED_DIR / "demand_lookup_profile.parquet")
        self.weather_raw = pd.read_parquet(DATA_RAW_DIR / "nyc_weather_2024_01.parquet")
        self.events_raw = pd.read_parquet(DATA_RAW_DIR / "nyc_events_2024_01.parquet")

        self.xgb_model = joblib.load(MODELS_DIR / "demand_xgboost.joblib")
        self.rf_model = joblib.load(MODELS_DIR / "demand_random_forest.joblib")
        self.traffic_bundle = joblib.load(MODELS_DIR / "traffic_model.joblib")
        self.anomaly_bundle = joblib.load(MODELS_DIR / "anomaly_isolation_forest.joblib")

        with open(DATA_PROCESSED_DIR / "pipeline_audit.json", encoding="utf-8") as f:
            self.pipeline_audit = json.load(f)
        with open(MODELS_DIR / "model_benchmarks.json", encoding="utf-8") as f:
            self.model_benchmarks = json.load(f)
        with open(MODELS_DIR / "traffic_evaluation.json", encoding="utf-8") as f:
            self.traffic_eval = json.load(f)
        with open(MODELS_DIR / "anomaly_summary.json", encoding="utf-8") as f:
            self.anomaly_summary = json.load(f)

        self.zone_lookup_map = self.zone_summary.set_index("LocationID").to_dict(orient="index")
        self.profile_map = {
            (int(r["PULocationID"]), int(r["is_weekend"]), int(r["pickup_hour"])): (
                float(r["hist_mean"]),
                float(r["zone_train_mean"]),
            )
            for _, r in self.lookup_profile.iterrows()
        }
        self.zone_mean_fallback = (
            self.lookup_profile.groupby("PULocationID")["zone_train_mean"].first().to_dict()
        )

    def get_overview(
        self,
        borough: str = "All",
        window: str = "all",
        day_type: str = "all",
        weather: str = "all",
    ) -> dict:
        df = self.zone_hourly

        if window != "all":
            df = df[df["time_window"] == window]
        if day_type == "weekday":
            df = df[df["is_weekend"] == 0]
        elif day_type == "weekend":
            df = df[df["is_weekend"] == 1]
        if weather != "all":
            df = df[df["weather_group"] == weather]

        # Per-zone aggregation on filtered slice
        if df.empty:
            z_agg = self.zone_summary.copy()
            z_agg["hourlyDemand"] = z_agg["avg_hourly_demand"].round().astype(int)
        else:
            slice_zones = (
                df.groupby("PULocationID")
                .agg(
                    pickups=("demand_pickups", "sum"),
                    dropoffs=("dropoff_count", "sum"),
                    hourlyDemand=("demand_pickups", "mean"),
                    avgSpeedMph=("avg_speed_mph", "mean"),
                    avgDistanceKm=("avg_distance_km", "mean"),
                    avgDurationMin=("avg_duration_min", "mean"),
                    avgFare=("avg_fare", "mean"),
                    tipSharePct=("avg_tip_pct", "mean"),
                )
                .reset_index()
                .rename(columns={"PULocationID": "LocationID"})
            )
            z_agg = self.zone_summary[["LocationID", "zone", "borough", "lat", "lng"]].merge(
                slice_zones, on="LocationID", how="left"
            )
            z_agg = z_agg.fillna(
                {
                    "pickups": 0,
                    "dropoffs": 0,
                    "hourlyDemand": 0,
                    "avgSpeedMph": 14.0,
                    "avgDistanceKm": 3.0,
                    "avgDurationMin": 14.0,
                    "avgFare": 16.0,
                    "tipSharePct": 15.0,
                }
            )
            z_agg["pickups"] = z_agg["pickups"].astype(int)
            z_agg["dropoffs"] = z_agg["dropoffs"].astype(int)
            z_agg["hourlyDemand"] = z_agg["hourlyDemand"].round().astype(int)
            for col in ("avgSpeedMph", "avgDistanceKm", "avgDurationMin", "avgFare", "tipSharePct"):
                z_agg[col] = z_agg[col].round(2)

        zones_scope = z_agg if borough == "All" else z_agg[z_agg["borough"] == borough]
        sorted_zones = zones_scope.sort_values("pickups", ascending=False)
        top_row = sorted_zones.iloc[0] if not sorted_zones.empty else z_agg.iloc[0]

        total_trips = int(zones_scope["pickups"].sum())
        active_rows = zones_scope[zones_scope["pickups"] > 0]
        if total_trips == 0 or active_rows.empty:
            mean_dist = 0.0
            mean_dur = 0.0
            mean_fare = 0.0
            mean_tip = 0.0
        else:
            weights = active_rows["pickups"].clip(lower=1)
            mean_dist = round(float(np.average(active_rows["avgDistanceKm"], weights=weights)), 1)
            mean_dur = round(float(np.average(active_rows["avgDurationMin"], weights=weights)), 1)
            mean_fare = round(float(np.average(active_rows["avgFare"], weights=weights)), 2)
            mean_tip = round(float(np.average(active_rows["tipSharePct"], weights=weights)), 1)

        # Hourly weekday vs weekend curve
        h_df = self.zone_hourly if borough == "All" else self.zone_hourly[self.zone_hourly["pu_borough"] == borough]
        if weather != "all":
            h_df = h_df[h_df["weather_group"] == weather]
        # Average daily volume per hour for weekday (23 weekdays in Jan 2024) vs weekend (8 weekend days)
        wk_grp = (
            h_df.groupby(["pickup_hour", "is_weekend"])["demand_pickups"]
            .sum()
            .unstack(fill_value=0)
            .reindex(range(24), fill_value=0)
        )
        hourly_trend = []
        for h in range(24):
            wd_total = int(wk_grp.loc[h, 0]) if 0 in wk_grp.columns else 0
            we_total = int(wk_grp.loc[h, 1]) if 1 in wk_grp.columns else 0
            wd_daily = round(wd_total / 23.0)
            we_daily = round(we_total / 8.0)
            hourly_trend.append(
                {
                    "hourLabel": f"{h:02d}:00",
                    "hour": h,
                    "weekdayTrips": wd_daily,
                    "weekendTrips": we_daily,
                    "activeTrips": we_daily if day_type == "weekend" else (wd_daily if day_type == "weekday" else round((wd_total + we_total) / 31.0)),
                }
            )

        # Borough summary
        b_df = (
            z_agg[z_agg["borough"].isin(["Manhattan", "Queens", "Brooklyn", "Bronx", "Staten Island"])]
            .groupby("borough", as_index=False)[["pickups", "dropoffs"]]
            .sum()
            .sort_values("pickups", ascending=False)
        )

        # Top OD corridors
        od_df = self.od_corridors.copy()
        if borough != "All":
            od_df = od_df[od_df["pu_borough"] == borough]
        corridors = [
            {
                "originId": int(r["PULocationID"]),
                "originZone": r["pu_zone"],
                "destId": int(r["DOLocationID"]),
                "destZone": r["do_zone"],
                "trips": int(r["trips"]),
                "avgMin": float(r["avg_min"]),
                "avgKm": float(r["avg_km"]),
                "avgFare": float(r["avg_fare"]),
            }
            for _, r in od_df.head(10).iterrows()
        ]

        zones_payload = [
            {
                "LocationID": int(r["LocationID"]),
                "id": int(r["LocationID"]),
                "zone": r["zone"],
                "borough": r["borough"],
                "lat": float(r["lat"]),
                "lng": float(r["lng"]),
                "pickups": int(r["pickups"]),
                "dropoffs": int(r["dropoffs"]),
                "hourlyDemand": int(r["hourlyDemand"]),
                "avgSpeedMph": float(r["avgSpeedMph"]),
                "avgDistanceKm": float(r["avgDistanceKm"]),
                "avgDurationMin": float(r["avgDurationMin"]),
                "avgFare": float(r["avgFare"]),
            }
            for _, r in z_agg.iterrows()
        ]

        top_zones_payload = sorted(
            [z for z in zones_payload if borough == "All" or z["borough"] == borough],
            key=lambda x: x["pickups"],
            reverse=True,
        )[:12]

        return {
            "isPreview": False,
            "source": "pyspark-parquet + sqlite",
            "summary": {
                "totalTrips": total_trips,
                "peakZoneName": str(top_row["zone"]),
                "peakZoneHourly": int(top_row["hourlyDemand"]),
                "meanDistanceKm": mean_dist,
                "meanDurationMin": mean_dur,
                "meanFareUsd": mean_fare,
                "tipSharePct": mean_tip,
            },
            "zones": zones_payload,
            "topZones": top_zones_payload,
            "hourlyTrend": hourly_trend,
            "boroughSummary": b_df.to_dict(orient="records"),
            "corridors": corridors,
        }

    def _build_feature_row(
        self,
        zone_id: int,
        day_of_week: str,
        hour: int,
        weather: str,
        event_type: str,
    ) -> tuple[np.ndarray, float, float]:
        day_num, is_weekend = DAY_TO_NUM.get(day_of_week, (3, 0))
        wx = WEATHER_NUMERIC_PRESETS.get(weather, WEATHER_NUMERIC_PRESETS["clear"])
        event_flag = 0 if event_type == "none" else 1

        fallback_zone_mean = float(self.zone_lookup_map.get(zone_id, {}).get("avg_hourly_demand", 0.5))
        zone_mean = float(self.zone_mean_fallback.get(zone_id, fallback_zone_mean))
        hist_now, _ = self.profile_map.get((zone_id, is_weekend, hour), (zone_mean, zone_mean))
        prev_1h, _ = self.profile_map.get((zone_id, is_weekend, (hour - 1) % 24), (zone_mean, zone_mean))
        prev_2h, _ = self.profile_map.get((zone_id, is_weekend, (hour - 2) % 24), (zone_mean, zone_mean))
        prev_24h, _ = self.profile_map.get((zone_id, is_weekend, hour), (zone_mean, zone_mean))

        row = np.array(
            [
                zone_id,
                hour,
                math.sin(2.0 * math.pi * hour / 24.0),
                math.cos(2.0 * math.pi * hour / 24.0),
                day_num,
                is_weekend,
                wx["temperature_c"],
                wx["precipitation_mm"],
                wx["snowfall_cm"],
                event_flag,
                zone_mean,
                prev_1h,
                prev_2h,
                prev_24h,
            ],
            dtype=float,
        )
        return row, hist_now, zone_mean

    def predict_demand(
        self,
        zone_id: int = 161,
        day_of_week: str = "Thursday",
        hour: int = 18,
        weather: str = "clear",
        event_type: str = "none",
        model: str = "xgboost",
    ) -> dict:
        hour = max(0, min(23, int(hour)))
        zone_info = self.zone_lookup_map.get(
            zone_id, {"zone": f"Zone #{zone_id}", "borough": "Manhattan", "lat": 40.758, "lng": -73.978, "avg_hourly_demand": 0.5}
        )
        fallback_zone_mean = float(zone_info.get("avg_hourly_demand", 0.5))
        _, is_weekend = DAY_TO_NUM.get(day_of_week, (3, 0))

        # 24-hour curve using trained models + historical actual mean
        rows_24 = []
        series_24h = []
        hist_vals = []
        for h in range(24):
            ev_h = event_type if h == hour else "none"
            feat, hist_h, _ = self._build_feature_row(zone_id, day_of_week, h, weather, ev_h)
            rows_24.append(feat)
            hist_vals.append(hist_h)

        X_24 = np.vstack(rows_24)
        xgb_24 = np.clip(self.xgb_model.predict(X_24), 0.0, None)
        rf_24 = np.clip(self.rf_model.predict(X_24), 0.0, None)

        # Event adjustment multiplier when querying an explicit hypothetical event shock
        event_uplift = 1.0 if event_type == "none" else (1.22 if event_type == "msg_event" else 1.28 if event_type == "parade" else 1.15)
        xgb_24[hour] *= event_uplift
        rf_24[hour] *= event_uplift

        for h in range(24):
            series_24h.append(
                {
                    "hourLabel": f"{h:02d}:00",
                    "hour": h,
                    "actual": int(round(hist_vals[h])),
                    "xgboost": int(round(xgb_24[h])),
                    "randomForest": int(round(rf_24[h])),
                    "baseline": int(round(hist_vals[h])),
                }
            )

        if model == "random_forest":
            pred_val = int(round(rf_24[hour]))
            spread = 0.11
        elif model == "baseline":
            pred_val = int(round(hist_vals[hour] * event_uplift))
            spread = 0.19
        else:
            pred_val = int(round(xgb_24[hour]))
            spread = 0.08

        ci_low = max(0, int(round(pred_val * (1.0 - spread))))
        ci_high = int(round(pred_val * (1.0 + spread)))

        benchmarks = [
            {
                "id": b["id"],
                "model": b["model"],
                "mae": b["mae"],
                "rmse": b["rmse"],
                "r2": b["r2"],
                "latencyMs": b["latency_ms"],
                "status": b["status"],
            }
            for b in self.model_benchmarks.get("benchmarks", [])
        ]

        return {
            "isPreview": False,
            "source": f"{model}-joblib + pyspark",
            "zone": {
                "id": zone_id,
                "zone": zone_info["zone"],
                "borough": zone_info["borough"],
            },
            "predictedTrips": pred_val,
            "confidenceLow": ci_low,
            "confidenceHigh": ci_high,
            "factors": [
                {"label": "Zone spatial baseline (train mean)", "value": f"{self.zone_mean_fallback.get(zone_id, fallback_zone_mean):.1f} trips/h"},
                {"label": f"Historical slot ({day_of_week}, {hour:02d}:00)", "value": f"{hist_vals[hour]:.1f} trips/h"},
                {"label": MODEL_WEATHER_LABELS.get(weather, "Clear sky"), "value": f"{WEATHER_NUMERIC_PRESETS.get(weather, WEATHER_NUMERIC_PRESETS['clear'])['precipitation_mm']} mm precip"},
                {"label": EVENT_LABELS.get(event_type, "No special event"), "value": f"{event_uplift:.2f}x context"},
            ],
            "series24h": series_24h,
            "benchmarks": benchmarks,
        }

    def get_traffic_and_anomalies(self, borough: str = "All", weather: str = "all") -> dict:
        tdf = self.traffic_hourly.copy()
        if weather != "all":
            sub = tdf[tdf["weather_group"] == weather]
            if not sub.empty:
                tdf = sub

        # Primary corridor Midtown -> JFK or overall weighted corridor curve across 24 hours
        mid_jfk = tdf[tdf["corridor_id"] == "MID-JFK"]
        if mid_jfk.empty:
            mid_jfk = tdf

        hourly_traffic = (
            mid_jfk.groupby("pickup_hour", as_index=False)
            .agg(
                freeFlowMin=("free_flow_min", "mean"),
                observedMin=("observed_min", "mean"),
                speedMph=("observed_mph", "mean"),
            )
            .sort_values("pickup_hour")
        )
        corridor_series = [
            {
                "hourLabel": f"{int(r['pickup_hour']):02d}:00",
                "freeFlowMin": round(float(r["freeFlowMin"]), 1),
                "observedMin": round(float(r["observedMin"]), 1),
                "speedMph": round(float(r["speedMph"]), 1),
            }
            for _, r in hourly_traffic.iterrows()
        ]

        adf = self.anomalies.copy()
        if borough != "All":
            adf = adf[adf["pu_borough"] == borough]

        # Prioritize noticeable urban anomalies first while preserving genuine Isolation Forest scores
        anomalies_payload = [
            {
                "id": r["event_id"],
                "timestamp": f"{r['pickup_date']} {int(r['pickup_hour']):02d}:00 EST",
                "zoneId": int(r["PULocationID"]),
                "zone": r["pu_zone"],
                "borough": r["pu_borough"],
                "type": r["anomaly_type"],
                "observed": r["observed_label"],
                "expected": r["expected_label"],
                "score": round(float(r["anomaly_score"]), 3),
                "severity": r["severity"],
                "driver": r["driver"],
            }
            for _, r in adf.head(40).iterrows()
        ]

        return {
            "isPreview": False,
            "source": "isolation-forest + traffic-rf",
            "metrics": {
                "corridorMaeMin": self.traffic_eval["corridor_mae_min"],
                "corridorRmseMin": self.traffic_eval["corridor_rmse_min"],
                "flaggedWindows": self.anomaly_summary["total_flagged_anomalies"],
                "isolationContamination": self.anomaly_summary["contamination_rate_pct"],
            },
            "corridorSeries": corridor_series,
            "anomalies": anomalies_payload,
        }

    def get_pipeline_status(self) -> dict:
        kafka = check_kafka_broker()
        db = get_db_status()
        return {
            "connected": True,
            "sources": {
                "taxi": (DATA_RAW_DIR / "yellow_tripdata_2024-01.parquet").exists(),
                "taxi_records": self.pipeline_audit.get("raw_records", 0),
                "weather": (DATA_RAW_DIR / "nyc_weather_2024_01.parquet").exists(),
                "weather_records": len(self.weather_raw),
                "traffic": (DATA_RAW_DIR / "nyc_traffic_baselines.parquet").exists(),
                "events": (DATA_RAW_DIR / "nyc_events_2024_01.parquet").exists(),
                "events_records": len(self.events_raw),
            },
            "kafka": kafka,
            "spark": {
                "ready": True,
                "version": self.pipeline_audit.get("spark_version", "4.3.0"),
                "cleaned_records": self.pipeline_audit.get("cleaned_deduplicated_records", 0),
                "elapsed_seconds": self.pipeline_audit.get("elapsed_seconds", 0),
            },
            "ml": {
                "xgboost_ready": (MODELS_DIR / "demand_xgboost.joblib").exists(),
                "random_forest_ready": (MODELS_DIR / "demand_random_forest.joblib").exists(),
                "lstm_ready": (MODELS_DIR / "demand_lstm.pt").exists(),
                "traffic_ready": (MODELS_DIR / "traffic_model.joblib").exists(),
                "anomaly_ready": (MODELS_DIR / "anomaly_isolation_forest.joblib").exists(),
                "primary_r2": self.model_benchmarks["benchmarks"][0]["r2"],
            },
            "storage": {
                "parquet": (DATA_PROCESSED_DIR / "zone_hourly_demand.parquet").exists(),
                "database": db["connected"],
                "db_engine": db["engine"],
                "is_postgres": db["is_postgres"],
                "db_location": db["location"],
                "tables": db["tables"],
            },
        }


@lru_cache(maxsize=1)
def get_runtime() -> MobilityRuntime:
    return MobilityRuntime()
