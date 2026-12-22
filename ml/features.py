"""Causal hourly features. All source timestamps must denote UTC instants."""
import numpy as np
import pandas as pd

from archive import FIELDS

ZONE = "Asia/Kolkata"
SPLITS = {
    "train": ("2020-01-01", "2024-01-01"),
    "validation": ("2024-01-01", "2025-01-01"),
    "test": ("2025-01-01", "2026-01-01"),
}
LOOKBACK = 24
HORIZON = 6
TARGET_MM = 1.0
FEATURES = [
    *FIELDS, "pressure_change_3h", "temperature_change_3h", "rain_6h", "rain_24h",
    "hour_sin", "hour_cos", "season_sin", "season_cos", "latitude", "longitude",
]
BOUNDS = {
    "temperature_2m": (-90, 65),
    "relative_humidity_2m": (0, 100),
    "pressure_msl": (800, 1100),
    "wind_speed_10m": (0, 450),
    "rain": (0, 500),
}


def clean_hourly(raw):
    """Reindex gaps before shifts and windows. Never interpolate future measurements."""
    frame = pd.DataFrame(raw)
    times = pd.to_datetime(frame.pop("time"), utc=True, errors="raise", format="mixed")
    if (
        times.isna().any()
        or (times != times.dt.floor("min")).any()
        or not times.dt.minute.isin([0, 30]).all()
        or times.dt.minute.nunique() != 1
    ):
        raise ValueError("Expected consistent hourly UTC instants")
    frame.index = pd.DatetimeIndex(times)
    frame = frame[list(FIELDS)].apply(pd.to_numeric, errors="coerce")
    if frame.index.has_duplicates:
        by_time = frame.groupby(level=0)
        frame = by_time.first().mask(by_time.nunique() > 1)
    frame = frame.sort_index().asfreq("h")
    for column, (low, high) in BOUNDS.items():
        frame[column] = frame[column].where(frame[column].between(low, high))
    return frame


def features(frame, latitude, longitude):
    x = frame.copy()
    x["pressure_change_3h"] = x.pressure_msl.diff(3)
    x["temperature_change_3h"] = x.temperature_2m.diff(3)
    x["rain_6h"] = x.rain.rolling(6).sum().round(4)
    x["rain_24h"] = x.rain.rolling(24).sum().round(4)
    local = frame.index.tz_convert(ZONE)
    hour = (local.hour + local.minute / 60) * (2 * np.pi / 24)
    season = (local.dayofyear - 1) * (2 * np.pi) / np.where(local.is_leap_year, 366, 365)
    x["hour_sin"], x["hour_cos"] = np.sin(hour), np.cos(hour)
    x["season_sin"], x["season_cos"] = np.sin(season), np.cos(season)
    x["latitude"], x["longitude"] = latitude, longitude
    return x[FEATURES].astype("float32")


def persistence(x):
    """Repeat the previous six-hour event. Missing history means no baseline."""
    rain = x["rain_6h"]
    return (rain >= TARGET_MM).astype("float32").where(rain.notna())


def supervised(frame, latitude, longitude, split):
    start, stop = [pd.Timestamp(t, tz=ZONE) for t in SPLITS[split]]
    # At time t the label covers t+1,...,t+6, excluding rain at t.
    future = frame.rain.rolling(HORIZON).sum().shift(-HORIZON).round(4)
    inside = (frame.index >= start) & (frame.index + pd.Timedelta(hours=HORIZON) < stop)
    # Drop missing labels and empty or very sparse issue hours. Residual feature
    # gaps are imputed by the fitted pipeline, using training medians only.
    enough = frame.notna().sum(axis=1) >= 3
    keep = inside & enough & future.notna()
    x = features(frame, latitude, longitude).loc[keep]
    y = (future.loc[keep] >= TARGET_MM).astype("int8")
    return x, y, {
        "eligible": int(inside.sum()), "retained": len(x),
        "missing_target": int((inside & future.isna()).sum()),
        "sparse_input": int((inside & ~enough & future.notna()).sum()),
        "imputed_rows": int(x.isna().any(axis=1).sum()),
    }
