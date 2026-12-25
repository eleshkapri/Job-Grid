import { getDb } from '../config/database.js';
import { safeJsonParseArray } from '../utils/security.js';

function formatProfileRow(profile, user) {
  if (!profile) return null;
  return {
    id: profile.id,
    user_id: profile.user_id,
    name: user?.name || '',
    email: user?.email || '',
    phone: profile.phone || '',
    location: profile.location || '',
    preferred_location: profile.preferred_location || '',
    remote_only: Boolean(profile.remote_only),
    headline: profile.headline || '',
    summary: profile.summary || '',
    skills: safeJsonParseArray(profile.skills),
    experience: safeJsonParseArray(profile.experience),
    education: safeJsonParseArray(profile.education),
    has_resume: Boolean(profile.resume_path),
    resume_original_name: profile.resume_original_name || '',
    resume_mime: profile.resume_mime || '',
    linkedin_url: profile.linkedin_url || '',
    portfolio_url: profile.portfolio_url || '',
    updated_at: profile.updated_at || null,
  };
}

export const ProfileModel = {
  ensureRow(userId) {
    const db = getDb();
    const existing = db.prepare('SELECT id FROM profiles WHERE user_id = ?').get(userId);
    if (!existing) {
      db.prepare('INSERT INTO profiles (user_id) VALUES (?)').run(userId);
    }
  },

  getRawByUserId(userId) {
    this.ensureRow(userId);
    return getDb().prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId);
  },

  getFullByUserId(userId) {
    const db = getDb();
    const user = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(userId);
    const profile = this.getRawByUserId(userId);
    return formatProfileRow(profile, user);
  },

  update(userId, fields) {
    this.ensureRow(userId);
    getDb()
      .prepare(`
        UPDATE profiles
        SET phone = ?, location = ?, preferred_location = ?, remote_only = ?,
            headline = ?, summary = ?, skills = ?, experience = ?,
            education = ?, linkedin_url = ?, portfolio_url = ?, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `)
      .run(
        fields.phone || null,
        fields.location || null,
        fields.preferred_location || null,
        fields.remote_only ? 1 : 0,
        fields.headline || null,
        fields.summary || null,
        JSON.stringify(fields.skills || []),
        JSON.stringify(fields.experience || []),
        JSON.stringify(fields.education || []),
        fields.linkedin_url || null,
        fields.portfolio_url || null,
        userId
      );
    return this.getFullByUserId(userId);
  },

  updateOptimization(userId, { headline, summary, skills }) {
    this.ensureRow(userId);
    getDb()
      .prepare(`
        UPDATE profiles
        SET headline = ?, summary = ?, skills = ?, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `)
      .run(headline, summary, JSON.stringify(skills), userId);
    return this.getFullByUserId(userId);
  },

  updateResume(userId, { storedFilename, originalName, mime }) {
    this.ensureRow(userId);
    const prev = getDb()
      .prepare('SELECT resume_path FROM profiles WHERE user_id = ?')
      .get(userId);

    getDb()
      .prepare(`
        UPDATE profiles
        SET resume_path = ?, resume_original_name = ?, resume_mime = ?, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `)
      .run(storedFilename, originalName, mime, userId);

    return {
      previousFilename: prev?.resume_path || null,
      profile: this.getFullByUserId(userId),
    };
  },
};
