import ctypes
import os
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_RAW_DIR = ROOT_DIR / "data" / "raw"
DATA_PROCESSED_DIR = ROOT_DIR / "data" / "processed"
MODELS_DIR = ROOT_DIR / "models"
FRONTEND_DATA_DIR = ROOT_DIR / "frontend" / "public" / "data"
DB_PATH = DATA_PROCESSED_DIR / "mobility.db"

POSTGRES_URL = os.getenv("DATABASE_URL", "")
KAFKA_BOOTSTRAP = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "127.0.0.1:9092")

TAXI_DATA_URL = "https://d37ci6vzurychx.cloudfront.net/trip-data/yellow_tripdata_2024-01.parquet"
WEATHER_API_URL = (
    "https://archive-api.open-meteo.com/v1/archive"
    "?latitude=40.7812&longitude=-73.9665"
    "&start_date=2024-01-01&end_date=2024-01-31"
    "&hourly=temperature_2m,precipitation,rain,snowfall,weather_code,wind_speed_10m"
    "&timezone=America%2FNew_York"
)


def _win_short_path(path_str: str) -> str:
    if os.name != "nt":
        return path_str
    buf = ctypes.create_unicode_buffer(260)
    ctypes.windll.kernel32.GetShortPathNameW(path_str, buf, 260)
    return buf.value or path_str


def configure_spark_env() -> None:
    """Configure Windows-safe Spark, Java, and Python paths before creating SparkSession."""
    import pyspark

    py_exec = _win_short_path(sys.executable)
    os.environ["PYSPARK_PYTHON"] = py_exec
    os.environ["PYSPARK_DRIVER_PYTHON"] = py_exec
    os.environ["SPARK_HOME"] = str(Path(pyspark.__file__).resolve().parent)

    current_java = os.environ.get("JAVA_HOME", "")
    if not current_java or not Path(current_java).exists():
        candidates = [
            r"C:\Program Files\Java\jdk-24",
            r"C:\Program Files\Java\jdk-21",
            r"C:\Program Files\Java\jdk-17",
        ]
        for c in candidates:
            if Path(c).exists():
                os.environ["JAVA_HOME"] = _win_short_path(c)
                break
    elif os.name == "nt":
        os.environ["JAVA_HOME"] = _win_short_path(current_java)


def ensure_directories() -> None:
    for d in (DATA_RAW_DIR, DATA_PROCESSED_DIR, MODELS_DIR):
        d.mkdir(parents=True, exist_ok=True)
