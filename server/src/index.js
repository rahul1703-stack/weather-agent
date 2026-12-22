import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { logger } from './utils/logger.js';
import { createRateLimiter } from './utils/rateLimiter.js';
import weatherRouter from './routes/weather.js';
import geocodingRouter from './routes/geocoding.js';
import hazardsRouter from './routes/hazards.js';
import indianWeatherRouter from './routes/indianWeather.js';
import marineRouter from './routes/marine.js';
import accuWeatherRouter from './routes/accuWeather.js';
import mapRouter from './routes/map.js';
import collectorRouter from './routes/collector.js';
import intelligenceRouter from './routes/intelligence.js';
import assistantRouter from './routes/assistant.js';
import { startDataCollector } from './services/dataCollector.js';
import { startMlService } from './services/mlLauncher.js';

const app = express();
app.disable('x-powered-by');

// Baseline security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self)');
  next();
});

// Origin-aware CORS (allows configured origins or localhost in dev; blocks arbitrary cross-site origins in prod)
const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      if (config.nodeEnv !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);
import { createCompressionMiddleware } from './middleware/compression.js';

app.use(createCompressionMiddleware());
app.use(express.json({ limit: '32kb' }));

// Rate limiting with headroom for map tile bursts
app.use(createRateLimiter({ windowMs: 900000, maxRequests: 1500 }));

// Routes
app.use('/api/weather', weatherRouter);
app.use('/api/geocoding', geocodingRouter);
app.use('/api/hazards', hazardsRouter);
app.use('/api/indian-weather', indianWeatherRouter);
app.use('/api/marine', marineRouter);
app.use('/api/accuweather', accuWeatherRouter);
app.use('/api/map', mapRouter);
app.use('/api/collector', collectorRouter);
app.use('/api/intelligence', intelligenceRouter);
app.use('/api/assistant', assistantRouter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// Global error handler
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(config.port, () => {
  logger.info(`SkyGuard API server running on port ${config.port}`);
  void startMlService();
  if (process.env.DISABLE_ML_COLLECTOR !== '1') {
    startDataCollector();
  }
});
