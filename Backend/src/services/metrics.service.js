const MAX_SAMPLES = 500;
const samples = [];
const routeStats = new Map();
let totalRequests = 0;
let totalErrors = 0;

function normalizeRouteKey(method, path) {
  const clean = String(path || '/')
    .split('?')[0]
    .replace(/\/\d+(?=\/|$)/g, '/:id')
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/:uuid')
    .slice(0, 80);
  return `${String(method || 'GET').toUpperCase()} ${clean}`;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

export function recordRequestMetric({ method, path, statusCode, durationMs }) {
  const dur = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0;
  totalRequests += 1;
  if (statusCode >= 500) totalErrors += 1;

  samples.push(dur);
  if (samples.length > MAX_SAMPLES) {
    samples.shift();
  }

  const key = normalizeRouteKey(method, path);
  let bucket = routeStats.get(key);
  if (!bucket) {
    if (routeStats.size >= 80) {
      const oldest = routeStats.keys().next().value;
      if (oldest !== undefined) routeStats.delete(oldest);
    }
    bucket = { count: 0, errors: 0, durations: [] };
    routeStats.set(key, bucket);
  }
  bucket.count += 1;
  if (statusCode >= 500) bucket.errors += 1;
  bucket.durations.push(dur);
  if (bucket.durations.length > 60) {
    bucket.durations.shift();
  }
}

export function getMetricsSnapshot() {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);

  const routes = Array.from(routeStats.entries())
    .map(([route, stat]) => {
      const rs = [...stat.durations].sort((a, b) => a - b);
      return {
        route,
        count: stat.count,
        errors: stat.errors,
        p95Ms: percentile(rs, 95),
      };
    })
    .sort((a, b) => b.p95Ms - a.p95Ms || b.count - a.count)
    .slice(0, 8);

  return {
    totalRequests,
    errorCount: totalErrors,
    errorRatePct: totalRequests > 0 ? Number(((totalErrors / totalRequests) * 100).toFixed(2)) : 0,
    windowSize: sorted.length,
    avgMs: sorted.length > 0 ? Number((sum / sorted.length).toFixed(2)) : 0,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    slowestRoutes: routes,
  };
}

export function resetMetrics() {
  samples.length = 0;
  routeStats.clear();
  totalRequests = 0;
  totalErrors = 0;
}
