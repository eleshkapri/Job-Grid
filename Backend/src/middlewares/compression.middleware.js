import zlib from 'zlib';

const MIN_COMPRESS_BYTES = 1024;
const COMPRESSIBLE_RE = /^(application\/json|text\/|application\/javascript|image\/svg\+xml)/i;
const SENSITIVE_PATHS = ['/api/auth', '/api/admin/login'];

function pickEncoding(acceptEncodingHeader) {
  const header = String(acceptEncodingHeader || '').toLowerCase();
  if (header.includes('br')) return 'br';
  if (header.includes('gzip')) return 'gzip';
  return null;
}

/**
 * Zero-dependency Brotli (with gzip fallback) response compression middleware.
 * Skips auth/secret-sensitive routes (BREACH defense), no-store downloads, and small payloads.
 */
export function compressionMiddleware(req, res, next) {
  if (req.method === 'HEAD') return next();
  const encoding = pickEncoding(req.headers['accept-encoding']);
  if (!encoding) return next();

  const pathOnly = String(req.originalUrl || req.path || '').split('?')[0].toLowerCase();
  if (SENSITIVE_PATHS.some((p) => pathOnly.startsWith(p))) {
    return next();
  }

  const origSend = res.send.bind(res);

  res.send = function compressedSend(body) {
    if (res.headersSent || res.getHeader('Content-Encoding')) {
      return origSend(body);
    }

    const cacheControl = String(res.getHeader('Cache-Control') || '').toLowerCase();
    if (cacheControl.includes('no-transform') || cacheControl.includes('no-store')) {
      return origSend(body);
    }

    const contentType = String(res.getHeader('Content-Type') || '');
    if (!COMPRESSIBLE_RE.test(contentType)) {
      return origSend(body);
    }

    let buf;
    if (Buffer.isBuffer(body)) {
      buf = body;
    } else if (typeof body === 'string') {
      buf = Buffer.from(body, 'utf8');
    } else {
      return origSend(body);
    }

    if (buf.length < MIN_COMPRESS_BYTES) {
      return origSend(body);
    }

    try {
      const compressed =
        encoding === 'br'
          ? zlib.brotliCompressSync(buf, {
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
            })
          : zlib.gzipSync(buf, { level: 6 });

      res.setHeader('Content-Encoding', encoding);
      res.setHeader('Vary', 'Accept-Encoding');
      res.removeHeader('Content-Length');
      return origSend(compressed);
    } catch {
      return origSend(body);
    }
  };

  return next();
}
