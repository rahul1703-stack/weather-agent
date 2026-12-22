"""Export the fitted india-v2 estimators for Node deployments without Python."""
import gzip
import json
import struct
from anomalies import VARIABLES
from archive import ROOT
from predict import RainModel
from features import FEATURES, BOUNDS

def export():
    model = RainModel("india-v2")
    lr = model.models["logistic_regression"]
    forest = model.models["random_forest"]
    evaluation = json.loads((ROOT / "artifacts/india-v2/evaluation.json").read_text())
    trees = bytearray()
    offsets = []
    for estimator in forest[-1].estimators_:
        t = estimator.tree_
        offsets.append(len(trees))
        # sklearn stores pre-order nodes. Left child follows the parent.
        positions = [0]
        for left in t.children_left:
            positions.append(positions[-1] + (9 if left == -1 else 13))
        for i in range(t.node_count):
            if t.children_left[i] == -1:
                trees.extend(struct.pack("<bd", -1, t.value[i, 0, 1]))
            else:
                assert t.children_left[i] == i + 1
                trees.extend(struct.pack("<bdi", t.feature[i], t.threshold[i], positions[t.children_right[i]]))
    references = {}
    for site, months in model.models["monthly"].items():
        references[site] = {}
        for month, values in months.items():
            offsets_by_field = {}
            for key in VARIABLES:
                arr = values[key].astype("<f4")
                offsets_by_field[key] = [len(trees), len(arr)]
                trees.extend(arr.tobytes())
            references[site][month] = offsets_by_field
    meta = dict(references=references, version=model.meta["version"], features=FEATURES, bounds=BOUNDS,
                target=model.meta["target"], locations=model.meta["locations"],
                hashes=model.meta["artifact_sha256"], offsets=offsets,
                threshold=evaluation["validation_tuned_thresholds"]["random_forest"],
                mean=lr[1].mean_.tolist(), scale=lr[1].scale_.tolist(),
                weights=lr[-1].coef_[0].tolist(), intercept=float(lr[-1].intercept_[0]))
    header = json.dumps(meta, separators=(",", ":")).encode()
    dest = ROOT.parent / "server/src/services/india-v2.bin.gz"
    dest.write_bytes(gzip.compress(header + b"\n" + trees, compresslevel=6, mtime=0))
    print(dest, dest.stat().st_size)

if __name__ == "__main__":
    export()
