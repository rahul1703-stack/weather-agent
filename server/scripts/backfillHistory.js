import { backfillHistoricalObservations, getCollectorStatus } from '../src/services/dataCollector.js';

const argDays = Number.parseInt(process.argv[2], 10);
const days = Number.isNaN(argDays) ? 30 : argDays;

try {
  const result = await backfillHistoricalObservations(days);
  const status = getCollectorStatus();
  console.log(JSON.stringify({ backfill: result, observationsCount: status.observationsCount, dbSizeKB: status.dbSizeKB }));
  process.exit(0);
} catch (err) {
  console.error('backfillHistory failed:', err.message);
  process.exit(1);
}
