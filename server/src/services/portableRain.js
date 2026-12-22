import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

let runtime;
export function loadRuntime() {
  if (runtime) return runtime;
  const bytes = gunzipSync(readFileSync(new URL('./india-v2.bin.gz', import.meta.url)));
  const end = bytes.indexOf(10);
  const meta = JSON.parse(bytes.toString('utf8', 0, end));
  const report = JSON.parse(readFileSync(new URL('../../../ml/artifacts/india-v2/evaluation.json', import.meta.url)));
  if (report.version !== meta.version || Object.entries(meta.hashes).some(([k,v]) => report.artifact_sha256[k] !== v)) {
    throw new Error('Inconsistent ML artifacts');
  }
  runtime = { meta, trees: bytes.subarray(end + 1), report };
  return runtime;
}

function describe(bytes, reference, row) {
  const anomalies = {};
  for (const [key,[start,n]] of Object.entries(reference)) {
    if (n < 100) continue;
    const value = Math.fround(row[key]);
    let count = 0;
    for (let i = 0; i < n; i++) {
      const sample = bytes.readFloatLE(start+4*i);
      if (sample > value) break;
      count += sample === value ? 0.5 : 1;
    }
    const rank = count*100/n;
    const low = ['temperature_2m','pressure_msl'].includes(key) && rank < 50;
    const extreme = low ? 100-rank : rank;
    anomalies[key] = { percentile: Number(rank.toFixed(2)), tail: low ? 'low' : 'high',
      level: extreme >= 99 ? 'exceptional' : extreme >= 95 ? 'highly unusual' : extreme >= 90 ? 'unusual' : 'typical' };
  }
  return anomalies;
}

export function predictPortable(hourly, lat, lon) {
  const { meta, trees, report } = loadRuntime();
  const times = hourly.time.map(Date.parse);
  if (times.length !== 24 || times.some((t,i) => !Number.isFinite(t) || t % 1800000 || t !== times[0]+i*3600000)) {
    throw new Error('Incomplete hourly history');
  }
  const row = {};
  for (const [key,[min,max]] of Object.entries(meta.bounds)) {
    const values = hourly[key];
    if (values.length !== 24 || values.some(v => !Number.isFinite(v) || v < min || v > max)) throw new Error('Invalid '+key);
    row[key] = values[23];
  }
  const local = new Date(times[23]+19800000);
  const year = local.getUTCFullYear();
  const start = Date.UTC(year,0,1);
  const hour = 2*Math.PI*(local.getUTCHours()+local.getUTCMinutes()/60)/24;
  const season = 2*Math.PI*Math.floor((local-start)/86400000)*86400000/(Date.UTC(year+1,0,1)-start);
  const total = n => Number(hourly.rain.slice(-n).reduce((a,b)=>a+b,0).toFixed(4));
  Object.assign(row, {
    pressure_change_3h: row.pressure_msl-hourly.pressure_msl[20],
    temperature_change_3h: row.temperature_2m-hourly.temperature_2m[20],
    rain_6h: total(6), rain_24h: total(24), hour_sin: Math.sin(hour), hour_cos: Math.cos(hour),
    season_sin: Math.sin(season), season_cos: Math.cos(season), latitude: lat, longitude: lon,
  });
  // Complete windows only. The fitted imputer's missing indicators are all zero.
  const x = meta.features.map(key => Math.fround(row[key]));
  const score = meta.weights.reduce((sum,w,i) => sum+w*((x[i] ?? 0)-meta.mean[i])/meta.scale[i],meta.intercept);
  let sum = 0;
  for (const offset of meta.offsets) {
    let pos = offset;
    while (trees.readInt8(pos) >= 0) {
      const value = x[trees.readInt8(pos)] ?? 0;
      pos = value <= trees.readDoubleLE(pos+1) ? pos+13 : offset+trees.readInt32LE(pos+9);
    }
    sum += trees.readDoubleLE(pos+1);
  }
  const rf = sum/meta.offsets.length;
  const rad = Math.PI/180;
  let nearest, distance = Infinity;
  for (const [name,site] of Object.entries(meta.locations)) {
    const d = 12742*Math.asin(Math.sqrt(Math.sin((lat-site.latitude)*rad/2)**2+
      Math.cos(lat*rad)*Math.cos(site.latitude*rad)*Math.sin((lon-site.longitude)*rad/2)**2));
    if (d < distance) { nearest=name; distance=d; }
  }
  const benchmark = report.splits.test.city_wise.find(s=>s.site===nearest);
  return {
    version: meta.version, runtime: 'Node', experimental: true, target: meta.target,
    as_of: hourly.time[23], target_end: new Date(times[23]+21600000).toISOString(),
    rain_probability: { random_forest: rf, logistic_regression: 1/(1+Math.exp(-score)) },
    threshold: meta.threshold, ml_rain_signal: rf >= meta.threshold, persistence_event: row.rain_6h >= 1,
    nearest_training_site: nearest, distance_km: Math.round(distance*10)/10,
    anomalies: distance <= 10 ? describe(trees, meta.references[nearest][local.getUTCMonth()+1], row) : null,
    site_benchmark: benchmark && { site: nearest, label: benchmark.label, ...benchmark.random_forest },
  };
}
