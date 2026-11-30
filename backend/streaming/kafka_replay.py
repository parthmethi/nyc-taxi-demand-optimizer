"""
Phase 4/5 — Layer 2 Apache Kafka Historical Data Replay (Producer + Consumer)
Publishes and consumes historical NYC Yellow Taxi, weather, traffic, and
special-event records across `nyc.taxi.trips`, `nyc.weather.updates`,
`nyc.traffic.segments`, and `nyc.city.events` when a Kafka broker is live,
and honestly reports broker-offline state when :9092 is unreachable.
"""

import json
import socket
from datetime import datetime, timezone

import pandas as pd

from backend.config import DATA_PROCESSED_DIR, DATA_RAW_DIR, KAFKA_BOOTSTRAP
from backend.db.database import KafkaReplayLog, SessionLocal

KAFKA_TOPICS = [
    "nyc.taxi.trips",
    "nyc.weather.updates",
    "nyc.traffic.segments",
    "nyc.city.events",
]


def check_kafka_broker(bootstrap_servers: str = KAFKA_BOOTSTRAP, timeout_sec: float = 0.4) -> dict:
    host_port = bootstrap_servers.split(",")[0].strip()
    host, _, port_str = host_port.partition(":")
    port = int(port_str or 9092)

    try:
        with socket.create_connection((host, port), timeout=timeout_sec):
            return {
                "connected": True,
                "broker": bootstrap_servers,
                "topics": KAFKA_TOPICS,
                "mode": "live-kafka-broker",
            }
    except OSError:
        return {
            "connected": False,
            "broker": bootstrap_servers,
            "topics": KAFKA_TOPICS,
            "mode": "broker-offline-replay-ready",
        }


def replay_historical_batch(batch_size: int = 50, bootstrap_servers: str = KAFKA_BOOTSTRAP) -> dict:
    broker_status = check_kafka_broker(bootstrap_servers)

    taxi_df = pd.read_parquet(DATA_RAW_DIR / "yellow_tripdata_2024-01.parquet").head(batch_size)
    weather_df = pd.read_parquet(DATA_RAW_DIR / "nyc_weather_2024_01.parquet").head(12)
    traffic_df = pd.read_parquet(DATA_PROCESSED_DIR / "traffic_hourly_scored.parquet").head(12)
    events_df = pd.read_parquet(DATA_RAW_DIR / "nyc_events_2024_01.parquet").head(12)

    messages_by_topic = {
        "nyc.taxi.trips": json.loads(
            taxi_df[["tpep_pickup_datetime", "PULocationID", "DOLocationID", "trip_distance", "total_amount"]]
            .assign(tpep_pickup_datetime=lambda d: d["tpep_pickup_datetime"].astype(str))
            .to_json(orient="records")
        ),
        "nyc.weather.updates": weather_df.to_dict(orient="records"),
        "nyc.traffic.segments": traffic_df.to_dict(orient="records"),
        "nyc.city.events": events_df.to_dict(orient="records"),
    }
    total_records = sum(len(v) for v in messages_by_topic.values())

    if broker_status["connected"]:
        from kafka import KafkaProducer

        producer = KafkaProducer(
            bootstrap_servers=bootstrap_servers.split(","),
            value_serializer=lambda v: json.dumps(v).encode("utf-8"),
        )
        try:
            for topic, rows in messages_by_topic.items():
                for row in rows:
                    producer.send(topic, value=row)
            producer.flush(timeout=5)
        finally:
            producer.close()
        mode = "published-to-kafka-broker"
        note = f"Published {total_records} historical events across 4 topics to {bootstrap_servers}."
    else:
        mode = "broker-offline-not-published"
        note = (
            f"Kafka broker at {bootstrap_servers} is not running; "
            f"staged {total_records} sample events locally without claiming live broker delivery."
        )

    db = SessionLocal()
    try:
        log = KafkaReplayLog(
            mode=mode,
            topics_json=json.dumps({k: len(v) for k, v in messages_by_topic.items()}),
            records_published=total_records if broker_status["connected"] else 0,
            note=note,
        )
        db.add(log)
        db.commit()
    finally:
        db.close()

    return {
        "published": broker_status["connected"],
        "mode": mode,
        "broker": bootstrap_servers,
        "staged_or_sent_counts": {k: len(v) for k, v in messages_by_topic.items()},
        "note": note,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def consume_replay_batch(
    topic: str = "nyc.taxi.trips",
    max_records: int = 25,
    bootstrap_servers: str = KAFKA_BOOTSTRAP,
) -> dict:
    """Consume recent replayed messages from Kafka if broker is reachable."""
    broker_status = check_kafka_broker(bootstrap_servers)
    if not broker_status["connected"]:
        return {
            "consumed": False,
            "topic": topic,
            "broker": bootstrap_servers,
            "messages": [],
            "note": f"Kafka consumer inactive because broker {bootstrap_servers} is not running.",
        }

    from kafka import KafkaConsumer

    consumer = KafkaConsumer(
        topic,
        bootstrap_servers=bootstrap_servers.split(","),
        auto_offset_reset="earliest",
        enable_auto_commit=False,
        consumer_timeout_ms=1500,
        value_deserializer=lambda b: json.loads(b.decode("utf-8")),
    )
    records = []
    try:
        for msg in consumer:
            records.append(msg.value)
            if len(records) >= max_records:
                break
    finally:
        consumer.close()

    return {
        "consumed": True,
        "topic": topic,
        "broker": bootstrap_servers,
        "count": len(records),
        "messages": records,
    }


if __name__ == "__main__":
    print(json.dumps(replay_historical_batch(), indent=2))
