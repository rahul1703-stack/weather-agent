/**
 * Phase 9 Assistant API Routes
 * GET  /api/assistant/status — Reports configured LLM provider availability & supported languages.
 * POST /api/assistant/chat   — Answers conversational disaster intelligence, multilingual guidance,
 *                              and simulation explanation queries grounded in real backend data.
 */

import express from 'express';
import { assembleHazardAssessment } from '../services/hazardAssessment.js';
import { generateAssistantReply, getAssistantStatus } from '../services/assistantService.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

router.get('/status', (req, res) => {
  res.json(getAssistantStatus());
});

router.post('/chat', async (req, res) => {
  try {
    const body = req.body || {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }
    if (message.length > 1200) {
      return res.status(400).json({ error: 'Message exceeds 1200 characters' });
    }

    const mode = body.mode === 'simulation' && body.simulation ? 'simulation' : 'live';
    const rawLat = Number.parseFloat(body.lat);
    const rawLon = Number.parseFloat(body.lon);
    const hasCoords =
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLon) &&
      rawLat >= -90 &&
      rawLat <= 90 &&
      rawLon >= -180 &&
      rawLon <= 180;
    const countryCode = typeof body.country_code === 'string' ? body.country_code : '';

    let weather = null;
    let assessment = null;

    if (mode === 'live' && hasCoords) {
      const assembled = await assembleHazardAssessment({
        lat: rawLat,
        lon: rawLon,
        countryCode,
      });
      weather = assembled.weather;
      assessment = assembled.payload;
    }

    const result = await generateAssistantReply({
      message,
      language: body.language || 'en',
      history: body.history,
      userProfile: body.userProfile || 'general',
      mode,
      viewContext: typeof body.viewContext === 'string' ? body.viewContext : 'dashboard',
      savedLocations: Array.isArray(body.savedLocations) ? body.savedLocations : [],
      location: {
        name: body.locationName || (hasCoords ? 'Selected coordinates' : 'Simulation sandbox'),
        country_code: countryCode,
        latitude: hasCoords ? rawLat : null,
        longitude: hasCoords ? rawLon : null,
      },
      weather,
      assessment,
      simulation: mode === 'simulation' ? body.simulation : null,
    });

    res.json(result);
  } catch (error) {
    logger.error('Assistant chat error:', error.message);
    res.status(500).json({ error: 'Failed to generate assistant response' });
  }
});

export default router;
