import { getDb } from '../config/database.js';

const PUBLIC_USER_COLS = 'id, email, name, role, is_active, created_at';

export const UserModel = {
  findByEmailWithPassword(email) {
    return getDb()
      .prepare('SELECT id, email, password_hash, name, role, is_active, created_at FROM users WHERE email = ?')
      .get(email);
  },

  findPublicById(id) {
    return getDb()
      .prepare(`SELECT ${PUBLIC_USER_COLS} FROM users WHERE id = ?`)
      .get(id);
  },

  existsByEmail(email, excludeUserId = null) {
    if (excludeUserId !== null) {
      return Boolean(
        getDb().prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(email, excludeUserId)
      );
    }
    return Boolean(getDb().prepare('SELECT 1 FROM users WHERE email = ?').get(email));
  },

  create({ email, passwordHash, name, role = 'user' }) {
    const db = getDb();
    const tx = db.transaction(() => {
      const result = db
        .prepare('INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)')
        .run(email, passwordHash, name, role);
      const userId = Number(result.lastInsertRowid);
      db.prepare('INSERT INTO profiles (user_id) VALUES (?)').run(userId);
      return this.findPublicById(userId);
    });
    return tx();
  },

  updateBasic(id, { name, email }) {
    const db = getDb();
    if (name !== undefined) {
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, id);
    }
    if (email !== undefined) {
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, id);
    }
    return this.findPublicById(id);
  },

  updatePasswordHash(id, passwordHash) {
    getDb().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id);
  },

  listWithCounts({ search = '', limit = 100, offset = 0 } = {}) {
    // Aggregate LEFT JOINs avoid correlated per-row subqueries (N+1)
    let query = `
      SELECT u.id, u.name, u.email, u.role, u.is_active, u.created_at,
        COALESCE(app_counts.cnt, 0) AS application_count,
        COALESCE(rep_counts.cnt, 0) AS report_count
      FROM users u
      LEFT JOIN (
        SELECT user_id, COUNT(*) AS cnt FROM applications GROUP BY user_id
      ) app_counts ON app_counts.user_id = u.id
      LEFT JOIN (
        SELECT user_id, COUNT(*) AS cnt FROM ats_reports GROUP BY user_id
      ) rep_counts ON rep_counts.user_id = u.id
    `;
    const params = [];
    if (search) {
      const pattern = `%${search.toLowerCase()}%`;
      query += ' WHERE LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ?';
      params.push(pattern, pattern);
    }
    query += ' ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?';
    params.push(Math.min(Math.max(1, Number(limit) || 100), 100), Math.max(0, Number(offset) || 0));
    return getDb().prepare(query).all(...params);
  },

  setActiveStatus(id, isActive) {
    getDb().prepare('UPDATE users SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, id);
    return this.findPublicById(id);
  },

  countAll() {
    return getDb().prepare('SELECT COUNT(*) AS count FROM users').get().count;
  },

  countActive() {
    return getDb().prepare('SELECT COUNT(*) AS count FROM users WHERE is_active = 1').get().count;
  },

  countAdmins() {
    return getDb().prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get().count;
  },
};
