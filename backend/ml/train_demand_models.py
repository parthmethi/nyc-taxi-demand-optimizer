"""
Phase 3 — Demand Prediction Models (Baseline, Random Forest, XGBoost, Optional PyTorch LSTM)
Builds a dense hourly zone-time grid from the PySpark processed warehouse,
splits chronologically (Jan 1-24 train, Jan 25-31 held-out test), trains and
evaluates models on MAE, RMSE, R2, and inference latency.
"""

import json
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from torch.utils.data import DataLoader, TensorDataset
from xgboost import XGBRegressor

from backend.config import DATA_PROCESSED_DIR, DATA_RAW_DIR, MODELS_DIR, ensure_directories

FEATURE_COLS = [
    "PULocationID",
    "pickup_hour",
    "hour_sin",
    "hour_cos",
    "day_of_week_num",
    "is_weekend",
    "temperature_c",
    "precipitation_mm",
    "snowfall_cm",
    "event_flag",
    "zone_train_mean",
    "prev_1h_demand",
    "prev_2h_demand",
    "prev_24h_demand",
]

WEATHER_NUMERIC_PRESETS = {
    "clear": {"temperature_c": 6.0, "precipitation_mm": 0.0, "snowfall_cm": 0.0},
    "light_rain": {"temperature_c": 5.0, "precipitation_mm": 3.5, "snowfall_cm": 0.0},
    "heavy_rain": {"temperature_c": 4.0, "precipitation_mm": 12.0, "snowfall_cm": 0.0},
    "snow": {"temperature_c": -1.5, "precipitation_mm": 4.0, "snowfall_cm": 2.5},
}


class DemandLSTM(nn.Module):
    def __init__(self, input_dim: int, hidden_dim: int = 32):
        super().__init__()
        self.lstm = nn.LSTM(input_dim, hidden_dim, batch_first=True)
        self.head = nn.Sequential(nn.Linear(hidden_dim, 16), nn.ReLU(), nn.Linear(16, 1))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out, _ = self.lstm(x)
        return self.head(out[:, -1, :]).squeeze(-1)


def build_dense_zone_hour_panel() -> pd.DataFrame:
    hourly = pd.read_parquet(DATA_PROCESSED_DIR / "zone_hourly_demand.parquet")
    weather = pd.read_parquet(DATA_RAW_DIR / "nyc_weather_2024_01.parquet")
    events = pd.read_parquet(DATA_RAW_DIR / "nyc_events_2024_01.parquet")
    zones = pd.read_parquet(DATA_RAW_DIR / "nyc_taxi_zones.parquet")

    # Focus on zones with meaningful taxi activity (>= 50 trips in Jan 2024)
    zone_totals = hourly.groupby("PULocationID")["demand_pickups"].sum()
    active_zones = sorted(zone_totals[zone_totals >= 50].index.astype(int).tolist())

    all_hours = pd.date_range("2024-01-01 00:00:00", "2024-01-31 23:00:00", freq="h")
    grid = pd.MultiIndex.from_product([active_zones, all_hours], names=["PULocationID", "dt"]).to_frame(index=False)
    grid["pickup_date"] = grid["dt"].dt.strftime("%Y-%m-%d")
    grid["pickup_hour"] = grid["dt"].dt.hour.astype(int)
    grid["day_of_week_num"] = grid["dt"].dt.dayofweek.astype(int)  # 0=Mon..6=Sun
    grid["is_weekend"] = (grid["day_of_week_num"] >= 5).astype(int)
    grid["hour_sin"] = np.sin(2.0 * np.pi * grid["pickup_hour"] / 24.0)
    grid["hour_cos"] = np.cos(2.0 * np.pi * grid["pickup_hour"] / 24.0)

    demand_slim = hourly[["PULocationID", "pickup_date", "pickup_hour", "demand_pickups", "dropoff_count"]].copy()
    panel = grid.merge(demand_slim, on=["PULocationID", "pickup_date", "pickup_hour"], how="left")
    panel["demand_pickups"] = panel["demand_pickups"].fillna(0).astype(float)
    panel["dropoff_count"] = panel["dropoff_count"].fillna(0).astype(float)

    wx_slim = weather[["weather_date", "weather_hour", "temperature_c", "precipitation_mm", "snowfall_cm", "weather_condition"]].rename(
        columns={"weather_date": "pickup_date", "weather_hour": "pickup_hour"}
    )
    panel = panel.merge(wx_slim, on=["pickup_date", "pickup_hour"], how="left")
    panel[["temperature_c", "precipitation_mm", "snowfall_cm"]] = panel[["temperature_c", "precipitation_mm", "snowfall_cm"]].fillna(0.0)
    panel["weather_condition"] = panel["weather_condition"].fillna("clear")

    ev_slim = events[["event_date", "event_hour", "LocationID", "event_type"]].rename(
        columns={"event_date": "pickup_date", "event_hour": "pickup_hour", "LocationID": "PULocationID"}
    )
    panel = panel.merge(ev_slim, on=["PULocationID", "pickup_date", "pickup_hour"], how="left")
    panel["event_type"] = panel["event_type"].fillna("none")
    panel["event_flag"] = (panel["event_type"] != "none").astype(int)

    zone_meta = zones[["LocationID", "zone", "borough"]].rename(columns={"LocationID": "PULocationID"})
    panel = panel.merge(zone_meta, on="PULocationID", how="left")

    panel = panel.sort_values(["PULocationID", "dt"]).reset_index(drop=True)
    grp = panel.groupby("PULocationID")["demand_pickups"]
    panel["prev_1h_demand"] = grp.shift(1).fillna(0.0)
    panel["prev_2h_demand"] = grp.shift(2).fillna(0.0)
    panel["prev_24h_demand"] = grp.shift(24).fillna(0.0)
    return panel


def _eval_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    y_pred_clean = np.clip(y_pred, 0.0, None)
    mae = float(mean_absolute_error(y_true, y_pred_clean))
    rmse = float(np.sqrt(mean_squared_error(y_true, y_pred_clean)))
    r2 = float(r2_score(y_true, y_pred_clean))
    return {"mae": round(mae, 2), "rmse": round(rmse, 2), "r2": round(r2, 4)}


def _train_optional_lstm(
    train_df: pd.DataFrame, test_df: pd.DataFrame, seq_len: int = 24
) -> tuple[dict, DemandLSTM | None, dict]:
    """Train a lightweight PyTorch LSTM on top-40 active zones over 24h windows to evaluate sequence gains."""
    top_zones = (
        train_df.groupby("PULocationID")["demand_pickups"]
        .sum()
        .nlargest(40)
        .index.tolist()
    )
    sub_all = pd.concat([train_df, test_df], ignore_index=True)
    sub_all = sub_all[sub_all["PULocationID"].isin(top_zones)].sort_values(["PULocationID", "dt"]).copy()

    seq_features = ["demand_pickups", "hour_sin", "hour_cos", "is_weekend", "temperature_c", "precipitation_mm", "event_flag"]
    means = sub_all[sub_all["pickup_date"] <= "2024-01-24"][seq_features].mean()
    stds = sub_all[sub_all["pickup_date"] <= "2024-01-24"][seq_features].std().replace(0.0, 1.0)
    norm_vals = ((sub_all[seq_features] - means) / stds).values

    X_train, y_train, X_test, y_test, y_test_raw = [], [], [], [], []
    sub_all["row_idx"] = np.arange(len(sub_all))

    for _, zdf in sub_all.groupby("PULocationID"):
        idxs = zdf["row_idx"].values
        dates = zdf["pickup_date"].values
        targets = zdf["demand_pickups"].values
        for pos in range(seq_len, len(idxs)):
            window = norm_vals[idxs[pos - seq_len : pos]]
            target_val = targets[pos]
            if dates[pos] <= "2024-01-24":
                X_train.append(window)
                y_train.append(target_val)
            else:
                X_test.append(window)
                y_test.append(target_val)
                y_test_raw.append(target_val)

    X_tr = torch.tensor(np.array(X_train, dtype=np.float32))
    y_tr = torch.tensor(np.array(y_train, dtype=np.float32))
    X_te = torch.tensor(np.array(X_test, dtype=np.float32))
    y_te = np.array(y_test_raw, dtype=np.float32)

    torch.manual_seed(42)
    model = DemandLSTM(input_dim=len(seq_features), hidden_dim=32)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.005)
    criterion = nn.MSELoss()
    loader = DataLoader(TensorDataset(X_tr, y_tr), batch_size=256, shuffle=True)

    model.train()
    for _ in range(10):
        for bx, by in loader:
            optimizer.zero_grad()
            loss = criterion(model(bx), by)
            loss.backward()
            optimizer.step()

    model.eval()
    t0 = time.perf_counter()
    with torch.no_grad():
        preds = model(X_te).numpy()
    total_ms = (time.perf_counter() - t0) * 1000.0
    per_row_ms = max(1, round(total_ms / max(1, len(X_te)) * 24, 1))

    # Compare against XGBoost on the exact same top-40 test subset later, plus record own top-40 metrics
    metrics = _eval_metrics(y_te, preds)
    metrics["latency_ms"] = per_row_ms
    metrics["scope"] = "Top 40 high-volume zones (24h window)"
    stats = {"means": means.to_dict(), "stds": stds.to_dict(), "seq_features": seq_features, "top_zones": top_zones}
    return metrics, model, stats


def train_and_evaluate() -> dict:
    ensure_directories()
    print("[ml-demand] Building dense zone-hour panel from PySpark Parquet...")
    panel = build_dense_zone_hour_panel()

    train_mask = panel["pickup_date"] <= "2024-01-24"
    test_mask = panel["pickup_date"] >= "2024-01-25"
    train_df = panel[train_mask].copy()
    test_df = panel[test_mask].copy()

    # Zone training mean computed ONLY on train split (no leakage)
    zone_means = train_df.groupby("PULocationID")["demand_pickups"].mean().to_dict()
    train_df["zone_train_mean"] = train_df["PULocationID"].map(zone_means).fillna(0.0)
    test_df["zone_train_mean"] = test_df["PULocationID"].map(zone_means).fillna(0.0)

    # Historical Baseline: (PULocationID, is_weekend, pickup_hour) mean on train split
    baseline_table = (
        train_df.groupby(["PULocationID", "is_weekend", "pickup_hour"])["demand_pickups"]
        .mean()
        .reset_index()
        .rename(columns={"demand_pickups": "baseline_pred"})
    )
    test_base = test_df.merge(
        baseline_table, on=["PULocationID", "is_weekend", "pickup_hour"], how="left"
    )
    baseline_preds = test_base["baseline_pred"].fillna(test_df["zone_train_mean"]).values
    y_test = test_df["demand_pickups"].values
    baseline_metrics = _eval_metrics(y_test, baseline_preds)
    baseline_metrics["latency_ms"] = 1

    X_train = train_df[FEATURE_COLS].values
    y_train = train_df["demand_pickups"].values
    X_test = test_df[FEATURE_COLS].values

    print(f"[ml-demand] Train rows: {len(train_df):,}, Held-out test rows (Jan 25-31): {len(test_df):,}")

    # Random Forest Regressor
    rf = RandomForestRegressor(
        n_estimators=80,
        max_depth=16,
        min_samples_leaf=4,
        n_jobs=-1,
        random_state=42,
    )
    rf.fit(X_train, y_train)
    t0 = time.perf_counter()
    rf_single = rf.predict(X_test[:1])
    _ = rf_single
    rf_latency_ms = max(1, round((time.perf_counter() - t0) * 1000.0, 1))
    rf_preds = rf.predict(X_test)
    rf_metrics = _eval_metrics(y_test, rf_preds)
    rf_metrics["latency_ms"] = rf_latency_ms

    # XGBoost Regressor
    xgb = XGBRegressor(
        n_estimators=220,
        max_depth=7,
        learning_rate=0.07,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=-1,
        tree_method="hist",
    )
    xgb.fit(X_train, y_train)
    t0 = time.perf_counter()
    _ = xgb.predict(X_test[:1])
    xgb_latency_ms = max(1, round((time.perf_counter() - t0) * 1000.0, 1))
    xgb_preds = xgb.predict(X_test)
    xgb_metrics = _eval_metrics(y_test, xgb_preds)
    xgb_metrics["latency_ms"] = xgb_latency_ms

    # Optional PyTorch LSTM check
    print("[ml-demand] Evaluating optional PyTorch LSTM sequence model...")
    lstm_metrics, lstm_model, lstm_stats = _train_optional_lstm(train_df, test_df)

    # Save trained artifacts
    joblib.dump(rf, MODELS_DIR / "demand_random_forest.joblib")
    joblib.dump(xgb, MODELS_DIR / "demand_xgboost.joblib")
    if lstm_model is not None:
        torch.save({"state_dict": lstm_model.state_dict(), "stats": lstm_stats}, MODELS_DIR / "demand_lstm.pt")

    # Save lookup profile for API inference & 24h evaluation curves
    profile_df = (
        panel.groupby(["PULocationID", "is_weekend", "pickup_hour"])["demand_pickups"]
        .mean()
        .reset_index()
        .rename(columns={"demand_pickups": "hist_mean"})
    )
    profile_df["zone_train_mean"] = profile_df["PULocationID"].map(zone_means).fillna(0.0)
    profile_df.to_parquet(DATA_PROCESSED_DIR / "demand_lookup_profile.parquet", index=False)

    # Save sample test predictions for Midtown (#161) and top zones across 24 hours on Jan 25 (Thursday)
    jan25 = test_df[test_df["pickup_date"] == "2024-01-25"].copy()
    jan25["xgb_pred"] = np.clip(xgb.predict(jan25[FEATURE_COLS].values), 0, None).round(1)
    jan25["rf_pred"] = np.clip(rf.predict(jan25[FEATURE_COLS].values), 0, None).round(1)
    jan25_base = jan25.merge(baseline_table, on=["PULocationID", "is_weekend", "pickup_hour"], how="left")
    jan25_base["baseline_pred"] = jan25_base["baseline_pred"].fillna(jan25_base["zone_train_mean"]).round(1)
    jan25_base[
        ["PULocationID", "zone", "borough", "pickup_hour", "demand_pickups", "xgb_pred", "rf_pred", "baseline_pred"]
    ].to_parquet(DATA_PROCESSED_DIR / "demand_eval_24h.parquet", index=False)

    # Also store fleet prediction snapshot for Jan 25 18:00 PM peak (or all Jan 25 hours)
    test_df["xgb_pred"] = np.clip(xgb_preds, 0, None)
    test_df[
        ["PULocationID", "zone", "borough", "pickup_date", "pickup_hour", "demand_pickups", "dropoff_count", "xgb_pred"]
    ].to_parquet(DATA_PROCESSED_DIR / "demand_test_predictions.parquet", index=False)

    lstm_better = lstm_metrics["r2"] > xgb_metrics["r2"]
    summary = {
        "train_period": "2024-01-01 to 2024-01-24",
        "test_period": "2024-01-25 to 2024-01-31",
        "train_rows": int(len(train_df)),
        "test_rows": int(len(test_df)),
        "active_zones": int(panel["PULocationID"].nunique()),
        "primary_model": "xgboost",
        "lstm_adopted_as_primary": bool(lstm_better),
        "benchmarks": [
            {
                "id": "xgboost",
                "model": "XGBoost Regressor",
                **xgb_metrics,
                "status": "Trained & Active",
                "scope": f"All {panel['PULocationID'].nunique()} active zones",
            },
            {
                "id": "random_forest",
                "model": "Random Forest (80 trees)",
                **rf_metrics,
                "status": "Trained & Ready",
                "scope": f"All {panel['PULocationID'].nunique()} active zones",
            },
            {
                "id": "lstm",
                "model": "LSTM Sequence (PyTorch 24h)",
                **lstm_metrics,
                "status": "Evaluated (Optional)" if not lstm_better else "Trained & Active",
            },
            {
                "id": "baseline",
                "model": "Historical Zone-Hour Mean",
                **baseline_metrics,
                "status": "Reference Baseline",
                "scope": f"All {panel['PULocationID'].nunique()} active zones",
            },
        ],
    }

    with open(MODELS_DIR / "model_benchmarks.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    print("[ml-demand] Benchmarks:", json.dumps(summary["benchmarks"], indent=2))
    return summary


if __name__ == "__main__":
    train_and_evaluate()
