"""Data coverage only. Does not load models or calculate predictive metrics."""
import json
from archive import ROOT
from dataset import samples
from features import SPLITS
from locations import SITES


def audit():
    result = {}
    for split in SPLITS:
        counts = {}
        for site in SITES:
            _, x, y, summary, _ = samples(site, split)
            if not x.index.is_unique or not x.index.equals(y.index):
                raise ValueError(f"Misaligned samples for {site} / {split}")
            counts[site] = summary
        total = sum(info["retained"] for info in counts.values())
        result[split] = {"sites": counts, "rows": total}
        print(f"{split}: {len(counts)} sites, {total:,} retained rows", flush=True)
    (ROOT / "data" / "coverage.json").write_text(json.dumps(result, indent=2), encoding="utf-8")


if __name__ == "__main__":
    audit()
