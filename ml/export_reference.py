"""Export small, labelled 2020–23 descriptive statistics for the Intelligence view."""
import json

from archive import ROOT
from dataset import load_site
from features import ZONE
from locations import SITES

OUTPUT = ROOT.parent / "client" / "src" / "data" / "indiaHistory.json"


def site_average(frame):
    local = frame.tz_convert(ZONE)
    training = local[(local.index.year >= 2020) & (local.index.year < 2024)]
    monthly = []
    for month in range(1, 13):
        seasonal = training[training.index.month == month]
        expected = len(seasonal)
        if expected < 2600 or seasonal.rain.count() < expected * .98 or seasonal.temperature_2m.count() < expected * .98:
            raise ValueError("Insufficient monthly data")
        # All years receive equal weight. Skip incomplete months instead of
        # treating hours with missing precipitation as dry.
        grouped = seasonal.groupby(seasonal.index.year)
        totals = [float(group.rain.sum()) for _, group in grouped if group.rain.notna().all()]
        if len(totals) < 3:
            raise ValueError("Insufficient complete months for a rainfall reference")
        monthly.append({
            "tempC": round(float(grouped.temperature_2m.mean().mean()), 1),
            "rainMm": round(sum(totals) / len(totals), 1),
            "rainYears": len(totals),
        })
    return monthly


def export_reference():
    records = []
    for site, (region, lat, lon) in SITES.items():
        frame, _ = load_site(site, "train")
        records.append({
            "region": region, "city": site.replace("_", " ").title(),
            "lat": lat, "lon": lon, "monthly": site_average(frame),
        })
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {"period": "2020–2023", "source": "Open-Meteo / ECMWF ERA5", "sites": records}
    tmp = OUTPUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    tmp.replace(OUTPUT)
    print("Exported", len(records), "reference sites to", OUTPUT)


if __name__ == "__main__":
    export_reference()
