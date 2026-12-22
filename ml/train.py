"""Fit only the 2020–2023 split. No access to validation or test years."""
import argparse
import json
from pathlib import Path
import platform
import re
import shutil
import uuid

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

from anomalies import monthly_reference
from archive import ROOT
from dataset import samples, file_digest
from features import FEATURES, SPLITS, HORIZON, TARGET_MM, ZONE, persistence
from locations import SITES

SEED = 1729
ARTIFACTS = ROOT / "artifacts"


def estimators(jobs=2):
    return {
        "random_forest": make_pipeline(
            SimpleImputer(strategy="median", add_indicator=True),
            RandomForestClassifier(n_estimators=80, max_depth=14, min_samples_leaf=18,
                                   max_samples=0.15, random_state=SEED, n_jobs=jobs),
        ),
        "logistic_regression": make_pipeline(
            SimpleImputer(strategy="median", add_indicator=True),
            StandardScaler(),
            LogisticRegression(max_iter=500, random_state=SEED),
        ),
    }


def fit_version(version, jobs):
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]*", version):
        raise ValueError("Choose a simple model version name")
    target = ARTIFACTS / version
    if target.exists():
        raise FileExistsError(f"Refusing to overwrite {target}. Choose a new version.")
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    rows, labels, references = [], [], {}
    manifest = {
        "version": version, "seed": SEED, "features": FEATURES, "timezone": ZONE,
        "source": "Open-Meteo Historical Weather API / ECMWF ERA5",
        "target": {"next_hours": HORIZON, "rain_mm_at_least": TARGET_MM},
        "persistence": "Previous 6-hour total rain >= 1 mm, missing if incomplete",
        "splits_end_exclusive": SPLITS, "fit_split": "train",
        "python": platform.python_version(), "sklearn": sklearn.__version__,
        "numpy": np.__version__, "pandas": pd.__version__, "joblib": joblib.__version__,
        "locations": {}, "input_sha256": {}, "artifact_sha256": {},
    }
    for site, (region, lat, lon) in SITES.items():
        frame, x, y, counts, digests = samples(site, "train")
        manifest["locations"][site] = {
            "region": region, "latitude": lat, "longitude": lon,
            "first_utc": x.index.min().isoformat(), "last_utc": x.index.max().isoformat(),
            "persistence_available": int(persistence(x).notna().sum()), **counts,
        }
        manifest["input_sha256"].update(digests)
        references[site] = monthly_reference(frame)
        if len(references[site]) != 12:
            raise ValueError(f"Incomplete reference months for {site}")
        rows.append(x)
        labels.append(y)
        print(f"{site}: {len(x):,} training rows", flush=True)
    x_train = pd.concat(rows, ignore_index=True)
    y_train = pd.concat(labels, ignore_index=True)
    del rows, labels
    manifest["training_rows"] = len(y_train)
    print(f"Training on {len(y_train):,} examples", flush=True)
    staging = ARTIFACTS / f".staging-{version}-{uuid.uuid4().hex[:8]}"
    staging.mkdir(parents=True, exist_ok=False)
    try:
        joblib.dump(references, staging / "monthly.joblib", compress=3)
        del references
        for name, model in estimators(jobs).items():
            print(f"Fitting {name}", flush=True)
            with threadpool_limits(limits=1, user_api="blas"):
                model.fit(x_train, y_train)
            path = staging / f"{name}.joblib"
            joblib.dump(model, path, compress=3)
            probe = x_train.iloc[::max(1, len(x_train) // 100)]
            restored = joblib.load(path)
            probabilities = restored.predict_proba(probe)[:, 1]
            np.testing.assert_allclose(probabilities, model.predict_proba(probe)[:, 1])
            if not np.all((probabilities >= 0) & (probabilities <= 1)):
                raise ValueError("Invalid probabilities")
            manifest[name] = model[-1].get_params()
            del restored
        for path in staging.glob("*.joblib"):
            manifest["artifact_sha256"][path.name] = file_digest(path)
        (staging / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        staging.replace(target)
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        raise
    print(f"Saved {target}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--version", default="india-v2")
    parser.add_argument("--jobs", type=int, choices=range(1, 9), default=2)
    args = parser.parse_args()
    fit_version(args.version, args.jobs)
