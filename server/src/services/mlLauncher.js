/**
 * Local FastAPI ML Supervisor
 * Ensures the Python FastAPI service (`ml/api.py`) starts cleanly alongside Express
 * when running locally and shuts down on exit, while allowing external deployments
 * or `DISABLE_ML_PROCESS=1` environments to bypass spawning.
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const ROOT_DIR = fileURLToPath(new URL('../../..', import.meta.url));
const ML_DIR = path.join(ROOT_DIR, 'ml');
const API_SCRIPT = path.join(ML_DIR, 'api.py');
const VENV_PYTHON_WIN = path.join(ML_DIR, '.venv', 'Scripts', 'python.exe');
const VENV_PYTHON_NIX = path.join(ML_DIR, '.venv', 'bin', 'python');

let child = null;

async function isHealthy(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(700) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function startMlService() {
  if (process.env.DISABLE_ML_PROCESS === '1') return null;

  let parsed;
  try {
    parsed = new URL(config.mlServiceUrl);
  } catch {
    return null;
  }

  const isLocal = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  if (!isLocal || !fs.existsSync(API_SCRIPT)) return null;

  if (await isHealthy(config.mlServiceUrl)) {
    logger.info(`ML service already active at ${config.mlServiceUrl}`);
    return null;
  }

  const pythonBin = fs.existsSync(VENV_PYTHON_WIN)
    ? VENV_PYTHON_WIN
    : fs.existsSync(VENV_PYTHON_NIX)
      ? VENV_PYTHON_NIX
      : null;

  if (!pythonBin) {
    logger.warn('ML virtual environment not found; Node will use rule-based fallback.');
    return null;
  }

  const port = parsed.port || '8001';
  child = spawn(pythonBin, [API_SCRIPT], {
    cwd: ML_DIR,
    env: {
      ...process.env,
      ML_HOST: parsed.hostname,
      ML_PORT: port,
      PYTHONPATH: ML_DIR,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stderr?.on('data', (chunk) => {
    const line = chunk.toString().trim();
    if (/Uvicorn running|Application startup complete/i.test(line)) {
      logger.info(`ML FastAPI ready on ${parsed.hostname}:${port}`);
    } else if (/error|traceback|exception/i.test(line)) {
      logger.warn(`ML FastAPI stderr: ${line.slice(0, 240)}`);
    }
  });

  child.on('exit', (code) => {
    if (code && code !== 0) {
      logger.warn(`ML FastAPI exited with code ${code}; fallback active until restarted.`);
    }
    child = null;
  });

  const onExit = () => stopMlService();
  const onSignal = () => {
    stopMlService();
    process.exit(0);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  process.once('exit', onExit);

  logger.info(`Spawned local ML FastAPI supervisor on ${parsed.hostname}:${port}`);
  return child;
}

export function stopMlService() {
  if (!child || child.killed) {
    child = null;
    return;
  }
  const proc = child;
  child = null;
  try {
    if (process.platform === 'win32' && proc.pid) {
      spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    // Ignore shutdown error
  }
}
