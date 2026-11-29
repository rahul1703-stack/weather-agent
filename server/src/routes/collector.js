import express from 'express';
import {
  addCollectorLocation,
  backfillHistoricalObservations,
  getCollectorStatus,
  getRawObservations,
  getTrainingRows,
  runCollectionPass,
} from '../services/dataCollector.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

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

/**
 * GET /api/collector/status
 * Returns tracked locations, observation counts, labeled pairs ready, and DB footprint.
 */
router.get('/status', (req, res) => {
  try {
    res.json(getCollectorStatus());
  } catch (error) {
    logger.error('Collector status error:', error.message);
    res.status(500).json({ error: 'Failed to read collector status' });
  }
});

/**
 * POST /api/collector/run
 * Triggers an immediate collection sweep across all active locations.
 */
router.post('/run', async (req, res) => {
  try {
    const summary = await runCollectionPass();
    res.json({ ok: true, summary });
  } catch (error) {
    logger.error('Manual collection run error:', error.message);
    res.status(500).json({ error: 'Collection pass failed' });
  }
});

/**
 * POST /api/collector/backfill
 * Backfills past N days (default 30, max 90) of hourly archive observations.
 */
router.post('/backfill', async (req, res) => {
  try {
    const rawDays = Number.parseInt(req.body?.days, 10);
    const days = Number.isNaN(rawDays) ? 30 : Math.max(1, Math.min(90, rawDays));
    const summary = await backfillHistoricalObservations(days);
    res.json({ ok: true, summary });
  } catch (error) {
    logger.error('Historical backfill error:', error.message);
    res.status(500).json({ error: 'Historical backfill failed' });
  }
});

/**
 * GET /api/collector/preview?limit=12
 * Returns recent collected observations as JSON for in-app preview.
 */
router.get('/preview', (req, res) => {
  try {
    const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 12));
    const rows = getRawObservations({ limit });
    res.json({ rows });
  } catch (error) {
    logger.error('Collector preview error:', error.message);
    res.status(500).json({ error: 'Failed to load data preview' });
  }
});

/**
 * POST /api/collector/locations
 * Adds a custom location to track continuously. Body: { name, latitude, longitude, countryCode? }
 */
router.post('/locations', (req, res) => {
  try {
    const { name, latitude, longitude, countryCode } = req.body || {};
    const lat = Number(latitude);
    const lon = Number(longitude);

    if (
      typeof name !== 'string' ||
      name.trim().length === 0 ||
      name.trim().length > 80 ||
      Number.isNaN(lat) ||
      Number.isNaN(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      return res.status(400).json({ error: 'Valid name (1–80 chars), latitude, and longitude are required' });
    }

    const cleanCountry = typeof countryCode === 'string' && /^[a-zA-Z]{0,4}$/.test(countryCode.trim())
      ? countryCode.trim()
      : '';

    const saved = addCollectorLocation({ name, latitude: lat, longitude: lon, countryCode: cleanCountry });
    res.status(201).json({ ok: true, location: saved });
  } catch (error) {
    logger.error('Add collector location error:', error.message);
    res.status(500).json({ error: 'Failed to add tracking location' });
  }
});

/**
 * GET /api/collector/export?dataset=training|observations&format=csv|jsonl&lead_hours=1&limit=5000
 * Downloads clean labeled training pairs or raw observations for LightGBM/XGBoost/PyTorch.
 */
router.get('/export', (req, res) => {
  try {
    const dataset = req.query.dataset === 'observations' ? 'observations' : 'training';
    const format = req.query.format === 'jsonl' ? 'jsonl' : 'csv';
    const limit = Math.max(1, Math.min(50000, Number.parseInt(req.query.limit, 10) || 5000));
    const leadHours = req.query.lead_hours != null ? Number.parseInt(req.query.lead_hours, 10) : null;

    if (leadHours != null && (Number.isNaN(leadHours) || leadHours < 1 || leadHours > 168)) {
      return res.status(400).json({ error: 'Invalid lead_hours parameter' });
    }

    const rows =
      dataset === 'observations'
        ? getRawObservations({ limit })
        : getTrainingRows({ leadHours, limit });

    if (format === 'jsonl') {
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="skyguard_${dataset}.jsonl"`);
      return res.send(rows.map((r) => JSON.stringify(r)).join('\n'));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="skyguard_${dataset}.csv"`);
    return res.send(rowsToCsv(rows));
  } catch (error) {
    logger.error('Collector export error:', error.message);
    res.status(500).json({ error: 'Failed to export dataset' });
  }
});

export default router;
