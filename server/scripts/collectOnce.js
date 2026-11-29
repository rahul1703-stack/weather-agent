import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getCollectorStatus,
  getRawObservations,
  getTrainingRows,
  runCollectionPass,
  closeCollectorDatabase,
} from '../src/services/dataCollector.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

function toCsv(rows) {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const escape = (val) => {
    if (val == null) return '';
    let s = String(val);
    if (/^[=+\-@\t\r]/.test(s) && typeof val === 'string') s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
}

const exportFlag = process.argv.includes('--export');

try {
  const summary = await runCollectionPass();
  const status = getCollectorStatus();

  if (exportFlag) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const obsRows = getRawObservations({ limit: 50000 });
    const trainRows = getTrainingRows({ limit: 50000 });
    fs.writeFileSync(path.join(DATA_DIR, 'observations.csv'), toCsv(obsRows), 'utf8');
    fs.writeFileSync(path.join(DATA_DIR, 'training_pairs.csv'), toCsv(trainRows), 'utf8');
  }

  console.log(JSON.stringify({ summary, observationsCount: status.observationsCount, forecastsCount: status.forecastsCount, labeledTrainingPairs: status.labeledTrainingPairs, dbSizeKB: status.dbSizeKB }));
  closeCollectorDatabase();
  process.exitCode = summary.failures === summary.locationsCount ? 1 : 0;
} catch (err) {
  console.error('collectOnce failed:', err.message);
  closeCollectorDatabase();
  process.exitCode = 1;
}
