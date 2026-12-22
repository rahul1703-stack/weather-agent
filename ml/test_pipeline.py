"""Run with python -m unittest discover -s ml. No network or model files required."""
import json
from pathlib import Path
import shutil
import unittest
import uuid

import joblib
import numpy as np
import pandas as pd
import sklearn

from anomalies import monthly_reference, percentile, describe, VARIABLES
from archive import FIELDS
from dataset import file_digest
from features import FEATURES, SPLITS, clean_hourly, features, persistence, supervised, ZONE
from locations import SITES
from predict import RainModel, prepare_input, distance_km
from train import estimators


def measurements(start="2023-06-01", n=72):
    times = pd.date_range(start, periods=n, freq="h", tz="UTC")
    return pd.DataFrame({
        "time": times, "temperature_2m": 25., "relative_humidity_2m": 70.,
        "pressure_msl": 1010., "wind_speed_10m": 10., "rain": 0.,
    })


class PipelineTests(unittest.TestCase):
    def test_registry(self):
        self.assertEqual(len(SITES), 36)
        self.assertEqual(len(set(region for region, *_ in SITES.values())), 36)
        self.assertEqual(len(set(tuple(coords) for _, *coords in SITES.values())), 36)
        self.assertIn("udhagamandalam", SITES)

    def test_future_only_label_and_exact_threshold(self):
        frame = clean_hourly(measurements())
        frame.iloc[30:36, -1] = [.1, .2, .3, .1, .2, .1]
        x, y, _ = supervised(frame, 20, 78, "train")
        self.assertEqual(y.iloc[28], 0)
        self.assertEqual(y.iloc[29], 1)
        self.assertEqual(y.iloc[30], 0)
        self.assertEqual(x.iloc[29].rain_6h, 0)
        self.assertEqual(persistence(x).iloc[35], 1)
        self.assertTrue(np.isnan(persistence(x).iloc[1]))

    def test_features_cannot_see_future_measurements(self):
        frame = clean_hourly(measurements())
        original = features(frame, 20, 78)
        frame.iloc[32:] = 42
        changed = features(frame, 20, 78)
        pd.testing.assert_frame_equal(original.iloc[:32], changed.iloc[:32])

    def test_gaps_are_unknown_not_dry(self):
        frame = clean_hourly(measurements("2023-12-28T19:00Z").drop(index=30))
        x, y, counts = supervised(frame, 20, 78, "train")
        self.assertEqual(counts["missing_target"], 6)
        self.assertEqual(counts["sparse_input"], 1)
        self.assertNotIn(frame.index[29], y.index)
        self.assertTrue(pd.isna(x.loc[frame.index[31], "rain_6h"]))

    def test_bad_values_and_conflicts(self):
        raw = measurements()
        conflict = raw.iloc[[9]].copy()
        conflict["rain"] = 9
        raw.loc[6, "rain"] = -2
        raw.loc[4, "relative_humidity_2m"] = 170
        result = clean_hourly(pd.concat([raw, conflict]))
        self.assertEqual(len(result), 72)
        self.assertTrue(pd.isna(result.iloc[4].relative_humidity_2m))
        self.assertTrue(pd.isna(result.iloc[6].rain))
        self.assertTrue(pd.isna(result.iloc[9].rain))
        self.assertEqual(result.iloc[9].temperature_2m, 25)

    def test_split_purges_future_window_at_local_boundary(self):
        for split, (_, end) in SPLITS.items():
            boundary = pd.Timestamp(end, tz=ZONE).tz_convert("UTC")
            frame = clean_hourly(measurements(boundary.ceil("h") - pd.Timedelta(hours=36)))
            x, _, _ = supervised(frame, 20, 78, split)
            self.assertEqual(len(x), 30)
            self.assertTrue((x.index + pd.Timedelta(hours=6) < boundary).all())

    def test_percentiles_ignore_held_out_years_and_treat_ties_fairly(self):
        frame = clean_hourly(measurements("2023-12-20", n=500))
        frame.loc[frame.index.tz_convert(ZONE).year == 2024, "temperature_2m"] = 52
        monthly = monthly_reference(frame)
        self.assertEqual(list(monthly), [12])
        ranks = describe(monthly[12], {v: frame.iloc[0][v] for v in VARIABLES})
        self.assertEqual(ranks["rain"]["percentile"], 50)
        self.assertEqual(ranks["temperature_2m"]["level"], "typical")
        self.assertEqual(percentile(monthly[12]["temperature_2m"], 0, lower_tail=True), 100)
        self.assertIsNone(percentile([], 0))

    def test_unseen_coordinates_require_local_history(self):
        raw = measurements(n=24)
        result = prepare_input(raw, 13.08, 80.27)
        self.assertEqual(list(result), FEATURES)
        self.assertNotIn("city", result)
        self.assertAlmostEqual(result.iloc[0].latitude, 13.08, places=4)
        self.assertGreater(distance_km(13.08, 80.27, {"latitude": 11.41, "longitude": 76.7}), 10)
        with self.assertRaises(ValueError):
            prepare_input(raw.iloc[:-1], 13, 80)
        with self.assertRaises(ValueError):
            prepare_input(raw, 51, -1)
        with self.assertRaises(ValueError):
            prepare_input(raw.iloc[::-1], 13, 80)
        raw.loc[12, "rain"] = None
        with self.assertRaises(ValueError):
            prepare_input(raw, 13, 80)

        # Half-hour UTC offset grids (e.g., IST +05:30 aligned hours) should predict cleanly
        ist_raw = measurements(start="2024-06-01T00:30:00Z", n=24)
        ist_res = prepare_input(ist_raw, 9.9312, 76.2673)
        self.assertEqual(list(ist_res), FEATURES)

    def test_both_models_fit_only_supplied_training_rows(self):
        raw = measurements(n=500)
        raw.loc[::11, "rain"] = 5
        x, y, _ = supervised(clean_hourly(raw), 20, 78, "train")
        for model in estimators(1).values():
            model.fit(x, y)
            self.assertEqual(model[0].statistics_[list(FIELDS).index("temperature_2m")], 25)
            self.assertEqual(model.predict_proba(x.iloc[:1]).shape, (1, 2))

    def test_serialized_artifact_manifest_and_inference(self):
        import archive
        import predict

        raw = measurements("2023-01-01", n=800)
        raw.loc[::10, "rain"] = 4.0
        frame = clean_hourly(raw)
        x, y, _ = supervised(frame, 9.9312, 76.2673, "train")

        temp_root = Path(archive.ROOT) / f".test-tmp-{uuid.uuid4().hex[:8]}"
        ver_dir = temp_root / "artifacts" / "unit-v1"
        ver_dir.mkdir(parents=True, exist_ok=False)
        orig_root = predict.ROOT
        try:
            refs = {"kochi": {m: monthly_reference(frame)[1] for m in range(1, 13)}}
            joblib.dump(refs, ver_dir / "monthly.joblib", compress=3)
            for name, model in estimators(1).items():
                model.fit(x, y)
                joblib.dump(model, ver_dir / f"{name}.joblib", compress=3)
            manifest = {
                "version": "unit-v1",
                "features": FEATURES,
                "sklearn": sklearn.__version__,
                "target": {"next_hours": 6, "rain_mm_at_least": 1.0},
                "locations": {"kochi": {"latitude": 9.9312, "longitude": 76.2673}},
                "artifact_sha256": {p.name: file_digest(p) for p in ver_dir.glob("*.joblib")},
            }
            (ver_dir / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")

            predict.ROOT = temp_root
            rm = RainModel("unit-v1")
            sample = measurements("2024-06-01", n=24).to_dict(orient="list")
            out = rm.predict(sample, 9.9312, 76.2673)
            self.assertEqual(out["version"], "unit-v1")
            self.assertIn("random_forest", out["rain_probability"])
            self.assertIn("logistic_regression", out["rain_probability"])
            self.assertIsNotNone(out["anomalies"])
        finally:
            predict.ROOT = orig_root
            shutil.rmtree(temp_root, ignore_errors=True)

    def test_phase4_metrics_threshold_and_charts(self):
        import archive
        from charts import generate_charts
        from evaluate import calibration_bins, compute_binary_metrics, find_best_threshold

        y_true = np.array([0, 0, 0, 1, 1, 0, 1, 1])
        y_prob = np.array([0.1, 0.2, 0.4, 0.6, 0.9, 0.3, 0.8, 0.45])
        thresh = find_best_threshold(y_true, y_prob)
        self.assertGreaterEqual(thresh, 0.4)
        m = compute_binary_metrics(y_true, y_prob >= 0.5, y_prob)
        self.assertEqual(m["confusion_matrix"], {"tn": 4, "fp": 0, "fn": 1, "tp": 3})
        self.assertGreater(m["pr_auc"], 0.8)
        self.assertAlmostEqual(m["brier_score"], 0.101563, places=5)
        bins = calibration_bins(y_true, y_prob, n_bins=5)
        self.assertEqual(sum(b["count"] for b in bins), len(y_true))

        temp_dir = Path(archive.ROOT) / f".chart-tmp-{uuid.uuid4().hex[:8]}"
        try:
            mock_report = {
                "version": "test-v1",
                "explainability": {
                    "random_forest_importance": [{"feature": f, "importance": 1 / len(FEATURES)} for f in FEATURES],
                    "logistic_regression_coefficients": [{"feature": f, "coefficient": 0.25 if i % 2 == 0 else -0.2, "abs_coefficient": 0.25} for i, f in enumerate(FEATURES)],
                },
                "splits": {
                    "test": {
                        "rows": 8,
                        "models": {
                            "random_forest": {"threshold_050": m},
                            "logistic_regression": {"threshold_050": m},
                        },
                        "baseline": {"persistence": m},
                        "calibration": {"random_forest": bins, "logistic_regression": bins},
                        "city_wise": [
                            {"site": s, "region": s.title(), "positive_rate": 0.2, "random_forest": m, "logistic_regression": m}
                            for s in ("kochi", "shimla", "new_delhi", "jaisalmer", "mumbai", "leh")
                        ],
                    }
                },
            }
            files = generate_charts(mock_report, temp_dir)
            self.assertEqual(len(files), 5)
            for fname in files:
                svg = (temp_dir / fname).read_text(encoding="utf-8")
                self.assertTrue(svg.startswith("<svg ") and svg.endswith("</svg>"))
        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    def test_fastapi_endpoints_roundtrip(self):
        import api
        from fastapi import HTTPException

        orig_model = api.state.get("model")
        orig_eval = api.state.get("evaluation")
        try:
            class StubModel:
                meta = {
                    "version": "stub-v1",
                    "sklearn": sklearn.__version__,
                    "target": {"next_hours": 6, "rain_mm_at_least": 1.0},
                    "training_rows": 100,
                    "locations": {"kochi": {}},
                    "artifact_sha256": {},
                }

                def predict(self, hourly, lat, lon):
                    return {
                        "version": "stub-v1",
                        "experimental": True,
                        "location": {"latitude": lat, "longitude": lon},
                        "as_of": "2024-06-01T05:30:00+05:30",
                        "target_end": "2024-06-01T11:30:00+05:30",
                        "target": self.meta["target"],
                        "rain_probability": {"random_forest": 0.62, "logistic_regression": 0.55},
                        "persistence_event": False,
                        "nearest_training_site": "kochi",
                        "distance_km": 0.0,
                        "validation": "Local performance not established",
                        "anomalies": {"rain": {"percentile": 80.0, "tail": "high", "level": "typical"}},
                    }

            api.state["model"] = StubModel()
            api.state["evaluation"] = {"validation_tuned_thresholds": {"random_forest": 0.396}}
            self.assertEqual(api.health()["status"], "ok")
            meta = api.metadata()
            self.assertEqual(meta["version"], "stub-v1")

            req_data = {
                "latitude": 9.9312,
                "longitude": 76.2673,
                "hourly": {k: [t.isoformat().replace("+00:00", "Z") for t in v] if k == "time" else v.tolist()
                           for k, v in measurements("2024-06-01", n=24).items()},
            }
            resp = api.predict(api.PredictRequest(**req_data))
            self.assertTrue(resp["ml_rain_signal"])
            self.assertAlmostEqual(resp["threshold"], 0.396)

            api.state["model"] = None
            with self.assertRaises(HTTPException):
                api.health()
        finally:
            api.state["model"] = orig_model
            api.state["evaluation"] = orig_eval


if __name__ == "__main__":
    unittest.main()
