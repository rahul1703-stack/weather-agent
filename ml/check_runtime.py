"""Compare portable inference against sklearn on real held-out hourly windows."""
import json
import subprocess
from archive import read, ROOT
from locations import CITIES
from predict import RainModel

if __name__ == "__main__":
    model = RainModel()
    cases = []
    for site, (lat, lon) in CITIES.items():
        raw = read(site, 2025)
        for start in [48, 4400, 6500]:
            hourly = {k: v[start:start+24] for k, v in raw.items()}
            hourly["time"] = [t + "Z" for t in hourly["time"]]
            cases.append([hourly, lat, lon])
    js = """
      import {predictPortable} from './server/src/services/portableRain.js';
      import {readFileSync} from 'node:fs';
      const cases = JSON.parse(readFileSync(0, 'utf8'));
      console.log(JSON.stringify(cases.map(args => predictPortable(...args))));
    """
    result = subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps(cases),
                            text=True, stdout=subprocess.PIPE, cwd=ROOT.parent, check=True)
    for args, actual in zip(cases, json.loads(result.stdout), strict=True):
        expected = model.predict(*args)
        for key in ("nearest_training_site", "persistence_event", "anomalies"):
            assert actual[key] == expected[key], (key, actual[key], expected[key])
        for key, probability in expected["rain_probability"].items():
            assert abs(probability - actual["rain_probability"][key]) < 1e-6, (args[1:], key, probability, actual["rain_probability"])
    print(len(cases), "portable predictions matched Python")
