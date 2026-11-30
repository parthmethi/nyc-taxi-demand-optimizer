"""
Phase 3 — Corridor Traffic & Travel-Time Estimation Model
Trains a Random Forest / Gradient model over observed NYC corridor travel times
from PySpark aggregations, evaluates MAE and RMSE, and exports model + curves.
"""

import json

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.model_selection import train_test_split

from backend.config import DATA_PROCESSED_DIR, MODELS_DIR, ensure_directories

WEATHER_CODE_MAP = {"clear": 0, "rain": 1, "snow": 2}


def train_traffic_model() -> dict:
    ensure_directories()
    df = pd.read_parquet(DATA_PROCESSED_DIR / "traffic_hourly.parquet")

    df["corridor_idx"] = df["corridor_id"].astype("category").cat.codes
    df["weather_idx"] = df["weather_group"].map(WEATHER_CODE_MAP).fillna(0).astype(int)
    df["hour_sin"] = np.sin(2.0 * np.pi * df["pickup_hour"] / 24.0)
    df["hour_cos"] = np.cos(2.0 * np.pi * df["pickup_hour"] / 24.0)

    feature_cols = ["corridor_idx", "pickup_hour", "hour_sin", "hour_cos", "weather_idx", "free_flow_min", "free_flow_mph"]
    X = df[feature_cols].values
    y = df["observed_min"].values

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=42)

    model = RandomForestRegressor(n_estimators=120, max_depth=10, random_state=42, n_jobs=-1)
    model.fit(X_train, y_train)
    preds = model.predict(X_test)

    mae = round(float(mean_absolute_error(y_test, preds)), 2)
    rmse = round(float(np.sqrt(mean_squared_error(y_test, preds))), 2)

    df["predicted_min"] = np.round(model.predict(X), 1)
    df.to_parquet(DATA_PROCESSED_DIR / "traffic_hourly_scored.parquet", index=False)

    corridor_map = dict(enumerate(df["corridor_id"].astype("category").cat.categories))
    joblib.dump({"model": model, "corridor_map": corridor_map, "feature_cols": feature_cols}, MODELS_DIR / "traffic_model.joblib")

    summary = {
        "records": int(len(df)),
        "corridors": int(df["corridor_id"].nunique()),
        "corridor_mae_min": mae,
        "corridor_rmse_min": rmse,
        "mean_congestion_ratio": round(float(df["congestion_ratio"].mean()), 2),
    }
    with open(MODELS_DIR / "traffic_evaluation.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    print("[ml-traffic] Evaluation:", json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    train_traffic_model()
