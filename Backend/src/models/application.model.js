import { getDb } from '../config/database.js';

export const ApplicationModel = {
  listByUser(userId, { status, search } = {}) {
    let query = 'SELECT * FROM applications WHERE user_id = ?';
    const params = [userId];

    if (status && status !== 'all') {
      query += ' AND LOWER(status) = ?';
      params.push(status);
    }

    if (search) {
      const pattern = `%${search.toLowerCase()}%`;
      query += ' AND (LOWER(job_title) LIKE ? OR LOWER(company) LIKE ? OR LOWER(COALESCE(source, \'\')) LIKE ?)';
      params.push(pattern, pattern, pattern);
    }

    query += ' ORDER BY applied_at DESC, id DESC';
    return getDb().prepare(query).all(...params);
  },

  findById(id) {
    return getDb().prepare('SELECT * FROM applications WHERE id = ?').get(id);
  },

  findByIdAndUser(id, userId) {
    return getDb()
      .prepare('SELECT * FROM applications WHERE id = ? AND user_id = ?')
      .get(id, userId);
  },

  create(userId, { job_title, company, source, source_url, status, notes }) {
    const result = getDb()
      .prepare(`
        INSERT INTO applications (user_id, job_title, company, source, source_url, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(userId, job_title, company, source, source_url || null, status, notes || null);
    return this.findById(Number(result.lastInsertRowid));
  },

  updateOwned(id, userId, { status, notes }) {
    const updates = [];
    const params = [];

    if (status !== undefined) {
      updates.push('status = ?');
      params.push(status);
    }
    if (notes !== undefined) {
      updates.push('notes = ?');
      params.push(notes);
    }

    if (updates.length > 0) {
      updates.push('updated_at = CURRENT_TIMESTAMP');
      params.push(id, userId);
      getDb()
        .prepare(`UPDATE applications SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`)
        .run(...params);
    }
    return this.findByIdAndUser(id, userId);
  },

  deleteOwned(id, userId) {
    const info = getDb()
      .prepare('DELETE FROM applications WHERE id = ? AND user_id = ?')
      .run(id, userId);
    return info.changes > 0;
  },

  getSummaryByUser(userId) {
    const rows = getDb()
      .prepare('SELECT LOWER(status) AS status, COUNT(*) AS count FROM applications WHERE user_id = ? GROUP BY LOWER(status)')
      .all(userId);
    const byStatus = { applied: 0, reviewing: 0, interview: 0, offer: 0, rejected: 0 };
    let total = 0;
    for (const row of rows) {
      if (row.status in byStatus) byStatus[row.status] = row.count;
      total += row.count;
    }

    const bySource = getDb()
      .prepare("SELECT COALESCE(NULLIF(source, ''), 'Manual') AS source, COUNT(*) AS count FROM applications WHERE user_id = ? GROUP BY source ORDER BY count DESC")
      .all(userId);

    return { total, byStatus, bySource };
  },

  countAll() {
    return getDb().prepare('SELECT COUNT(*) AS count FROM applications').get().count;
  },
};
