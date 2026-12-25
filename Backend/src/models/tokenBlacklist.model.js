import { getDb } from '../config/database.js';

export const TokenBlacklistModel = {
  revoke(tokenDigest, expiresAtSec) {
    const db = getDb();
    db.prepare(`
      INSERT OR IGNORE INTO token_blacklist (token_digest, expires_at)
      VALUES (?, ?)
    `).run(tokenDigest, expiresAtSec);

    // Opportunistic expired token cleanup
    const nowSec = Math.floor(Date.now() / 1000);
    db.prepare('DELETE FROM token_blacklist WHERE expires_at < ?').run(nowSec);
  },

  isRevoked(tokenDigest) {
    const row = getDb()
      .prepare('SELECT 1 FROM token_blacklist WHERE token_digest = ?')
      .get(tokenDigest);
    return Boolean(row);
  },
};
