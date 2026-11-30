"""
Phase 2 — Layer 3 Big Data Processing & Spatial Analytics Pipeline (PySpark)
Processes raw NYC Yellow Taxi trip records joined with Taxi Zones, Weather,
Traffic Baselines, and Special Events into clean analytical Parquet datasets.
"""

import json
import time
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import functions as F
from pyspark.sql.window import Window

from backend.config import (
    DATA_PROCESSED_DIR,
    DATA_RAW_DIR,
    configure_spark_env,
    ensure_directories,
)


def create_spark_session(app_name: str = "NYCUrbanMobilityPipeline") -> SparkSession:
    configure_spark_env()
    spark = (
        SparkSession.builder.appName(app_name)
        .master("local[*]")
        .config("spark.driver.host", "127.0.0.1")
        .config("spark.driver.memory", "4g")
        .config("spark.sql.shuffle.partitions", "16")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )
    spark.sparkContext.setLogLevel("WARN")
    return spark


def save_parquet_safe(df: DataFrame, output_path: Path) -> int:
    """
    Save aggregated Spark DataFrame to Parquet.
    Uses PyArrow via toPandas() for Windows portability when winutils.exe is absent,
    while preserving full PySpark execution for all distributed joins and aggregations.
    """
    pdf = df.toPandas()
    table = pa.Table.from_pandas(pdf, preserve_index=False)
    pq.write_table(table, output_path, compression="snappy")
    return len(pdf)


def run_pipeline() -> dict:
    ensure_directories()
    started = time.perf_counter()

    taxi_path = DATA_RAW_DIR / "yellow_tripdata_2024-01.parquet"
    zones_path = DATA_RAW_DIR / "nyc_taxi_zones.parquet"
    weather_path = DATA_RAW_DIR / "nyc_weather_2024_01.parquet"
    events_path = DATA_RAW_DIR / "nyc_events_2024_01.parquet"
    traffic_path = DATA_RAW_DIR / "nyc_traffic_baselines.parquet"

    for required in (taxi_path, zones_path, weather_path, events_path, traffic_path):
        if not required.exists():
            raise FileNotFoundError(
                f"Required dataset missing: {required}. Run backend.ingestion.collect_datasets first."
            )

    spark = create_spark_session()
    try:
        raw_df = spark.read.parquet(str(taxi_path))
        raw_count = raw_df.count()
        print(f"[spark] Loaded raw taxi trips: {raw_count:,}")

        zones_df = spark.read.parquet(str(zones_path))
        weather_df = spark.read.parquet(str(weather_path))
        events_df = spark.read.parquet(str(events_path))
        traffic_df = spark.read.parquet(str(traffic_path))

        # 1. Cleaning & feature derivation
        with_dur = raw_df.withColumn(
            "trip_duration_min",
            (F.unix_timestamp("tpep_dropoff_datetime") - F.unix_timestamp("tpep_pickup_datetime")) / 60.0,
        )

        valid_df = (
            with_dur.filter(
                F.col("tpep_pickup_datetime").isNotNull()
                & F.col("tpep_dropoff_datetime").isNotNull()
                & F.col("PULocationID").isNotNull()
                & F.col("DOLocationID").isNotNull()
                & (F.col("tpep_pickup_datetime") >= F.lit("2024-01-01 00:00:00"))
                & (F.col("tpep_pickup_datetime") < F.lit("2024-02-01 00:00:00"))
                & (F.col("PULocationID").between(1, 263))
                & (F.col("DOLocationID").between(1, 263))
                & (F.col("passenger_count").between(1, 8))
                & (F.col("trip_distance") > 0.1)
                & (F.col("trip_distance") <= 120.0)
                & (F.col("fare_amount") >= 2.5)
                & (F.col("fare_amount") <= 500.0)
                & (F.col("total_amount") > 0.0)
                & (F.col("trip_duration_min") >= 1.0)
                & (F.col("trip_duration_min") <= 180.0)
            )
            .withColumn(
                "avg_speed_mph",
                F.col("trip_distance") / (F.col("trip_duration_min") / 60.0),
            )
            .filter((F.col("avg_speed_mph") >= 1.0) & (F.col("avg_speed_mph") <= 75.0))
        )
        valid_count = valid_df.count()

        dedup_df = valid_df.dropDuplicates(
            [
                "VendorID",
                "tpep_pickup_datetime",
                "tpep_dropoff_datetime",
                "PULocationID",
                "DOLocationID",
                "total_amount",
            ]
        )
        cleaned_count = dedup_df.count()
        duplicates_removed = valid_count - cleaned_count
        print(
            f"[spark] Cleaned trips: {cleaned_count:,} "
            f"(filtered {raw_count - valid_count:,} invalid, removed {duplicates_removed:,} duplicates)"
        )

        # 2. Temporal & spatial enrichment
        enriched_df = (
            dedup_df.withColumn("pickup_date", F.date_format("tpep_pickup_datetime", "yyyy-MM-dd"))
            .withColumn("pickup_hour", F.hour("tpep_pickup_datetime"))
            .withColumn("dropoff_date", F.date_format("tpep_dropoff_datetime", "yyyy-MM-dd"))
            .withColumn("dropoff_hour", F.hour("tpep_dropoff_datetime"))
            .withColumn("day_of_week_spark", F.dayofweek("tpep_pickup_datetime"))  # 1=Sun .. 7=Sat
            .withColumn("day_name", F.date_format("tpep_pickup_datetime", "EEEE"))
            .withColumn("is_weekend", F.when(F.col("day_of_week_spark").isin(1, 7), 1).otherwise(0))
            .withColumn(
                "time_window",
                F.when(F.col("pickup_hour").between(7, 10), "am_peak")
                .when(F.col("pickup_hour").between(11, 15), "midday")
                .when(F.col("pickup_hour").between(16, 20), "pm_peak")
                .otherwise("late_night"),
            )
            .withColumn("trip_distance_km", F.col("trip_distance") * 1.60934)
            .withColumn(
                "tip_share_pct",
                F.when(F.col("fare_amount") > 0, (F.col("tip_amount") / F.col("fare_amount")) * 100.0).otherwise(0.0),
            )
        )

        pu_zones = zones_df.select(
            F.col("LocationID").alias("pu_loc_id"),
            F.col("zone").alias("pu_zone"),
            F.col("borough").alias("pu_borough"),
            F.col("centroid_lat").alias("pu_lat"),
            F.col("centroid_lng").alias("pu_lng"),
        )
        do_zones = zones_df.select(
            F.col("LocationID").alias("do_loc_id"),
            F.col("zone").alias("do_zone"),
            F.col("borough").alias("do_borough"),
        )

        enriched_df = (
            enriched_df.join(F.broadcast(pu_zones), enriched_df.PULocationID == pu_zones.pu_loc_id, "left")
            .join(F.broadcast(do_zones), enriched_df.DOLocationID == do_zones.do_loc_id, "left")
            .join(
                F.broadcast(
                    weather_df.select(
                        "weather_date",
                        "weather_hour",
                        "temperature_c",
                        "precipitation_mm",
                        "snowfall_cm",
                        "wind_speed_kmh",
                        "weather_condition",
                        "weather_group",
                    )
                ),
                (enriched_df.pickup_date == weather_df.weather_date)
                & (enriched_df.pickup_hour == weather_df.weather_hour),
                "left",
            )
            .join(
                F.broadcast(
                    events_df.select(
                        "event_date",
                        "event_hour",
                        F.col("LocationID").alias("ev_loc_id"),
                        "event_type",
                        "event_name",
                    )
                ),
                (enriched_df.pickup_date == F.col("event_date"))
                & (enriched_df.pickup_hour == F.col("event_hour"))
                & (enriched_df.PULocationID == F.col("ev_loc_id")),
                "left",
            )
            .fillna({"weather_condition": "clear", "weather_group": "clear", "event_type": "none", "event_name": "none"})
            .withColumn("event_flag", F.when(F.col("event_type") != "none", 1).otherwise(0))
        )

        enriched_df.cache()

        # 3. Aggregation A: Zone-Date-Hour Demand & Estimated Supply Proxy (for ML & Fleet)
        pickups_hourly = enriched_df.groupBy(
            "PULocationID",
            "pu_zone",
            "pu_borough",
            "pu_lat",
            "pu_lng",
            "pickup_date",
            "pickup_hour",
            "day_of_week_spark",
            "day_name",
            "is_weekend",
            "time_window",
            "weather_condition",
            "weather_group",
            "event_flag",
            "event_type",
        ).agg(
            F.count("*").alias("demand_pickups"),
            F.round(F.avg("temperature_c"), 2).alias("temperature_c"),
            F.round(F.avg("precipitation_mm"), 2).alias("precipitation_mm"),
            F.round(F.avg("snowfall_cm"), 2).alias("snowfall_cm"),
            F.round(F.avg("trip_distance_km"), 2).alias("avg_distance_km"),
            F.round(F.avg("trip_duration_min"), 2).alias("avg_duration_min"),
            F.round(F.avg("avg_speed_mph"), 2).alias("avg_speed_mph"),
            F.round(F.avg("fare_amount"), 2).alias("avg_fare"),
            F.round(F.avg("tip_share_pct"), 2).alias("avg_tip_pct"),
            F.round(F.sum("total_amount"), 2).alias("total_revenue"),
        )

        dropoffs_hourly = (
            enriched_df.filter(F.col("dropoff_date").between("2024-01-01", "2024-01-31"))
            .groupBy(
                F.col("DOLocationID").alias("zone_id"),
                F.col("dropoff_date").alias("d_date"),
                F.col("dropoff_hour").alias("d_hour"),
            )
            .agg(F.count("*").alias("dropoff_count"))
        )

        zone_hourly_df = (
            pickups_hourly.join(
                dropoffs_hourly,
                (pickups_hourly.PULocationID == dropoffs_hourly.zone_id)
                & (pickups_hourly.pickup_date == dropoffs_hourly.d_date)
                & (pickups_hourly.pickup_hour == dropoffs_hourly.d_hour),
                "left",
            )
            .drop("zone_id", "d_date", "d_hour")
            .fillna({"dropoff_count": 0})
        )

        # Rolling estimated supply proxy from drop-offs & recent zone turnover (clearly tagged as proxy)
        w_zone = Window.partitionBy("PULocationID").orderBy("pickup_date", "pickup_hour")
        zone_hourly_df = (
            zone_hourly_df.withColumn("prev_1h_demand", F.lag("demand_pickups", 1).over(w_zone))
            .withColumn("prev_2h_demand", F.lag("demand_pickups", 2).over(w_zone))
            .withColumn("prev_24h_demand", F.lag("demand_pickups", 24).over(w_zone))
            .withColumn("prev_1h_dropoffs", F.lag("dropoff_count", 1).over(w_zone))
            .fillna({"prev_1h_demand": 0, "prev_2h_demand": 0, "prev_24h_demand": 0, "prev_1h_dropoffs": 0})
            .withColumn(
                "estimated_supply_proxy",
                F.round(0.65 * F.col("dropoff_count") + 0.35 * F.col("prev_1h_dropoffs")).cast("int"),
            )
        )
        hourly_rows = save_parquet_safe(zone_hourly_df, DATA_PROCESSED_DIR / "zone_hourly_demand.parquet")

        # 4. Aggregation B: Zone Overall Summary across 263 TLC Zones
        pu_zone_agg = enriched_df.groupBy(
            F.col("PULocationID").alias("LocationID"),
            F.col("pu_zone").alias("zone"),
            F.col("pu_borough").alias("borough"),
            F.col("pu_lat").alias("lat"),
            F.col("pu_lng").alias("lng"),
        ).agg(
            F.count("*").alias("pickups"),
            F.round(F.avg("avg_speed_mph"), 1).alias("avg_speed_mph"),
            F.round(F.avg("trip_distance_km"), 2).alias("avg_distance_km"),
            F.round(F.avg("trip_duration_min"), 1).alias("avg_duration_min"),
            F.round(F.avg("fare_amount"), 2).alias("avg_fare"),
            F.round(F.avg("tip_share_pct"), 1).alias("tip_share_pct"),
            F.round(F.sum("total_amount"), 2).alias("total_revenue"),
        )
        do_zone_agg = enriched_df.groupBy(F.col("DOLocationID").alias("do_id")).agg(F.count("*").alias("dropoffs"))

        zone_summary_df = (
            zones_df.select(
                "LocationID",
                F.col("zone").alias("base_zone"),
                F.col("borough").alias("base_borough"),
                "centroid_lat",
                "centroid_lng",
            )
            .join(pu_zone_agg, on="LocationID", how="left")
            .join(do_zone_agg, F.col("LocationID") == do_zone_agg.do_id, how="left")
            .select(
                "LocationID",
                F.coalesce("zone", "base_zone").alias("zone"),
                F.coalesce("borough", "base_borough").alias("borough"),
                F.coalesce("lat", "centroid_lat").alias("lat"),
                F.coalesce("lng", "centroid_lng").alias("lng"),
                F.coalesce("pickups", F.lit(0)).alias("pickups"),
                F.coalesce("dropoffs", F.lit(0)).alias("dropoffs"),
                F.round(F.coalesce("pickups", F.lit(0)) / F.lit(744.0), 1).alias("avg_hourly_demand"),
                F.coalesce("avg_speed_mph", F.lit(14.0)).alias("avg_speed_mph"),
                F.coalesce("avg_distance_km", F.lit(3.0)).alias("avg_distance_km"),
                F.coalesce("avg_duration_min", F.lit(14.0)).alias("avg_duration_min"),
                F.coalesce("avg_fare", F.lit(16.0)).alias("avg_fare"),
                F.coalesce("tip_share_pct", F.lit(15.0)).alias("tip_share_pct"),
                F.coalesce("total_revenue", F.lit(0.0)).alias("total_revenue"),
            )
            .orderBy(F.desc("pickups"))
        )
        zone_summary_rows = save_parquet_safe(zone_summary_df, DATA_PROCESSED_DIR / "zone_summary.parquet")

        # 5. Aggregation C: 24-Hour Weekday vs Weekend Profile
        hourly_profile_df = (
            enriched_df.groupBy("pickup_hour", "is_weekend", "pu_borough")
            .agg(
                F.count("*").alias("trips"),
                F.round(F.avg("avg_speed_mph"), 1).alias("avg_speed_mph"),
                F.round(F.avg("trip_duration_min"), 1).alias("avg_duration_min"),
            )
            .orderBy("pu_borough", "is_weekend", "pickup_hour")
        )
        hourly_profile_rows = save_parquet_safe(hourly_profile_df, DATA_PROCESSED_DIR / "hourly_profile.parquet")

        # 6. Aggregation D: Borough Summary
        pu_b = enriched_df.groupBy(F.col("pu_borough").alias("borough")).agg(
            F.count("*").alias("pickups"),
            F.round(F.avg("trip_distance_km"), 2).alias("avg_distance_km"),
            F.round(F.avg("trip_duration_min"), 1).alias("avg_duration_min"),
            F.round(F.avg("fare_amount"), 2).alias("avg_fare"),
            F.round(F.sum("total_amount"), 2).alias("total_revenue"),
        )
        do_b = enriched_df.groupBy(F.col("do_borough").alias("borough")).agg(F.count("*").alias("dropoffs"))
        borough_df = pu_b.join(do_b, on="borough", how="outer").fillna(0).orderBy(F.desc("pickups"))
        borough_rows = save_parquet_safe(borough_df, DATA_PROCESSED_DIR / "borough_summary.parquet")

        # 7. Aggregation E: Top 100 Popular Origin-Destination Corridors
        od_df = (
            enriched_df.filter(F.col("PULocationID") != F.col("DOLocationID"))
            .groupBy("PULocationID", "pu_zone", "pu_borough", "DOLocationID", "do_zone", "do_borough")
            .agg(
                F.count("*").alias("trips"),
                F.round(F.avg("trip_duration_min"), 1).alias("avg_min"),
                F.round(F.avg("trip_distance_km"), 1).alias("avg_km"),
                F.round(F.avg("fare_amount"), 2).alias("avg_fare"),
                F.round(F.avg("avg_speed_mph"), 1).alias("avg_speed_mph"),
            )
            .orderBy(F.desc("trips"))
            .limit(100)
        )
        od_rows = save_parquet_safe(od_df, DATA_PROCESSED_DIR / "od_corridors.parquet")

        # 8. Aggregation F: Corridor Traffic Hourly Comparison against Free-Flow Baselines
        traffic_hourly_df = (
            enriched_df.join(
                F.broadcast(traffic_df),
                (enriched_df.PULocationID == traffic_df.PULocationID)
                & (enriched_df.DOLocationID == traffic_df.DOLocationID),
                "inner",
            )
            .groupBy("corridor_id", "corridor_name", "pickup_hour", "weather_group", "free_flow_min", "free_flow_mph")
            .agg(
                F.count("*").alias("observed_trips"),
                F.round(F.avg("trip_duration_min"), 1).alias("observed_min"),
                F.round(F.avg("avg_speed_mph"), 1).alias("observed_mph"),
            )
            .withColumn(
                "congestion_ratio",
                F.round(F.col("observed_min") / F.col("free_flow_min"), 2),
            )
            .orderBy("corridor_id", "weather_group", "pickup_hour")
        )
        traffic_rows = save_parquet_safe(traffic_hourly_df, DATA_PROCESSED_DIR / "traffic_hourly.parquet")

        enriched_df.unpersist()

        elapsed_sec = round(time.perf_counter() - started, 2)
        audit = {
            "pipeline": "PySpark Phase 2 Spatial & Mobility Aggregation",
            "spark_version": spark.version,
            "elapsed_seconds": elapsed_sec,
            "raw_records": raw_count,
            "valid_records_after_rules": valid_count,
            "cleaned_deduplicated_records": cleaned_count,
            "invalid_filtered": raw_count - valid_count,
            "duplicates_removed": duplicates_removed,
            "retention_pct": round((cleaned_count / raw_count) * 100.0, 2) if raw_count else 0.0,
            "outputs": {
                "zone_hourly_demand.parquet": hourly_rows,
                "zone_summary.parquet": zone_summary_rows,
                "hourly_profile.parquet": hourly_profile_rows,
                "borough_summary.parquet": borough_rows,
                "od_corridors.parquet": od_rows,
                "traffic_hourly.parquet": traffic_rows,
            },
        }

        audit_path = DATA_PROCESSED_DIR / "pipeline_audit.json"
        with open(audit_path, "w", encoding="utf-8") as f:
            json.dump(audit, f, indent=2)

        print(f"[spark] Pipeline complete in {elapsed_sec}s. Audit written to {audit_path}")
        return audit
    finally:
        spark.stop()


if __name__ == "__main__":
    result = run_pipeline()
    print(json.dumps(result, indent=2))
