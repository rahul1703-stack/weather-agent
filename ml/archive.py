"""Isolated ERA5 hourly downloads. No SkyGuard collector or API credentials needed."""
import gzip
import json
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from locations import CITIES

ROOT = Path(__file__).resolve().parent
RAW = ROOT / "data" / "era5"
FIELDS = {
    "temperature_2m": "°C", "relative_humidity_2m": "%",
    "pressure_msl": "hPa", "wind_speed_10m": "km/h", "rain": "mm",
}
YEARS = range(2020, 2026)


def query(city, year, end_year=None):
    lat, lon = CITIES[city]
    return "https://archive-api.open-meteo.com/v1/archive?" + urlencode({
        "latitude": lat, "longitude": lon, "models": "era5",
        "start_date": "2019-12-31" if year == 2020 else f"{year}-01-01",
        "end_date": f"{end_year or year}-12-31", "timezone": "GMT",
        "hourly": ",".join(FIELDS), "wind_speed_unit": "kmh",
        "temperature_unit": "celsius", "precipitation_unit": "mm",
    })


def validate(record, city, year):
    if record["url"] != query(city, year):
        raise ValueError("Request parameters changed. Use a new cache directory.")
    payload = record["response"]
    if payload.get("utc_offset_seconds") != 0:
        raise ValueError("Expected UTC archive")
    lat, lon = CITIES[city]
    if abs(payload["latitude"] - lat) > 0.5 or abs(payload["longitude"] - lon) > 0.5:
        raise ValueError("Archive grid point too far from requested location")
    hours = payload["hourly"]
    n = len(hours["time"])
    if n < 8600 or n > 8900:
        raise ValueError(f"Unexpected record count for {city} {year}: {n}")
    for field, unit in FIELDS.items():
        if payload["hourly_units"].get(field) != unit or len(hours[field]) != n:
            raise ValueError(f"Invalid {field} shape or units: {payload['hourly_units']}")
    return hours


def read(city, year):
    path = RAW / f"{city}-{year}.json.gz"
    record = json.loads(gzip.decompress(path.read_bytes()))
    return validate(record, city, year)


def fetch(city, start, end):
    years = range(start, end + 1)
    if all((RAW / f"{city}-{year}.json.gz").exists() for year in years):
        for year in years:
            read(city, year)
        return
    url = query(city, start, end)
    started = time.monotonic()
    print("Requesting", city, start, end, flush=True)
    weight = (end - start + 1) * 26.2
    for attempt in range(4):
        try:
            with urlopen(Request(url, headers={"User-Agent": "SkyGuard-Educational/1.0", "Accept-Encoding": "gzip"}), timeout=60) as response:
                raw = response.read()
                payload = json.loads(gzip.decompress(raw) if response.headers.get("Content-Encoding") == "gzip" else raw)
                weight = float(response.headers.get("X-Api-Call-Weight", weight))
            break
        except (URLError, TimeoutError, ConnectionError) as exc:
            if isinstance(exc, HTTPError) and exc.code not in (429, 500, 502, 503, 504):
                raise RuntimeError(exc.read(500)) from exc
            if attempt == 3 or getattr(getattr(exc, "reason", None), "winerror", None) == 10013:
                raise
            delay = 65 if getattr(exc, "code", None) == 429 else 3 * 2**attempt
            print(f"Retrying {city} {start} in {delay}s after {exc}", flush=True)
            time.sleep(delay)
    hourly = payload.pop("hourly")
    for year in years:
        path = RAW / f"{city}-{year}.json.gz"
        if path.exists():
            read(city, year)
            continue
        indices = [i for i, stamp in enumerate(hourly["time"])
                   if stamp.startswith(str(year)) or (year == 2020 and stamp.startswith("2019"))]
        subset = {key: [values[i] for i in indices] for key, values in hourly.items()}
        record = {"url": query(city, year), "download_url": url, "response": {**payload, "hourly": subset}}
        validate(record, city, year)
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(gzip.compress(json.dumps(record).encode(), mtime=0))
        tmp.replace(path)
    print(city, start, end, len(hourly["time"]), "hours, weight", weight, flush=True)
    time.sleep(max(0, weight / 8 - (time.monotonic() - started)))


if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    for start, end in [(2020, 2021), (2022, 2023), (2024, 2025)]:
        for city in CITIES:
            fetch(city, start, end)
