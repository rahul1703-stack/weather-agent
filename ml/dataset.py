"""Chronological samples and provenance for an explicitly selected split."""
import hashlib
from pathlib import Path

import pandas as pd

from archive import RAW, read
from features import SPLITS, clean_hourly, supervised
from locations import CITIES


def file_digest(path):
    with Path(path).open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def load_site(site, split):
    """Read only needed years, including one preceding day for feature history."""
    first, stop = (int(t[:4]) for t in SPLITS[split])
    frames, digests = [], {}
    for year in range(max(2020, first - 1), stop):
        filename = f"{site}-{year}.json.gz"
        raw = pd.DataFrame(read(site, year))
        if year < first:
            raw = raw[raw.time >= f"{year}-12-31"]
        frames.append(raw)
        digests[filename] = file_digest(RAW / filename)
    frame = clean_hourly(pd.concat(frames, ignore_index=True))
    if frame.empty or frame.index[0] > pd.Timestamp(f"{first-1}-12-31 00:00", tz="UTC") or (
            frame.index[-1] < pd.Timestamp(f"{stop-1}-12-31 18:00", tz="UTC")):
        raise ValueError(f"{site} archive does not span {split}")
    return frame, digests


def samples(site, split):
    frame, digests = load_site(site, split)
    x, y, counts = supervised(frame, *CITIES[site], split)
    if len(x) < counts["eligible"] * .95 or y.nunique() < 2:
        raise ValueError(f"Insufficient usable data for {site} {split}: {counts}")
    return frame, x, y, counts, digests
