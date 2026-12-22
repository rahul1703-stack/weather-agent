"""Monthly empirical references from training data only."""
import numpy as np

from features import ZONE

VARIABLES = ["temperature_2m", "wind_speed_10m", "rain", "pressure_msl"]


def monthly_reference(frame):
    """Keep ties for midrank percentiles, including long dry periods."""
    local = frame.index.tz_convert(ZONE)
    training = frame[(local.year >= 2020) & (local.year <= 2023)]
    months = {}
    for month, group in training.groupby(training.index.tz_convert(ZONE).month):
        months[int(month)] = {
            key: np.sort(group[key].dropna().to_numpy(dtype="float32"))
            for key in VARIABLES
        }
    return months


def percentile(reference, value, lower_tail=False):
    if value is None or not np.isfinite(value) or len(reference) < 100:
        return None
    left, right = (np.searchsorted(reference, np.float32(value), side=s) for s in ("left", "right"))
    rank = float((left + right) * 50 / len(reference))
    return 100 - rank if lower_tail else rank


def describe(reference, values):
    results = {}
    for name in VARIABLES:
        rank = percentile(reference[name], values.get(name))
        if rank is None:
            continue
        tail = "low" if name in ("temperature_2m", "pressure_msl") and rank < 50 else "high"
        unusual = 100 - rank if tail == "low" else rank
        level = ("exceptional" if unusual >= 99 else "highly unusual" if unusual >= 95
                 else "unusual" if unusual >= 90 else "typical")
        results[name] = {"percentile": round(rank, 2), "tail": tail, "level": level}
    return results
