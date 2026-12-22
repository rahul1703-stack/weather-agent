"""Phase 5 FastAPI inference microservice for SkyGuard ML rainfall and anomaly predictions."""
from contextlib import asynccontextmanager
import json
import os
from typing import Dict, List

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from archive import ROOT
from features import FEATURES, LOOKBACK
from predict import RainModel

MODEL_VERSION = os.getenv("ML_MODEL_VERSION", "india-v2")


class HourlyWindow(BaseModel):
    time: List[str] = Field(..., min_length=LOOKBACK, max_length=LOOKBACK)
    temperature_2m: List[float] = Field(..., min_length=LOOKBACK, max_length=LOOKBACK)
    relative_humidity_2m: List[float] = Field(..., min_length=LOOKBACK, max_length=LOOKBACK)
    pressure_msl: List[float] = Field(..., min_length=LOOKBACK, max_length=LOOKBACK)
    wind_speed_10m: List[float] = Field(..., min_length=LOOKBACK, max_length=LOOKBACK)
    rain: List[float] = Field(..., min_length=LOOKBACK, max_length=LOOKBACK)


class PredictRequest(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    hourly: HourlyWindow


def _load_evaluation_summary(version: str):
    eval_path = ROOT / "artifacts" / version / "evaluation.json"
    if not eval_path.exists():
        return None
    full = json.loads(eval_path.read_text(encoding="utf-8"))
    splits_summary = {}
    for split_name in ("validation", "test"):
        sp = full.get("splits", {}).get(split_name)
        if not sp:
            continue
        splits_summary[split_name] = {
            "rows": sp["rows"],
            "positive_rate": sp["positive_rate"],
            "models": sp["models"],
            "baseline": sp["baseline"],
            "calibration": sp["calibration"],
            "city_wise": sp["city_wise"],
        }
    return {
        "version": full["version"],
        "evaluated_at_utc": full["evaluated_at_utc"],
        "seed": full["seed"],
        "source": full["source"],
        "target": full["target"],
        "training_rows": full["training_rows"],
        "validation_tuned_thresholds": full.get("validation_tuned_thresholds", {}),
        "explainability": full.get("explainability", {}),
        "splits": splits_summary,
        "limitations": full.get("limitations", []),
        "charts": full.get("charts", []),
    }


state: Dict[str, object] = {"model": None, "evaluation": None}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    state["model"] = RainModel(MODEL_VERSION)
    state["evaluation"] = _load_evaluation_summary(MODEL_VERSION)
    yield
    state["model"] = None
    state["evaluation"] = None


app = FastAPI(
    title="SkyGuard ML Inference Service",
    version=MODEL_VERSION,
    lifespan=lifespan,
)


@app.get("/health")
def health():
    model: RainModel | None = state.get("model")
    if model is None:
        raise HTTPException(status_code=503, detail="ML model not loaded")
    return {
        "status": "ok",
        "version": model.meta["version"],
        "sklearn": model.meta["sklearn"],
        "locations_count": len(model.meta["locations"]),
        "evaluated": state.get("evaluation") is not None,
    }


@app.get("/metadata")
def metadata():
    model: RainModel | None = state.get("model")
    if model is None:
        raise HTTPException(status_code=503, detail="ML model not loaded")
    evaluation = state.get("evaluation")
    return {
        "version": model.meta["version"],
        "features": FEATURES,
        "target": model.meta["target"],
        "training_rows": model.meta.get("training_rows"),
        "locations_count": len(model.meta["locations"]),
        "artifact_sha256": model.meta.get("artifact_sha256", {}),
        "evaluation": evaluation,
    }


@app.post("/predict")
def predict(req: PredictRequest):
    model: RainModel | None = state.get("model")
    if model is None:
        raise HTTPException(status_code=503, detail="ML model not loaded")
    try:
        result = model.predict(req.hourly.model_dump(), req.latitude, req.longitude)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    evaluation = state.get("evaluation") or {}
    thresholds = evaluation.get("validation_tuned_thresholds", {})
    rf_thresh = float(thresholds.get("random_forest", 0.5))
    rf_prob = result["rain_probability"]["random_forest"]

    site_benchmark = None
    test_cities = evaluation.get("splits", {}).get("test", {}).get("city_wise", [])
    for row in test_cities:
        if row.get("site") == result["nearest_training_site"]:
            site_benchmark = {
                "site": row["site"],
                "label": row.get("label"),
                "profile": row.get("profile"),
                "pr_auc": row["random_forest"]["pr_auc"],
                "brier_score": row["random_forest"]["brier_score"],
                "f1": row["random_forest"]["f1"],
            }
            break

    return {
        **result,
        "threshold": rf_thresh,
        "ml_rain_signal": rf_prob >= rf_thresh,
        "site_benchmark": site_benchmark,
    }


if __name__ == "__main__":
    import uvicorn

    host = os.getenv("ML_HOST", "127.0.0.1")
    port = int(os.getenv("ML_PORT", "8001"))
    uvicorn.run(app, host=host, port=port, log_level="info")
