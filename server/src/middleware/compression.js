import { constants as zlibConstants, brotliCompress, gzip } from 'node:zlib';
import { promisify } from 'node:util';

const brotliAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const MIN_COMPRESS_BYTES = 1024;
const COMPRESSIBLE_TYPE_RE = /(?:text\/|application\/(?:json|javascript|xml)|image\/svg\+xml)/i;

function pickEncoding(acceptEncoding = '') {
  const header = String(acceptEncoding).toLowerCase();
  if (!header) return null;
  if (/\bbr\b(?!\s*;\s*q\s*=\s*0(?:\.0+)?\b)/.test(header)) return 'br';
  if (/\bgzip\b(?!\s*;\s*q\s*=\s*0(?:\.0+)?\b)/.test(header)) return 'gzip';
  return null;
}

/**
 * Lightweight Express 5 compression middleware using Node's built-in zlib
 * (Brotli preferred, gzip fallback) for JSON and text payloads >= 1 KB.
 */
export function createCompressionMiddleware() {
  return (req, res, next) => {
    if (req.method === 'HEAD') return next();

    const encoding = pickEncoding(req.headers['accept-encoding']);
    if (!encoding) return next();

    const origSend = res.send.bind(res);

    res.send = function compressedSend(body) {
      if (
        res.headersSent ||
        res.getHeader('Content-Encoding') ||
        res.getHeader('x-no-compression') ||
        res.statusCode < 200 ||
        res.statusCode === 204 ||
        res.statusCode === 304
      ) {
        return origSend(body);
      }

      if (body == null) return origSend(body);

      const contentType = String(res.getHeader('Content-Type') || '');
      if (contentType && !COMPRESSIBLE_TYPE_RE.test(contentType)) {
        return origSend(body);
      }

      const isString = typeof body === 'string';
      if (!isString && !Buffer.isBuffer(body)) {
        return origSend(body);
      }

      const buf = isString ? Buffer.from(body, 'utf8') : body;
      if (buf.length < MIN_COMPRESS_BYTES) {
        return origSend(body);
      }

      if (isString && !contentType) {
        res.type('html');
      }

      res.vary('Accept-Encoding');

      const compressPromise = encoding === 'br'
        ? brotliAsync(buf, {
            params: {
              [zlibConstants.BROTLI_PARAM_QUALITY]: 4,
              [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
            },
          })
        : gzipAsync(buf, { level: 6 });

      compressPromise
        .then((compressed) => {
          if (res.writableEnded || res.headersSent) return;
          res.removeHeader('Content-Length');
          res.setHeader('Content-Encoding', encoding);
          res.setHeader('Content-Length', compressed.length);
          origSend(compressed);
        })
        .catch(() => {
          if (!res.writableEnded && !res.headersSent) {
            origSend(body);
          }
        });

      return res;
    };

    next();
  };
}
