"""
Phase 3 — Supply-Demand Analysis & Rule-Based Fleet Repositioning Engine
Compares XGBoost predicted zone demand against historical drop-off turnover
supply proxy (explicitly labeled as estimated supply, not live GPS telemetry),
then ranks nearby donor-to-shortage repositioning moves.
"""

import json
import math

import pandas as pd

from backend.config import DATA_PROCESSED_DIR, MODELS_DIR, ensure_directories

SUPPLY_DISCLAIMER = (
    "Taxi availability is estimated from historical trip drop-off cadence and turnover "
    "intervals, not real-time vehicle GPS telemetry."
)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2.0) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2.0) ** 2
    )
    return r * 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def compute_fleet_recommendations(
    borough: str = "All",
    time_window: str = "pm_peak",
    weather: str = "all",
    horizon_hours: int = 1,
    max_distance_km: float = 6.5,
    min_imbalance: int = 15,
) -> dict:
    hourly = pd.read_parquet(DATA_PROCESSED_DIR / "zone_hourly_demand.parquet")
    zones = pd.read_parquet(DATA_PROCESSED_DIR / "zone_summary.parquet")
    test_preds = pd.read_parquet(DATA_PROCESSED_DIR / "demand_test_predictions.parquet")

    # Select target evaluation slice
    if time_window == "am_peak":
        target_hours = [7, 8, 9, 10]
    elif time_window == "midday":
        target_hours = [11, 12, 13, 14, 15]
    elif time_window == "pm_peak":
        target_hours = [16, 17, 18, 19, 20]
    elif time_window == "late_night":
        target_hours = [21, 22, 23, 0, 1, 2, 3, 4]
    else:
        target_hours = [17, 18, 19]

    pred_slice = test_preds[test_preds["pickup_hour"].isin(target_hours)].copy()
    supply_slice = hourly[hourly["pickup_hour"].isin(target_hours)].copy()

    if weather in ("clear", "rain", "snow"):
        wx_filtered = supply_slice[supply_slice["weather_group"] == weather]
        if not wx_filtered.empty:
            supply_slice = wx_filtered

    pred_agg = (
        pred_slice.groupby("PULocationID")["xgb_pred"]
        .mean()
        .reset_index()
        .rename(columns={"PULocationID": "LocationID", "xgb_pred": "avg_hourly_pred"})
    )
    sup_agg = (
        supply_slice.groupby("PULocationID")["estimated_supply_proxy"]
        .mean()
        .reset_index()
        .rename(columns={"PULocationID": "LocationID", "estimated_supply_proxy": "avg_hourly_supply"})
    )

    merged = (
        zones[["LocationID", "zone", "borough", "lat", "lng", "avg_speed_mph", "pickups"]]
        .merge(pred_agg, on="LocationID", how="left")
        .merge(sup_agg, on="LocationID", how="left")
        .fillna({"avg_hourly_pred": 0.0, "avg_hourly_supply": 0.0})
    )

    if borough and borough != "All":
        merged = merged[merged["borough"] == borough]

    merged = merged[merged["pickups"] >= 500].copy()
    merged["predictedDemand"] = (merged["avg_hourly_pred"] * horizon_hours).round().astype(int)
    merged["estimatedSupply"] = (merged["avg_hourly_supply"] * horizon_hours).round().astype(int)
    merged["imbalance"] = merged["estimatedSupply"] - merged["predictedDemand"]

    merged["status"] = merged["imbalance"].apply(
        lambda x: "Shortage" if x <= -min_imbalance else ("Surplus" if x >= min_imbalance else "Balanced")
    )

    shortages = merged[merged["imbalance"] <= -min_imbalance].sort_values("imbalance").to_dict(orient="records")
    surpluses = merged[merged["imbalance"] >= min_imbalance].sort_values("imbalance", ascending=False).to_dict(orient="records")

    remaining_surplus = {int(s["LocationID"]): int(s["imbalance"]) for s in surpluses}
    recommendations = []

    for target in shortages:
        needed = abs(int(target["imbalance"]))
        best_pair = None
        for donor in surpluses:
            donor_id = int(donor["LocationID"])
            avail = remaining_surplus.get(donor_id, 0)
            if avail < 6:
                continue
            dist_km = haversine_km(
                float(donor["lat"]), float(donor["lng"]), float(target["lat"]), float(target["lng"])
            )
            if dist_km > max_distance_km or dist_km < 0.2:
                continue

            speed_kmh = max(12.0, float(donor.get("avg_speed_mph", 11.0)) * 1.60934)
            est_min = max(4, int(round((dist_km / speed_kmh) * 60.0)))
            dispatch_qty = min(avail, needed, 35)
            score = round((dispatch_qty / (1.0 + dist_km * 0.45)) * (needed / 50.0), 2)

            if best_pair is None or score > best_pair["score"]:
                best_pair = {
                    "id": f"REC-{donor_id}-{int(target['LocationID'])}",
                    "fromId": donor_id,
                    "fromZone": donor["zone"],
                    "fromLat": float(donor["lat"]),
                    "fromLng": float(donor["lng"]),
                    "fromSurplus": int(donor["imbalance"]),
                    "toId": int(target["LocationID"]),
                    "toZone": target["zone"],
                    "toLat": float(target["lat"]),
                    "toLng": float(target["lng"]),
                    "toShortage": int(target["imbalance"]),
                    "recommendedTaxis": int(dispatch_qty),
                    "distanceKm": round(dist_km, 1),
                    "estTravelMin": est_min,
                    "score": score,
                }

        if best_pair is not None:
            recommendations.append(best_pair)
            remaining_surplus[best_pair["fromId"]] -= best_pair["recommendedTaxis"]

    recommendations.sort(key=lambda r: r["score"], reverse=True)

    total_deficit = sum(abs(int(s["imbalance"])) for s in shortages)
    reallocated = sum(int(r["recommendedTaxis"]) for r in recommendations)
    reduction_pct = round((reallocated / total_deficit) * 100.0, 1) if total_deficit > 0 else 0.0

    zone_balances = merged[
        ["LocationID", "zone", "borough", "lat", "lng", "predictedDemand", "estimatedSupply", "imbalance", "status"]
    ].to_dict(orient="records")

    return {
        "supplyDisclaimer": SUPPLY_DISCLAIMER,
        "zoneBalances": zone_balances,
        "recommendations": recommendations,
        "impact": {
            "shortageZonesCount": len(shortages),
            "coveredZonesCount": len(recommendations),
            "reallocatedTaxis": reallocated,
            "imbalanceReductionPct": reduction_pct,
            "meanDistanceKm": round(sum(r["distanceKm"] for r in recommendations) / len(recommendations), 1)
            if recommendations
            else 0.0,
            "meanTravelMin": int(round(sum(r["estTravelMin"] for r in recommendations) / len(recommendations)))
            if recommendations
            else 0,
        },
    }


def evaluate_and_export_default_fleet() -> dict:
    ensure_directories()
    result = compute_fleet_recommendations(
        borough="All",
        time_window="pm_peak",
        weather="all",
        horizon_hours=1,
        max_distance_km=6.5,
        min_imbalance=15,
    )
    pd.DataFrame(result["recommendations"]).to_parquet(
        DATA_PROCESSED_DIR / "fleet_recommendations.parquet", index=False
    )
    pd.DataFrame(result["zoneBalances"]).to_parquet(
        DATA_PROCESSED_DIR / "zone_supply_demand.parquet", index=False
    )
    with open(MODELS_DIR / "fleet_evaluation.json", "w", encoding="utf-8") as f:
        json.dump({"impact": result["impact"], "top_recommendations": result["recommendations"][:10]}, f, indent=2)

    print("[fleet-opt] Evaluation Impact:", json.dumps(result["impact"], indent=2))
    return result["impact"]


if __name__ == "__main__":
    evaluate_and_export_default_fleet()
