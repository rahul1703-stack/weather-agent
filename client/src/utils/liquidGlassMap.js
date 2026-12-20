const mapCache = new Map();

/**
 * Pure Rounded-Rectangle Signed Distance Field (SDF) normal & lens displacement solver.
 * Exposed for unit verification in Node as well as Canvas PNG map generation in browser.
 */
export function computeLiquidSdfVector(x, y, width, height, radius) {
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(Math.max(4, radius), Math.floor(Math.min(width, height) / 2));
  const bx = Math.max(0, cx - r);
  const by = Math.max(0, cy - r);
  const bezel = Math.min(Math.max(16, r * 1.5), Math.min(cx, cy) * 0.58);

  const px = x + 0.5 - cx;
  const py = y + 0.5 - cy;
  const ax = Math.abs(px);
  const ay = Math.abs(py);
  const qx = Math.max(0, ax - bx);
  const qy = Math.max(0, ay - by);
  const sx = px < 0 ? -1 : 1;
  const sy = py < 0 ? -1 : 1;

  const outLen = Math.hypot(qx, qy);
  const inDist = Math.min(Math.max(ax - bx, ay - by), 0);
  const sd = outLen + inDist - r;
  const edgeDepth = Math.max(0, -sd);

  if (edgeDepth >= bezel) {
    return { r: 128, g: 128, edgeDepth };
  }

  const u = 1 - edgeDepth / bezel;
  const mag = u * u * (3 - 2 * u);

  let nx = 0;
  let ny = 0;
  if (qx > 0 || qy > 0) {
    const len = outLen || 1;
    nx = sx * (qx / len);
    ny = sy * (qy / len);
  } else {
    const distX = cx - ax;
    const distY = cy - ay;
    if (distX < distY) nx = sx;
    else ny = sy;
  }

  return {
    r: Math.max(0, Math.min(255, Math.round(128 - nx * mag * 127))),
    g: Math.max(0, Math.min(255, Math.round(128 - ny * mag * 127))),
    edgeDepth,
  };
}

/**
 * Generate a cached rounded-rectangle SDF displacement map PNG data URL.
 * Neutral rgb(128, 128, 128) in the center (zero distortion) and curved normals at the bezel.
 */
export function generateDisplacementMap(width, height, radius = 16) {
  if (typeof document === 'undefined') return '';
  const w = Math.max(48, Math.min(480, Math.round(width)));
  const h = Math.max(48, Math.min(480, Math.round(height)));
  const r = Math.min(Math.max(4, Math.round(radius)), Math.floor(Math.min(w, h) / 2));

  const key = `${w}x${h}r${r}`;
  if (mapCache.has(key)) return mapCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const vec = computeLiquidSdfVector(x, y, w, h, r);
      const idx = (y * w + x) * 4;
      data[idx] = vec.r;
      data[idx + 1] = vec.g;
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  if (mapCache.size > 48) {
    const oldest = mapCache.keys().next().value;
    mapCache.delete(oldest);
  }
  mapCache.set(key, url);
  return url;
}
