/**
 * Local & Container FastAPI ML Supervisor
 * Ensures the Python FastAPI service (`ml/api.py`) starts cleanly alongside Express
 * in local development AND single-container Docker deployments (e.g. Render), while
 * allowing external ML services (`ML_SERVICE_URL` != localhost) or `DISABLE_ML_PROCESS=1`
 * to bypass spawning.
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
const DOCKER_VENV_PYTHON = '/opt/ml-venv/bin/python';

let child = null;
let mlReady = false;
let mlBootPromise = null;

async function isHealthy(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(700) });
    return res.ok;
  } catch {
    return false;
  }
}

function canImportFastApi(pythonCmd) {
  try {
    const res = spawnSync(pythonCmd, ['-c', 'import fastapi, sklearn, joblib'], {
      stdio: 'ignore',
      timeout: 3000,
      windowsHide: true,
    });
    return res.status === 0;
  } catch {
    return false;
  }
}

export function resolvePythonBinary() {
  const configured = process.env.ML_PYTHON_PATH?.trim();
  if (configured && fs.existsSync(configured)) return configured;
  if (fs.existsSync(DOCKER_VENV_PYTHON)) return DOCKER_VENV_PYTHON;
  if (fs.existsSync(VENV_PYTHON_WIN)) return VENV_PYTHON_WIN;
  if (fs.existsSync(VENV_PYTHON_NIX)) return VENV_PYTHON_NIX;

  for (const candidate of ['python3', 'python']) {
    if (canImportFastApi(candidate)) return candidate;
  }
  return null;
}

/**
 * Wait briefly when a locally supervised ML process is still cold-starting so the
 * very first India request after server wake-up does not hit a premature fallback.
 */
export async function waitForLocalMlReady(maxWaitMs = 4500) {
  if (mlReady || !mlBootPromise) return mlReady;
  try {
    await Promise.race([
      mlBootPromise,
      new Promise((resolve) => setTimeout(resolve, Math.max(0, maxWaitMs))),
    ]);
  } catch {
    // Ignore wait failures; hybrid fallback handles offline ML
  }
  return mlReady;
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
    mlReady = true;
    logger.info(`ML service already active at ${config.mlServiceUrl}`);
    return null;
  }

  const pythonBin = resolvePythonBinary();
  if (!pythonBin) {
    logger.warn('ML Python runtime not found; Node will use rule-based fallback.');
    return null;
  }

  const port = parsed.port || '8001';
  mlReady = false;

  child = spawn(pythonBin, [API_SCRIPT], {
    cwd: ML_DIR,
    env: {
      ...process.env,
      ML_HOST: parsed.hostname,
      ML_PORT: port,
      PYTHONPATH: ML_DIR,
      OMP_NUM_THREADS: process.env.OMP_NUM_THREADS || '1',
      OPENBLAS_NUM_THREADS: process.env.OPENBLAS_NUM_THREADS || '1',
      MKL_NUM_THREADS: process.env.MKL_NUM_THREADS || '1',
      NUMEXPR_NUM_THREADS: process.env.NUMEXPR_NUM_THREADS || '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  mlBootPromise = (async () => {
    const start = Date.now();
    while (child && !child.killed && Date.now() - start < 15000) {
      if (await isHealthy(config.mlServiceUrl)) {
        mlReady = true;
        return true;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  })();

  child.stderr?.on('data', (chunk) => {
    const line = chunk.toString().trim();
    if (/Uvicorn running|Application startup complete/i.test(line)) {
      mlReady = true;
      logger.info(`ML FastAPI ready on ${parsed.hostname}:${port}`);
    } else if (/error|traceback|exception/i.test(line)) {
      logger.warn(`ML FastAPI stderr: ${line.slice(0, 240)}`);
    }
  });

  child.on('exit', (code) => {
    mlReady = false;
    mlBootPromise = null;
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

  logger.info(`Spawned local ML FastAPI supervisor on ${parsed.hostname}:${port} using ${pythonBin}`);
  return child;
}

export function stopMlService() {
  mlReady = false;
  mlBootPromise = null;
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
