import { getDb } from '../config/database.js';
import { safeJsonParseArray } from '../utils/security.js';

function safeParseObject(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function hydrateReport(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    company: row.company || '',
    job_url: row.job_url || '',
    job_description: row.job_description,
    self_description: row.self_description || '',
    used_resume_name: row.used_resume_name || '',
    match_score: row.match_score,
    matched_skills: safeJsonParseArray(row.matched_skills),
    skill_gaps: safeJsonParseArray(row.skill_gaps),
    technical_questions: safeJsonParseArray(row.technical_questions),
    behavioral_questions: safeJsonParseArray(row.behavioral_questions),
    preparation_plan: safeJsonParseArray(row.preparation_plan),
    ats_checklist: safeJsonParseArray(row.ats_checklist),
    cold_emails: safeParseObject(row.cold_emails),
    tailored_pitch: row.tailored_pitch || '',
    created_at: row.created_at,
  };
}

export const AtsReportModel = {
  create(userId, payload) {
    const result = getDb()
      .prepare(`
        INSERT INTO ats_reports (
          user_id, title, company, job_url, job_description, self_description,
          used_resume_name, match_score, matched_skills, skill_gaps,
          technical_questions, behavioral_questions, preparation_plan,
          ats_checklist, cold_emails, tailored_pitch
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        userId,
        payload.title,
        payload.company || null,
        payload.job_url || null,
        payload.job_description,
        payload.self_description || null,
        payload.used_resume_name || null,
        payload.match_score,
        JSON.stringify(payload.matched_skills || []),
        JSON.stringify(payload.skill_gaps || []),
        JSON.stringify(payload.technical_questions || []),
        JSON.stringify(payload.behavioral_questions || []),
        JSON.stringify(payload.preparation_plan || []),
        JSON.stringify(payload.ats_checklist || []),
        JSON.stringify(payload.cold_emails || {}),
        payload.tailored_pitch || null
      );
    return this.findById(Number(result.lastInsertRowid));
  },

  findById(id) {
    const row = getDb().prepare('SELECT * FROM ats_reports WHERE id = ?').get(id);
    return hydrateReport(row);
  },

  listSummariesByUser(userId) {
    return getDb()
      .prepare(`
        SELECT id, title, company, match_score, used_resume_name, created_at
        FROM ats_reports
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT 30
      `)
      .all(userId);
  },

  deleteOwned(id, userId) {
    const info = getDb()
      .prepare('DELETE FROM ats_reports WHERE id = ? AND user_id = ?')
      .run(id, userId);
    return info.changes > 0;
  },

  countAll() {
    return getDb().prepare('SELECT COUNT(*) AS count FROM ats_reports').get().count;
  },
};
