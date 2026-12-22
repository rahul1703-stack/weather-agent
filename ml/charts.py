"""Self-contained SVG evaluation chart generator (no third-party plotting deps)."""
from html import escape
from pathlib import Path

REGIONAL_LABELS = {
    "kochi": "Kochi (Coastal)",
    "shimla": "Shimla (Himalayan)",
    "new_delhi": "New Delhi (Urban)",
    "jaisalmer": "Jaisalmer (Arid)",
}

FONT = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"


def _svg_open(width, height, title):
    return [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}" role="img" aria-label="{escape(title)}" style="font-family:{FONT};background:#0b1324;color:#e2e8f0;border-radius:14px">',
        f'<rect width="{width}" height="{height}" rx="14" fill="#0b1324"/>',
        f'<text x="28" y="34" font-size="16" font-weight="600" fill="#f8fafc">{escape(title)}</text>',
    ]


def _render_model_comparison(report, out_dir):
    test = report["splits"]["test"]
    metrics = [
        ("PR-AUC", lambda m: m.get("pr_auc")),
        ("F1 (0.50)", lambda m: m.get("f1")),
        ("Precision", lambda m: m.get("precision")),
        ("Recall", lambda m: m.get("recall")),
        ("Accuracy", lambda m: m.get("accuracy")),
    ]
    series = [
        ("Random Forest", "#38bdf8", test["models"]["random_forest"]["threshold_050"]),
        ("Logistic Regression", "#a78bfa", test["models"]["logistic_regression"]["threshold_050"]),
        ("Persistence Baseline", "#fb923c", test["baseline"]["persistence"]),
    ]

    w, h = 860, 400
    lines = _svg_open(w, h, f"Test Split (2025) Model Comparison — {report['version']}")
    rf_brier = test["models"]["random_forest"]["threshold_050"]["brier_score"]
    lr_brier = test["models"]["logistic_regression"]["threshold_050"]["brier_score"]
    p_brier = test["baseline"]["persistence"]["brier_score"]
    lines.append(
        f'<text x="28" y="56" font-size="12" fill="#94a3b8">N = {test["rows"]:,} hours across 36 sites · '
        f'Brier score (lower is better): RF {rf_brier:.4f} | LR {lr_brier:.4f} | Persistence {p_brier:.4f}</text>'
    )

    lx = 28
    for label, color, _ in series:
        lines.append(f'<rect x="{lx}" y="72" width="12" height="12" rx="3" fill="{color}"/>')
        lines.append(f'<text x="{lx + 18}" y="82" font-size="12" fill="#cbd5e1">{escape(label)}</text>')
        lx += 170

    gx, gy, gw, gh = 64, 108, 760, 232
    for tick in (0.0, 0.25, 0.5, 0.75, 1.0):
        y = gy + gh - tick * gh
        lines.append(f'<line x1="{gx}" y1="{y:.1f}" x2="{gx + gw}" y2="{y:.1f}" stroke="#1e293b" stroke-width="1"/>')
        lines.append(f'<text x="{gx - 10}" y="{y + 4:.1f}" text-anchor="end" font-size="11" fill="#64748b">{tick:.2f}</text>')

    group_w = gw / len(metrics)
    bar_w = 34
    for idx, (m_name, getter) in enumerate(metrics):
        cx = gx + idx * group_w + group_w / 2
        lines.append(f'<text x="{cx:.1f}" y="{gy + gh + 22}" text-anchor="middle" font-size="12" fill="#cbd5e1">{escape(m_name)}</text>')
        start_x = cx - (len(series) * (bar_w + 6) - 6) / 2
        for s_idx, (_, color, model_data) in enumerate(series):
            val = getter(model_data)
            bx = start_x + s_idx * (bar_w + 6)
            if val is None:
                lines.append(f'<text x="{bx + bar_w / 2:.1f}" y="{gy + gh - 8}" text-anchor="middle" font-size="10" fill="#64748b">N/A</text>')
                continue
            bh = max(2, val * gh)
            by = gy + gh - bh
            lines.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bar_w}" height="{bh:.1f}" rx="4" fill="{color}" fill-opacity="0.9"/>')
            lines.append(f'<text x="{bx + bar_w / 2:.1f}" y="{by - 6:.1f}" text-anchor="middle" font-size="10" fill="#e2e8f0">{val:.3f}</text>')

    lines.append("</svg>")
    (out_dir / "model_comparison.svg").write_text("\n".join(lines), encoding="utf-8")


def _render_confusion_matrices(report, out_dir):
    test = report["splits"]["test"]
    cards = [
        ("Random Forest (0.50)", test["models"]["random_forest"]["threshold_050"]["confusion_matrix"], "#38bdf8"),
        ("Logistic Regression (0.50)", test["models"]["logistic_regression"]["threshold_050"]["confusion_matrix"], "#a78bfa"),
        ("Persistence Baseline", test["baseline"]["persistence"]["confusion_matrix"], "#fb923c"),
    ]
    w, h = 920, 310
    lines = _svg_open(w, h, "Test Split (2025) Confusion Matrices (Threshold = 0.50)")
    lines.append('<text x="28" y="56" font-size="12" fill="#94a3b8">Rows: Actual Dry / Rain (≥1 mm next 6h) · Columns: Predicted Dry / Rain</text>')

    card_w = 276
    for idx, (title, cm, accent) in enumerate(cards):
        ox = 28 + idx * (card_w + 18)
        oy = 78
        total = cm["tn"] + cm["fp"] + cm["fn"] + cm["tp"]
        lines.append(f'<rect x="{ox}" y="{oy}" width="{card_w}" height="206" rx="12" fill="#111c33" stroke="#1e293b"/>')
        lines.append(f'<text x="{ox + 16}" y="{oy + 26}" font-size="13" font-weight="600" fill="{accent}">{escape(title)}</text>')
        cells = [
            (0, 0, "TN (Dry/Dry)", cm["tn"], "#164e63"),
            (1, 0, "FP (False Alarm)", cm["fp"], "#451a03"),
            (0, 1, "FN (Missed Rain)", cm["fn"], "#4c1d24"),
            (1, 1, "TP (Hit Rain)", cm["tp"], "#14532d"),
        ]
        cw, ch = 114, 68
        for col, row, lbl, val, bg in cells:
            cx = ox + 16 + col * (cw + 12)
            cy = oy + 46 + row * (ch + 12)
            pct = (val / total * 100) if total else 0.0
            lines.append(f'<rect x="{cx}" y="{cy}" width="{cw}" height="{ch}" rx="8" fill="{bg}" stroke="#334155" stroke-width="0.8"/>')
            lines.append(f'<text x="{cx + 10}" y="{cy + 20}" font-size="10" fill="#cbd5e1">{escape(lbl)}</text>')
            lines.append(f'<text x="{cx + 10}" y="{cy + 42}" font-size="15" font-weight="700" fill="#f8fafc">{val:,}</text>')
            lines.append(f'<text x="{cx + 10}" y="{cy + 58}" font-size="10" fill="#94a3b8">{pct:.1f}%</text>')

    lines.append("</svg>")
    (out_dir / "confusion_matrices.svg").write_text("\n".join(lines), encoding="utf-8")


def _render_feature_importance(report, out_dir):
    rf_feats = report["explainability"]["random_forest_importance"]
    lr_coefs = {item["feature"]: item["coefficient"] for item in report["explainability"]["logistic_regression_coefficients"]}

    w, h = 900, 520
    lines = _svg_open(w, h, "Feature Importance (Random Forest MDI) & Standardized Coefficients (Logistic Regression)")
    lines.append('<text x="28" y="56" font-size="12" fill="#94a3b8">Left: Random Forest share of total variance reduction · Right: Linear log-odds direction (+ increases rain prob)</text>')

    max_rf = max((item["importance"] for item in rf_feats), default=1.0) or 1.0
    max_lr = max((abs(v) for v in lr_coefs.values()), default=1.0) or 1.0

    y0 = 86
    row_h = 27
    for idx, item in enumerate(rf_feats):
        name = item["feature"]
        imp = item["importance"]
        coef = lr_coefs.get(name, 0.0)
        y = y0 + idx * row_h

        lines.append(f'<text x="172" y="{y + 14}" text-anchor="end" font-size="12" fill="#e2e8f0">{escape(name)}</text>')
        rf_w = (imp / max_rf) * 250
        lines.append(f'<rect x="184" y="{y + 2}" width="{rf_w:.1f}" height="15" rx="3" fill="#38bdf8" fill-opacity="0.9"/>')
        lines.append(f'<text x="{190 + rf_w:.1f}" y="{y + 14}" font-size="11" fill="#cbd5e1">{imp * 100:.1f}%</text>')

        mid = 665
        lr_w = (abs(coef) / max_lr) * 145
        color = "#22c55e" if coef >= 0 else "#f43f5e"
        rx = mid if coef >= 0 else mid - lr_w
        lines.append(f'<line x1="{mid}" y1="{y}" x2="{mid}" y2="{y + 20}" stroke="#334155" stroke-width="1"/>')
        lines.append(f'<rect x="{rx:.1f}" y="{y + 2}" width="{max(1.5, lr_w):.1f}" height="15" rx="3" fill="{color}" fill-opacity="0.88"/>')
        tx = mid + lr_w + 6 if coef >= 0 else mid - lr_w - 6
        anchor = "start" if coef >= 0 else "end"
        lines.append(f'<text x="{tx:.1f}" y="{y + 14}" text-anchor="{anchor}" font-size="11" fill="#cbd5e1">{coef:+.2f}</text>')

    lines.append("</svg>")
    (out_dir / "feature_importance.svg").write_text("\n".join(lines), encoding="utf-8")


def _render_city_performance(report, out_dir):
    cities = report["splits"]["test"]["city_wise"]
    focus = [c for c in cities if c["site"] in REGIONAL_LABELS]
    others_sorted = sorted([c for c in cities if c["site"] not in REGIONAL_LABELS], key=lambda c: c["random_forest"]["pr_auc"], reverse=True)
    featured = focus + others_sorted[:2] + others_sorted[-2:]

    w, h = 900, 420
    lines = _svg_open(w, h, "City-Wise Test (2025) Performance — Regional Profiles & National Extremes")
    lines.append('<text x="28" y="56" font-size="12" fill="#94a3b8">PR-AUC comparison: Random Forest (cyan) vs Logistic Regression (violet) · Sorted with 4 core profiles first</text>')

    y0 = 92
    row_h = 37
    for idx, city in enumerate(featured):
        y = y0 + idx * row_h
        label = REGIONAL_LABELS.get(city["site"], f'{city["site"].replace("_", " ").title()} ({city["region"]})')
        rf_ap = city["random_forest"]["pr_auc"]
        lr_ap = city["logistic_regression"]["pr_auc"]
        base_rate = city["positive_rate"]
        rf_brier = city["random_forest"]["brier_score"]

        lines.append(f'<text x="220" y="{y + 15}" text-anchor="end" font-size="12" font-weight="{"600" if city["site"] in REGIONAL_LABELS else "400"}" fill="#f1f5f9">{escape(label)}</text>')
        w1 = max(2, rf_ap * 430)
        w2 = max(2, lr_ap * 430)
        lines.append(f'<rect x="232" y="{y + 1}" width="{w1:.1f}" height="11" rx="3" fill="#38bdf8"/>')
        lines.append(f'<rect x="232" y="{y + 15}" width="{w2:.1f}" height="11" rx="3" fill="#a78bfa" fill-opacity="0.85"/>')
        lines.append(
            f'<text x="{242 + max(w1, w2):.1f}" y="{y + 16}" font-size="11" fill="#cbd5e1">'
            f'RF {rf_ap:.3f} · LR {lr_ap:.3f} · Brier {rf_brier:.3f} (rain {base_rate * 100:.1f}%)</text>'
        )

    lines.append("</svg>")
    (out_dir / "city_performance.svg").write_text("\n".join(lines), encoding="utf-8")


def _render_calibration(report, out_dir):
    cal = report["splits"]["test"]["calibration"]
    w, h = 680, 420
    lines = _svg_open(w, h, "Test Split (2025) Probability Calibration Curve")
    lines.append('<text x="28" y="56" font-size="12" fill="#94a3b8">Dashed line = perfect calibration · Points show 10-bin observed rain rate vs predicted probability</text>')

    gx, gy, s = 90, 90, 280
    lines.append(f'<rect x="{gx}" y="{gy}" width="{s}" height="{s}" fill="#111c33" stroke="#334155"/>')
    lines.append(f'<line x1="{gx}" y1="{gy + s}" x2="{gx + s}" y2="{gy}" stroke="#64748b" stroke-dasharray="5 5" stroke-width="1.5"/>')
    for tick in (0.0, 0.25, 0.5, 0.75, 1.0):
        px = gx + tick * s
        py = gy + s - tick * s
        lines.append(f'<text x="{px:.1f}" y="{gy + s + 18}" text-anchor="middle" font-size="11" fill="#94a3b8">{tick:.2f}</text>')
        lines.append(f'<text x="{gx - 8}" y="{py + 4:.1f}" text-anchor="end" font-size="11" fill="#94a3b8">{tick:.2f}</text>')

    for name, color in (("random_forest", "#38bdf8"), ("logistic_regression", "#a78bfa")):
        pts = cal[name]
        coords = [(gx + b["mean_predicted"] * s, gy + s - b["observed_frequency"] * s) for b in pts if b["count"] > 0]
        if len(coords) >= 2:
            poly = " ".join(f"{x:.1f},{y:.1f}" for x, y in coords)
            lines.append(f'<polyline fill="none" stroke="{color}" stroke-width="2.5" points="{poly}"/>')
        for x, y in coords:
            lines.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.5" fill="{color}" stroke="#0b1324" stroke-width="1.5"/>')

    lines.append('<rect x="415" y="110" width="12" height="12" rx="3" fill="#38bdf8"/><text x="433" y="120" font-size="12" fill="#e2e8f0">Random Forest</text>')
    lines.append('<rect x="415" y="134" width="12" height="12" rx="3" fill="#a78bfa"/><text x="433" y="144" font-size="12" fill="#e2e8f0">Logistic Regression</text>')
    lines.append("</svg>")
    (out_dir / "calibration_curve.svg").write_text("\n".join(lines), encoding="utf-8")


def generate_charts(report, charts_dir):
    charts_dir = Path(charts_dir)
    charts_dir.mkdir(parents=True, exist_ok=True)
    _render_model_comparison(report, charts_dir)
    _render_confusion_matrices(report, charts_dir)
    _render_feature_importance(report, charts_dir)
    _render_city_performance(report, charts_dir)
    _render_calibration(report, charts_dir)
    return sorted(p.name for p in charts_dir.glob("*.svg"))
