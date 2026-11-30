"""
Phase 4 — Layer 5 Relational Persistence (PostgreSQL with SQLite Fallback)
Stores structured analytical summaries, ML benchmarks, detected anomalies,
and fleet optimization simulation logs via SQLAlchemy.
"""

import json
from datetime import datetime, timezone

import pandas as pd
from sqlalchemy import Column, DateTime, Float, Integer, String, Text, create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

from backend.config import DATA_PROCESSED_DIR, DB_PATH, MODELS_DIR, POSTGRES_URL, ensure_directories

Base = declarative_base()


class ZoneSummaryRecord(Base):
    __tablename__ = "zone_summary"
    location_id = Column(Integer, primary_key=True)
    zone = Column(String(120), nullable=False)
    borough = Column(String(40), nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    pickups = Column(Integer, nullable=False)
    dropoffs = Column(Integer, nullable=False)
    avg_hourly_demand = Column(Float, nullable=False)
    avg_speed_mph = Column(Float, nullable=False)
    avg_distance_km = Column(Float, nullable=False)
    avg_duration_min = Column(Float, nullable=False)
    avg_fare = Column(Float, nullable=False)
    tip_share_pct = Column(Float, nullable=False)


class ModelBenchmarkRecord(Base):
    __tablename__ = "model_benchmarks"
    id = Column(String(40), primary_key=True)
    model_name = Column(String(100), nullable=False)
    mae = Column(Float, nullable=False)
    rmse = Column(Float, nullable=False)
    r2 = Column(Float, nullable=False)
    latency_ms = Column(Float, nullable=False)
    status = Column(String(60), nullable=False)
    scope = Column(String(120), nullable=False)


class AnomalyEventRecord(Base):
    __tablename__ = "anomaly_events"
    event_id = Column(String(32), primary_key=True)
    pickup_date = Column(String(16), nullable=False)
    pickup_hour = Column(Integer, nullable=False)
    location_id = Column(Integer, nullable=False)
    zone = Column(String(120), nullable=False)
    borough = Column(String(40), nullable=False)
    anomaly_type = Column(String(40), nullable=False)
    observed_label = Column(String(40), nullable=False)
    expected_label = Column(String(40), nullable=False)
    anomaly_score = Column(Float, nullable=False)
    severity = Column(String(16), nullable=False)
    driver = Column(Text, nullable=False)


class FleetSimulationLog(Base):
    __tablename__ = "fleet_simulations"
    id = Column(Integer, primary_key=True, autoincrement=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    borough = Column(String(40), nullable=False)
    time_window = Column(String(32), nullable=False)
    horizon_hours = Column(Integer, nullable=False)
    max_distance_km = Column(Float, nullable=False)
    min_imbalance = Column(Integer, nullable=False)
    reallocated_taxis = Column(Integer, nullable=False)
    imbalance_reduction_pct = Column(Float, nullable=False)
    summary_json = Column(Text, nullable=False)


class KafkaReplayLog(Base):
    __tablename__ = "kafka_replay_logs"
    id = Column(Integer, primary_key=True, autoincrement=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    mode = Column(String(40), nullable=False)
    topics_json = Column(Text, nullable=False)
    records_published = Column(Integer, nullable=False)
    note = Column(Text, nullable=False)


def resolve_database_url() -> tuple[str, str]:
    ensure_directories()
    if POSTGRES_URL:
        return POSTGRES_URL, "postgresql"
    return f"sqlite:///{DB_PATH.as_posix()}", "sqlite"


DATABASE_URL, DB_BACKEND = resolve_database_url()
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DB_BACKEND == "sqlite" else {},
    future=True,
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def init_and_sync_db() -> dict:
    """Create relational tables and sync processed Parquet/JSON artifacts idempotently."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        zone_parquet = DATA_PROCESSED_DIR / "zone_summary.parquet"
        bench_json = MODELS_DIR / "model_benchmarks.json"
        anom_parquet = DATA_PROCESSED_DIR / "detected_anomalies.parquet"

        synced = {}

        if zone_parquet.exists():
            zdf = pd.read_parquet(zone_parquet)
            db.query(ZoneSummaryRecord).delete()
            db.bulk_save_objects(
                [
                    ZoneSummaryRecord(
                        location_id=int(r["LocationID"]),
                        zone=str(r["zone"]),
                        borough=str(r["borough"]),
                        lat=float(r["lat"]),
                        lng=float(r["lng"]),
                        pickups=int(r["pickups"]),
                        dropoffs=int(r["dropoffs"]),
                        avg_hourly_demand=float(r["avg_hourly_demand"]),
                        avg_speed_mph=float(r["avg_speed_mph"]),
                        avg_distance_km=float(r["avg_distance_km"]),
                        avg_duration_min=float(r["avg_duration_min"]),
                        avg_fare=float(r["avg_fare"]),
                        tip_share_pct=float(r["tip_share_pct"]),
                    )
                    for _, r in zdf.iterrows()
                ]
            )
            synced["zone_summary"] = len(zdf)

        if bench_json.exists():
            with open(bench_json, encoding="utf-8") as f:
                bdata = json.load(f)
            db.query(ModelBenchmarkRecord).delete()
            for b in bdata.get("benchmarks", []):
                db.add(
                    ModelBenchmarkRecord(
                        id=str(b["id"]),
                        model_name=str(b["model"]),
                        mae=float(b["mae"]),
                        rmse=float(b["rmse"]),
                        r2=float(b["r2"]),
                        latency_ms=float(b["latency_ms"]),
                        status=str(b["status"]),
                        scope=str(b.get("scope", "NYC Zones")),
                    )
                )
            synced["model_benchmarks"] = len(bdata.get("benchmarks", []))

        if anom_parquet.exists():
            adf = pd.read_parquet(anom_parquet)
            db.query(AnomalyEventRecord).delete()
            db.bulk_save_objects(
                [
                    AnomalyEventRecord(
                        event_id=str(r["event_id"]),
                        pickup_date=str(r["pickup_date"]),
                        pickup_hour=int(r["pickup_hour"]),
                        location_id=int(r["PULocationID"]),
                        zone=str(r["pu_zone"]),
                        borough=str(r["pu_borough"]),
                        anomaly_type=str(r["anomaly_type"]),
                        observed_label=str(r["observed_label"]),
                        expected_label=str(r["expected_label"]),
                        anomaly_score=float(r["anomaly_score"]),
                        severity=str(r["severity"]),
                        driver=str(r["driver"]),
                    )
                    for _, r in adf.iterrows()
                ]
            )
            synced["anomaly_events"] = len(adf)

        db.commit()
        return {"connected": True, "engine": DB_BACKEND, "synced_rows": synced}
    finally:
        db.close()


def get_db_status() -> dict:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        tables = inspect(engine).get_table_names()
        return {
            "connected": True,
            "engine": DB_BACKEND,
            "is_postgres": DB_BACKEND == "postgresql",
            "location": "PostgreSQL" if DB_BACKEND == "postgresql" else str(DB_PATH.name),
            "tables": tables,
        }
    except Exception as exc:
        return {
            "connected": False,
            "engine": DB_BACKEND,
            "is_postgres": False,
            "location": str(DB_PATH.name),
            "error": str(exc),
            "tables": [],
        }
