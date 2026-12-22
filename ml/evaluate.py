"""Phase 4 rigorous model evaluation across 2024 validation and 2025 test splits."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
)
from threadpoolctl import threadpool_limits

from archive import ROOT
from charts import REGIONAL_LABELS, generate_charts
from dataset import samples
from features import FEATURES, HORIZON, SPLITS, TARGET_MM, ZONE, persistence
from locations import SITES
from predict import RainModel

REGIONAL_PROFILE = {
    "kochi": "Coastal",
    "shimla": "Himalayan",
    "new_delhi": "Urban",
    "jaisalmer": "Arid",
}

LIMITATIONS = [
    "Trained exclusively on ECMWF ERA5 hourly reanalysis (0.25 deg grid) rather than dense local AWS gauge networks; sub-grid convective cloudbursts may be smoothed.",
    "Valid only within the India spatial envelope (6..38 deg N, 68..98 deg E) and requires 24 consecutive non-null prior UTC hours at inference time.",
    "Evaluated as binary next-6-hour accumulation >= 1.0 mm; does not regress peak rainfall intensity or severity tiers directly.",
    "Class imbalance is strong across arid and winter regimes (e.g., Jaisalmer dry months), making accuracy less informative than PR-AUC and Brier calibration.",
    "Weather probabilities reflect offline 2020-2023 historical relationships without live satellite/radar assimilation.",
]


def compute_binary_metrics(y_true, y_pred, y_prob=None):
    """Return accuracy, precision, recall, F1, confusion matrix, PR-AUC, ROC-AUC, and Brier."""
    y_t = np.asarray(y_true, dtype=np.int8)
    y_p = np.asarray(y_pred, dtype=np.int8)
    tn, fp, fn, tp = (int(v) for v in confusion_matrix(y_t, y_p, labels=[0, 1]).ravel())
    out = {
        "rows": int(len(y_t)),
        "positives": int(y_t.sum()),
        "positive_rate": round(float(y_t.mean()), 6) if len(y_t) else 0.0,
        "accuracy": round(float(accuracy_score(y_t, y_p)), 6),
        "precision": round(float(precision_score(y_t, y_p, zero_division=0)), 6),
        "recall": round(float(recall_score(y_t, y_p, zero_division=0)), 6),
        "f1": round(float(f1_score(y_t, y_p, zero_division=0)), 6),
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
    }
    if y_prob is not None:
        p = np.asarray(y_prob, dtype=np.float64)
        out["brier_score"] = round(float(brier_score_loss(y_t, p)), 6)
        has_both = len(np.unique(y_t)) == 2
        out["pr_auc"] = round(float(average_precision_score(y_t, p)), 6) if y_t.sum() > 0 else 0.0
        out["roc_auc"] = round(float(roc_auc_score(y_t, p)), 6) if has_both else None
    return out


def find_best_threshold(y_true, y_prob):
    """Select F1-maximizing probability threshold using validation labels only."""
    precision, recall, thresholds = precision_recall_curve(y_true, y_prob)
    if len(thresholds) == 0:
        return 0.5
    p = precision[:-1]
    r = recall[:-1]
    denom = p + r
    f1_scores = np.where(denom > 0, (2 * p * r) / denom, 0.0)
    best_idx = int(np.argmax(f1_scores))
    return round(float(thresholds[best_idx]), 4)


def calibration_bins(y_true, y_prob, n_bins=10):
    """Group probabilities into uniform bins to measure empirical calibration."""
    y_t = np.asarray(y_true, dtype=np.float64)
    p = np.asarray(y_prob, dtype=np.float64)
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    bins = []
    for i in range(n_bins):
        lo, hi = edges[i], edges[i + 1]
        mask = (p >= lo) & (p <= hi if i == n_bins - 1 else p < hi)
        cnt = int(mask.sum())
        bins.append({
            "bin": f"{lo:.1f}-{hi:.1f}",
            "count": cnt,
            "mean_predicted": round(float(p[mask].mean()), 6) if cnt else round(float((lo + hi) / 2), 4),
            "observed_frequency": round(float(y_t[mask].mean()), 6) if cnt else None,
        })
    return bins


def extract_feature_importance(model_bundle):
    """Aggregate Random Forest importances and Logistic Regression standardized coefficients."""
    rf_pipe = model_bundle.models["random_forest"]
    imputer = rf_pipe[0]
    rf = rf_pipe[-1]
    names = list(imputer.get_feature_names_out(FEATURES))
    importances = {}
    for col_name, imp in zip(names, rf.feature_importances_):
        base = col_name.removeprefix("missingindicator_")
        importances[base] = importances.get(base, 0.0) + float(imp)
    rf_ranked = [
        {"feature": feat, "importance": round(importances.get(feat, 0.0), 6)}
        for feat in sorted(FEATURES, key=lambda f: importances.get(f, 0.0), reverse=True)
    ]

    lr_pipe = model_bundle.models["logistic_regression"]
    lr_names = list(lr_pipe[0].get_feature_names_out(FEATURES))
    lr = lr_pipe[-1]
    coefs = []
    for col_name, weight in zip(lr_names, lr.coef_[0]):
        if col_name.startswith("missingindicator_"):
            continue
        coefs.append({
            "feature": col_name,
            "coefficient": round(float(weight), 6),
            "abs_coefficient": round(abs(float(weight)), 6),
        })
    coefs.sort(key=lambda d: d["abs_coefficient"], reverse=True)
    return {
        "random_forest_importance": rf_ranked,
        "logistic_regression_coefficients": coefs,
        "logistic_regression_intercept": round(float(lr.intercept_[0]), 6),
    }


def _load_split_frame(split_name):
    xs, ys, pers, site_slices = [], [], [], []
    cursor = 0
    for site, (region, _, _) in SITES.items():
        _, x, y, _, _ = samples(site, split_name)
        n = len(x)
        xs.append(x)
        ys.append(y)
        pers.append(persistence(x))
        site_slices.append((site, region, cursor, cursor + n))
        cursor += n
    x_all = pd.concat(xs, ignore_index=True)
    y_all = pd.concat(ys, ignore_index=True).to_numpy(dtype=np.int8)
    pers_all = pd.concat(pers, ignore_index=True).to_numpy(dtype=np.float32)
    return x_all, y_all, pers_all, site_slices


def evaluate_version(version="india-v2", write_charts=True):
    bundle = RainModel(version)
    out_dir = ROOT / "artifacts" / version
    report = {
        "version": version,
        "evaluated_at_utc": datetime.now(timezone.utc).isoformat(),
        "seed": bundle.meta.get("seed"),
        "source": bundle.meta.get("source"),
        "timezone": ZONE,
        "target": {"next_hours": HORIZON, "rain_mm_at_least": TARGET_MM},
        "splits_end_exclusive": SPLITS,
        "training_rows": bundle.meta.get("training_rows"),
        "artifact_sha256": bundle.meta.get("artifact_sha256"),
        "explainability": extract_feature_importance(bundle),
        "splits": {},
        "limitations": LIMITATIONS,
    }

    tuned_thresholds = {}
    for split_name in ("validation", "test"):
        print(f"Evaluating {split_name} split...", flush=True)
        x_all, y_all, pers_all, site_slices = _load_split_frame(split_name)

        probs = {}
        with threadpool_limits(limits=1, user_api="blas"):
            for model_name in ("random_forest", "logistic_regression"):
                probs[model_name] = bundle.models[model_name].predict_proba(x_all)[:, 1]

        if split_name == "validation":
            for model_name in ("random_forest", "logistic_regression"):
                tuned_thresholds[model_name] = find_best_threshold(y_all, probs[model_name])

        split_entry = {
            "rows": int(len(y_all)),
            "positives": int(y_all.sum()),
            "positive_rate": round(float(y_all.mean()), 6),
            "models": {},
            "baseline": {},
            "calibration": {},
            "city_wise": [],
        }

        for model_name in ("random_forest", "logistic_regression"):
            p = probs[model_name]
            thresh = tuned_thresholds[model_name]
            split_entry["models"][model_name] = {
                "threshold_050": compute_binary_metrics(y_all, p >= 0.5, p),
                "threshold_val_f1": {
                    "threshold": thresh,
                    **compute_binary_metrics(y_all, p >= thresh, p),
                },
            }
            split_entry["calibration"][model_name] = calibration_bins(y_all, p, n_bins=10)

        valid_pers = ~np.isnan(pers_all)
        split_entry["baseline"]["persistence"] = {
            "coverage_rows": int(valid_pers.sum()),
            "missing_rows": int((~valid_pers).sum()),
            **compute_binary_metrics(y_all[valid_pers], pers_all[valid_pers], pers_all[valid_pers]),
        }

        city_rows = []
        for site, region, start, end in site_slices:
            yt = y_all[start:end]
            p_sub = pers_all[start:end]
            vp = ~np.isnan(p_sub)
            rf_p = probs["random_forest"][start:end]
            lr_p = probs["logistic_regression"][start:end]
            city_rows.append({
                "site": site,
                "label": REGIONAL_LABELS.get(site, site.replace("_", " ").title()),
                "region": region,
                "profile": REGIONAL_PROFILE.get(site, "General"),
                "rows": int(end - start),
                "positives": int(yt.sum()),
                "positive_rate": round(float(yt.mean()), 6),
                "random_forest": compute_binary_metrics(yt, rf_p >= 0.5, rf_p),
                "logistic_regression": compute_binary_metrics(yt, lr_p >= 0.5, lr_p),
                "persistence": compute_binary_metrics(yt[vp], p_sub[vp], p_sub[vp]) if vp.any() else None,
            })
        split_entry["city_wise"] = city_rows
        report["splits"][split_name] = split_entry

    report["validation_tuned_thresholds"] = tuned_thresholds

    if write_charts:
        report["charts"] = generate_charts(report, out_dir / "charts")

    eval_path = out_dir / "evaluation.json"
    tmp_path = eval_path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    tmp_path.replace(eval_path)
    print(f"Saved evaluation report to {eval_path}", flush=True)
    return report


def _print_summary(report):
    for split_name in ("validation", "test"):
        sp = report["splits"][split_name]
        print(f"\n=== {split_name.upper()} SPLIT ({sp['rows']:,} rows, rain rate {sp['positive_rate']*100:.2f}%) ===")
        for name in ("random_forest", "logistic_regression"):
            m0 = sp["models"][name]["threshold_050"]
            mt = sp["models"][name]["threshold_val_f1"]
            print(
                f"  {name:20s} | PR-AUC {m0['pr_auc']:.4f} | Brier {m0['brier_score']:.4f} | "
                f"Acc {m0['accuracy']:.4f} P {m0['precision']:.4f} R {m0['recall']:.4f} F1 {m0['f1']:.4f} "
                f"(val-F1@{mt['threshold']:.3f}: F1 {mt['f1']:.4f})"
            )
        pb = sp["baseline"]["persistence"]
        print(
            f"  {'persistence':20s} | PR-AUC {pb['pr_auc']:.4f} | Brier {pb['brier_score']:.4f} | "
            f"Acc {pb['accuracy']:.4f} P {pb['precision']:.4f} R {pb['recall']:.4f} F1 {pb['f1']:.4f}"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", default="india-v2")
    parser.add_argument("--no-charts", action="store_true")
    args = parser.parse_args()
    res = evaluate_version(args.version, write_charts=not args.no_charts)
    _print_summary(res)
