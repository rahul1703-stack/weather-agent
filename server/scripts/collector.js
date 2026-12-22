// Local administration only. Collection and backfill use their existing scripts.
import {
  addCollectorLocation, closeCollectorDatabase, getCollectorStatus,
  getRawObservations, getTrainingRows,
} from '../src/services/dataCollector.js';

function escapeCsvCell(value) {
  if (value == null) return '';
  let str = String(value);
  // Prevent CSV formula injection when opened in spreadsheets
  if (/^[=+\-@\t\r]/.test(str) && typeof value === 'string') {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function rowsToCsv(rows) {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }
  return lines.join('\n');
}

function integer(value, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Error('Expected an integer from 1 to ' + max);
  return n;
}

function run(command, args) {
  if (command === 'status') return getCollectorStatus();
  if (command === 'preview') return getRawObservations({ limit: integer(args[0] ?? 12, 100) });
  if (command === 'add') {
    const [name, lat, lon, countryCode = ''] = args;
    const latitude = Number(lat);
    const longitude = Number(lon);
    if (!name?.trim() || name.length > 80 || !lat?.trim() || !lon?.trim() ||
        !(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) || !/^[a-z]{0,4}$/i.test(countryCode)) {
      throw new Error('Expected name, latitude, longitude and optional country code');
    }
    return addCollectorLocation({ name, latitude, longitude, countryCode });
  }
  if (command === 'export') {
    const [dataset, format = 'csv', size = 5000, lead] = args;
    if (!['observations', 'training'].includes(dataset) || !['csv', 'jsonl'].includes(format)) {
      throw new Error('Specify observations or training, then csv or jsonl');
    }
    const limit = integer(size, 50000);
    const leadHours = lead == null ? null : integer(lead, 168);
    const rows = dataset === 'observations' ? getRawObservations({ limit }) : getTrainingRows({ limit, leadHours });
    return format === 'csv' ? rowsToCsv(rows) : rows.map(row => JSON.stringify(row)).join('\n');
  }
  throw new Error('Usage: node scripts/collector.js status | preview [limit] | add name lat lon [country] | export observations|training [csv|jsonl] [limit] [leadHours]');
}

try {
  const output = run(process.argv[2], process.argv.slice(3));
  console.log(typeof output === 'string' ? output : JSON.stringify(output, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  closeCollectorDatabase();
}
