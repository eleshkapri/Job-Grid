import { getDb } from '../config/database.js';
import { hashClientIp, sanitizeText } from '../utils/security.js';

export const SecurityEventModel = {
  record({ category, method, path, statusCode, ip, reason = '' }) {
    try {
      getDb()
        .prepare(`
          INSERT INTO security_events (category, method, path, status_code, ip_hash, reason)
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .run(
          sanitizeText(category, 80) || 'Suspicious path',
          sanitizeText(method, 10) || 'GET',
          sanitizeText(path, 200) || '/',
          Number.isInteger(statusCode) ? statusCode : 400,
          hashClientIp(ip),
          sanitizeText(reason, 200) || null
        );
    } catch {
      // Telemetry logging must never crash request handling
    }
  },

  getAggregateSnapshot() {
    const db = getDb();
    const categories = db
      .prepare(`
        SELECT category, COUNT(*) AS count, MAX(created_at) AS last_seen
        FROM security_events
        GROUP BY category
        ORDER BY count DESC, category ASC
      `)
      .all();

    const totalRow = db.prepare('SELECT COUNT(*) AS total FROM security_events').get();
    const last24hRow = db
      .prepare("SELECT COUNT(*) AS total FROM security_events WHERE created_at >= datetime('now', '-1 day')")
      .get();

    const recent = db
      .prepare(`
        SELECT id, category, method, status_code, created_at
        FROM security_events
        ORDER BY id DESC
        LIMIT 8
      `)
      .all();

    return {
      totalEvents: totalRow.total || 0,
      last24hEvents: last24hRow.total || 0,
      categories,
      recent,
    };
  },
};
