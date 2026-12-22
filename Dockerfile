# Multi-runtime container for SkyGuard Express API + Python FastAPI ML (india-v2)
FROM node:22-bookworm-slim AS node_base

FROM python:3.12-slim-bookworm

# Runtime OpenMP library used by scikit-learn/scipy
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 \
  && rm -rf /var/lib/apt/lists/*

# Copy Node 22 runtime + npm from official node_base image
COPY --from=node_base /usr/local/bin/node /usr/local/bin/node
COPY --from=node_base /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -sf /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -sf /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

WORKDIR /app

# Install Python ML dependencies into isolated /opt/ml-venv (cached layer)
COPY ml/requirements.txt ./ml/requirements.txt
RUN python -m venv /opt/ml-venv \
  && /opt/ml-venv/bin/pip install --no-cache-dir --upgrade pip \
  && /opt/ml-venv/bin/pip install --no-cache-dir -r ml/requirements.txt

# Install Node backend dependencies cleanly (cached layer)
COPY server/package*.json ./server/
RUN npm ci --prefix server --omit=dev

# Copy backend source + FastAPI Python scripts + india-v2 trained artifacts
COPY server ./server
COPY ml/*.py ./ml/
COPY ml/artifacts/india-v2 ./ml/artifacts/india-v2

ENV NODE_ENV=production \
    PORT=3001 \
    ML_PYTHON_PATH=/opt/ml-venv/bin/python \
    ML_SERVICE_URL=http://127.0.0.1:8001 \
    DISABLE_ML_COLLECTOR=1 \
    OMP_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    NUMEXPR_NUM_THREADS=1

EXPOSE 3001

CMD ["node", "server/src/index.js"]
