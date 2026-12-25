import crypto from 'crypto';
import { performance } from 'perf_hooks';
import { recordRequestMetric } from '../services/metrics.service.js';
import { logger } from '../utils/logger.js';

const REQUEST_ID_RE = /^[a-zA-Z0-9._-]{8,64}$/;
const TRACEPARENT_RE = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;

function resolveTraceContext(headerVal) {
  const match = TRACEPARENT_RE.exec(String(headerVal || '').trim());
  const traceId = match ? match[1].toLowerCase() : crypto.randomBytes(16).toString('hex');
  const spanId = crypto.randomBytes(8).toString('hex');
  return {
    traceId,
    spanId,
    traceparent: `00-${traceId}-${spanId}-01`,
  };
}

/**
 * Attaches X-Request-Id and W3C traceparent headers, records bounded p50/p95/p99 latency
 * metrics, and emits redacted structured JSON logs for API requests.
 */
export function observabilityMiddleware(req, res, next) {
  const incomingId = String(req.headers['x-request-id'] || '').trim();
  const requestId = REQUEST_ID_RE.test(incomingId) ? incomingId : crypto.randomUUID();
  const trace = resolveTraceContext(req.headers.traceparent);

  req.requestId = requestId;
  req.traceId = trace.traceId;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('traceparent', trace.traceparent);

  const startedAt = performance.now();

  res.on('finish', () => {
    const durationMs = Number((performance.now() - startedAt).toFixed(2));
    const pathOnly = String(req.originalUrl || req.path || '/').split('?')[0];

    if (pathOnly.startsWith('/api/')) {
      recordRequestMetric({
        method: req.method,
        path: pathOnly,
        statusCode: res.statusCode,
        durationMs,
      });
    }

    if (res.statusCode >= 500 || durationMs >= 300) {
      logger.warn('http_request', {
        reqId: requestId,
        traceId: trace.traceId,
        method: req.method,
        path: pathOnly,
        status: res.statusCode,
        durationMs,
      });
    } else if (pathOnly.startsWith('/api/')) {
      logger.info('http_request', {
        reqId: requestId,
        traceId: trace.traceId,
        method: req.method,
        path: pathOnly,
        status: res.statusCode,
        durationMs,
      });
    }
  });

  next();
}
