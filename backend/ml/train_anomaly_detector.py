"""
Phase 3 — Unsupervised Anomaly Detection (Isolation Forest)
Identifies unusual demand surges, sudden drops, and abnormal travel-time spikes
across real January 2024 NYC zone-hour intervals.
"""

import json

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from backend.config import DATA_PROCESSED_DIR, MODELS_DIR, ensure_directories


def train_anomaly_detector(contamination: float = 0.025) -> dict:
    ensure_directories()
    df = pd.read_parquet(DATA_PROCESSED_DIR / "zone_hourly_demand.parquet")

    # Focus on zones with sufficient hourly baseline stability (>= 2000 monthly trips)
    zone_vol = df.groupby("PULocationID")["demand_pickups"].sum()
    active_ids = zone_vol[zone_vol >= 2000].index
    work = df[df["PULocationID"].isin(active_ids)].copy()

    # Expected baseline per (zone, is_weekend, hour)
    base = (
        work.groupby(["PULocationID", "is_weekend", "pickup_hour"])
        .agg(
            expected_demand=("demand_pickups", "mean"),
            expected_duration=("avg_duration_min", "mean"),
            expected_speed=("avg_speed_mph", "mean"),
        )
        .reset_index()
    )
    work = work.merge(base, on=["PULocationID", "is_weekend", "pickup_hour"], how="left")

    work["demand_ratio"] = work["demand_pickups"] / work["expected_demand"].clip(lower=1.0)
    work["duration_ratio"] = work["avg_duration_min"] / work["expected_duration"].clip(lower=1.0)
    work["demand_diff"] = work["demand_pickups"] - work["expected_demand"]

    feat_cols = [
        "demand_diff",
        "demand_ratio",
        "duration_ratio",
        "avg_speed_mph",
        "precipitation_mm",
        "snowfall_cm",
    ]
    X = work[feat_cols].fillna(0.0).values
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    iso = IsolationForest(
        n_estimators=180,
        contamination=contamination,
        random_state=42,
        n_jobs=-1,
    )
    preds = iso.fit_predict(X_scaled)
    scores = iso.decision_function(X_scaled)

    work["is_anomaly"] = (preds == -1).astype(int)
    work["anomaly_score"] = np.round(scores, 4)

    anomalies = work[work["is_anomaly"] == 1].copy()

    def classify_anomaly(row) -> tuple[str, str, str]:
        if row["duration_ratio"] >= 1.45 and row["avg_duration_min"] >= 20:
            kind = "Travel-Time Spike"
            obs = f"{row['avg_duration_min']:.1f} min"
            exp = f"{row['expected_duration']:.1f} min"
        elif row["demand_diff"] >= 0:
            kind = "Demand Surge"
            obs = f"{int(row['demand_pickups'])} trips/h"
            exp = f"{int(round(row['expected_demand']))} trips/h"
        else:
            kind = "Demand Drop"
            obs = f"{int(row['demand_pickups'])} trips/h"
            exp = f"{int(round(row['expected_demand']))} trips/h"
        return kind, obs, exp

    classified = anomalies.apply(classify_anomaly, axis=1, result_type="expand")
    anomalies["anomaly_type"] = classified[0]
    anomalies["observed_label"] = classified[1]
    anomalies["expected_label"] = classified[2]

    anomalies["severity"] = np.where(
        anomalies["anomaly_score"] <= -0.14,
        "High",
        np.where(anomalies["anomaly_score"] <= -0.07, "Medium", "Low"),
    )

    def build_driver(row) -> str:
        parts = []
        if row["event_flag"] == 1 and row["event_type"] != "none":
            parts.append(f"Special event ({row['event_type']})")
        if float(row["snowfall_cm"]) > 0.05:
            parts.append(f"Snowfall {row['snowfall_cm']:.1f} cm")
        elif float(row["precipitation_mm"]) > 0.2:
            parts.append(f"Precipitation {row['precipitation_mm']:.1f} mm")
        if row["duration_ratio"] >= 1.45:
            parts.append(f"Corridor slowdown ({row['avg_speed_mph']:.1f} mph)")
        if not parts:
            parts.append("Unusual demand cadence deviation vs Jan 2024 zone-hour baseline")
        return "; ".join(parts)

    anomalies["driver"] = anomalies.apply(build_driver, axis=1)

    # Sort strongest anomalies first and assign readable event IDs
    anomalies = anomalies.sort_values("anomaly_score", ascending=True).reset_index(drop=True)
    anomalies["event_id"] = [f"ANM-{1001 + i}" for i in range(len(anomalies))]

    keep_cols = [
        "event_id",
        "pickup_date",
        "pickup_hour",
        "PULocationID",
        "pu_zone",
        "pu_borough",
        "anomaly_type",
        "observed_label",
        "expected_label",
        "anomaly_score",
        "severity",
        "driver",
    ]
    out_df = anomalies[keep_cols].head(250).copy()
    out_df.to_parquet(DATA_PROCESSED_DIR / "detected_anomalies.parquet", index=False)

    joblib.dump({"model": iso, "scaler": scaler, "feature_cols": feat_cols}, MODELS_DIR / "anomaly_isolation_forest.joblib")

    counts = out_df["anomaly_type"].value_counts().to_dict()
    summary = {
        "total_windows_evaluated": int(len(work)),
        "contamination_rate_pct": f"{contamination * 100:.1f}%",
        "total_flagged_anomalies": int(len(anomalies)),
        "stored_top_anomalies": int(len(out_df)),
        "breakdown": counts,
    }
    with open(MODELS_DIR / "anomaly_summary.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    print("[ml-anomaly] Summary:", json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    train_anomaly_detector()
