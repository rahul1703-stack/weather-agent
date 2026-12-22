"""Offline Phase 3 inference. Only load models trained in this trusted workspace."""
import argparse
import json
from math import asin, cos, radians, sin, sqrt, isfinite
from pathlib import Path

import joblib
import pandas as pd
import sklearn

from anomalies import describe
from archive import ROOT
from dataset import file_digest
from features import FEATURES, LOOKBACK, ZONE, clean_hourly, features, persistence


def distance_km(lat, lon, ref):
    y, x = ref["latitude"], ref["longitude"]
    a = (sin(radians(lat - y) / 2) ** 2
         + cos(radians(y)) * cos(radians(lat)) * sin(radians(lon - x) / 2) ** 2)
    return 12742 * asin(sqrt(min(1, a)))


def prepare_input(raw, latitude, longitude):
    if not all(isfinite(v) for v in (latitude, longitude)) or not (
            6 <= latitude <= 38 and 68 <= longitude <= 98):
        raise ValueError("Coordinates outside the India model envelope")
    if len(raw["time"]) != LOOKBACK:
        raise ValueError(f"Expected exactly {LOOKBACK} hourly rows")
    if any(pd.Timestamp(stamp).tzinfo is None for stamp in raw["time"]):
        raise ValueError("Supply timestamps with UTC offset or Z")
    times = pd.DatetimeIndex(pd.to_datetime(raw["time"], utc=True, format="mixed"))
    if not times.equals(pd.date_range(times[0], periods=LOOKBACK, freq="h")):
        raise ValueError("Expected consecutive hourly timestamps in chronological order")
    frame = clean_hourly(raw)
    if len(frame) != LOOKBACK or frame.isna().any().any():
        raise ValueError("Incomplete or invalid hourly history. Cannot predict.")
    return features(frame, latitude, longitude).tail(1)


class RainModel:
    def __init__(self, version="india-v2"):
        directory = ROOT / "artifacts" / version
        self.meta = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
        if self.meta["features"] != FEATURES or self.meta["sklearn"] != sklearn.__version__:
            raise ValueError("Incompatible model features or scikit-learn version")
        self.models = {}
        for key in ("random_forest", "logistic_regression", "monthly"):
            path = directory / f"{key}.joblib"
            if file_digest(path) != self.meta["artifact_sha256"][path.name]:
                raise ValueError(f"Artifact mismatch: {path.name}")
            self.models[key] = joblib.load(path)

    def predict(self, raw, latitude, longitude):
        x = prepare_input(raw, latitude, longitude)
        timestamp = x.index[0].tz_convert(ZONE)
        distances = {key: distance_km(latitude, longitude, site)
                     for key, site in self.meta["locations"].items()}
        site = min(distances, key=distances.get)
        reference = self.models["monthly"][site][timestamp.month]
        return {
            "version": self.meta["version"], "experimental": True,
            "location": {"latitude": latitude, "longitude": longitude},
            "as_of": timestamp.isoformat(),
            "target_end": (timestamp + pd.Timedelta(hours=6)).isoformat(),
            "target": self.meta["target"],
            "rain_probability": {key: float(self.models[key].predict_proba(x)[0, 1])
                                 for key in ("random_forest", "logistic_regression")},
            "persistence_event": bool(persistence(x).iloc[0]),
            "nearest_training_site": site,
            "distance_km": round(distances[site], 1),
            "validation": "Local performance not established",
            "anomalies": describe(reference, x.iloc[0]) if distances[site] <= 10 else None,
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="JSON with latitude, longitude and 24 rows in hourly columns")
    parser.add_argument("--version", default="india-v2")
    args = parser.parse_args()
    payload = json.loads(args.input.read_text(encoding="utf-8"))
    output = RainModel(args.version).predict(payload["hourly"], payload["latitude"], payload["longitude"])
    print(json.dumps(output, indent=2, allow_nan=False))
