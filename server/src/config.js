import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

/**
 * Global configuration object loaded from environment variables
 */
export const config = {
  port: process.env.PORT || 3001,
  nodeEnv: process.env.NODE_ENV || 'development',
  apiKeys: {
    openWeatherMap: process.env.OPENWEATHERMAP_API_KEY,
    nvidia: process.env.NVIDIA_API_KEY,
    groq: process.env.GROQ_API_KEY,
    indianApi: process.env.INDIAN_API_KEY,
    accuWeather: process.env.ACCUWEATHER_API_KEY,
  },
  mlServiceUrl: (process.env.ML_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/+$/, ''),
  mlTimeoutMs: Math.max(500, Number(process.env.ML_TIMEOUT_MS || 2500)),
  cacheTTL: {
    weather: 600000,
    geocoding: 3600000,
    hazards: 300000,
    indianWeather: 600000,
    marine: 600000,
    accuWeather: 1800000,
    ml: 300000,
  }
};
