import { getDb } from '../config/database.js';
import { classifyPromptInput } from '../utils/promptGuard.js';
import { sanitizeMultilineText, sanitizeText } from '../utils/security.js';

export const EMBEDDING_DIMENSIONS = 256;
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'have', 'are',
  'was', 'were', 'will', 'into', 'about', 'using', 'over', 'more', 'also', 'our',
]);

function fnv1aHash(str, seed = 2166136261) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function tokenize(text) {
  const clean = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#./ -]/g, ' ');
  const raw = clean.split(/\s+/).filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  const tokens = [...raw];
  // Add bigrams for sharper semantic matching (e.g. "node js", "rest api", "system design")
  for (let i = 0; i + 1 < raw.length && tokens.length < 400; i += 1) {
    tokens.push(`${raw[i]}_${raw[i + 1]}`);
  }
  return tokens;
}

/**
 * Generates an L2-normalized 256-dim signed-projection embedding locally (zero external API keys).
 * Mirrors pgvector's vector(256) column shape for seamless cloud upgrade.
 */
export function embedText(text) {
  const vec = new Float32Array(EMBEDDING_DIMENSIONS);
  const tokens = tokenize(text);
  if (tokens.length === 0) return Array.from(vec);

  const counts = new Map();
  for (const t of tokens) counts.set(t, (counts.get(t) || 0) + 1);

  for (const [token, count] of counts.entries()) {
    const weight = 1 + Math.log(count);
    const idx = fnv1aHash(token) % EMBEDDING_DIMENSIONS;
    const sign = (fnv1aHash(token, 146959810) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  }

  let normSq = 0;
  for (let i = 0; i < vec.length; i += 1) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq) || 1;
  return Array.from(vec, (v) => Number((v / norm).toFixed(5)));
}

export function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function chunkText(rawText, { maxChars = 420, overlapChars = 60 } = {}) {
  const text = sanitizeMultilineText(rawText || '', 20000);
  if (!text) return [];
  if (text.length <= maxChars) return [text];

  const chunks = [];
  let start = 0;
  while (start < text.length && chunks.length < 40) {
    let end = Math.min(text.length, start + maxChars);
    if (end < text.length) {
      const breakIdx = text.lastIndexOf(' ', end);
      if (breakIdx > start + maxChars * 0.6) end = breakIdx;
    }
    const piece = text.slice(start, end).trim();
    if (piece.length >= 20) chunks.push(piece);
    if (end >= text.length) break;
    start = Math.max(start + 1, end - overlapChars);
  }
  return chunks;
}

const ALLOWED_SOURCE_TYPES = new Set(['resume', 'profile', 'job', 'ats_report']);

export function indexUserDocument({ userId, sourceType = 'resume', sourceId = null, title = '', text = '' }) {
  const type = ALLOWED_SOURCE_TYPES.has(sourceType) ? sourceType : 'resume';
  const rawChunks = chunkText(text);
  // Filter out indirect prompt-injection chunks before persisting into vector store
  const chunks = rawChunks.filter((c) => !classifyPromptInput(c).blocked);
  if (chunks.length === 0) return { indexed: 0, skippedUnsafe: rawChunks.length, sourceType: type };

  const cleanTitle = sanitizeText(title || type, 120);
  const cleanSourceId = sourceId ? sanitizeText(String(sourceId), 80) : null;
  const db = getDb();

  const tx = db.transaction(() => {
    if (cleanSourceId) {
      db.prepare('DELETE FROM vector_chunks WHERE user_id = ? AND source_type = ? AND source_id = ?').run(
        userId,
        type,
        cleanSourceId
      );
    } else if (type === 'profile' || type === 'resume') {
      db.prepare('DELETE FROM vector_chunks WHERE user_id = ? AND source_type = ? AND source_id IS NULL').run(
        userId,
        type
      );
    }

    const stmt = db.prepare(`
      INSERT INTO vector_chunks (user_id, source_type, source_id, title, content, embedding_json, dimensions)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const content of chunks) {
      const emb = embedText(`${cleanTitle} ${content}`);
      stmt.run(userId, type, cleanSourceId, cleanTitle, content, JSON.stringify(emb), EMBEDDING_DIMENSIONS);
    }
  });

  tx();
  return { indexed: chunks.length, skippedUnsafe: rawChunks.length - chunks.length, sourceType: type, dimensions: EMBEDDING_DIMENSIONS };
}

/**
 * Retrieves top-K semantically matching chunks strictly isolated to `userId`.
 */
export function queryUserVectors({ userId, query, topK = 5, sourceType = null }) {
  const cleanQuery = sanitizeText(query || '', 500);
  if (!cleanQuery) return [];

  const qVec = embedText(cleanQuery);
  const db = getDb();

  let sql = 'SELECT id, source_type, source_id, title, content, embedding_json, created_at FROM vector_chunks WHERE user_id = ?';
  const params = [userId];
  if (sourceType && ALLOWED_SOURCE_TYPES.has(sourceType)) {
    sql += ' AND source_type = ?';
    params.push(sourceType);
  }
  sql += ' ORDER BY id DESC LIMIT 300';

  const rows = db.prepare(sql).all(...params);
  const scored = [];
  for (const row of rows) {
    let vec = [];
    try {
      vec = JSON.parse(row.embedding_json);
    } catch {
      continue;
    }
    const score = cosineSimilarity(qVec, vec);
    scored.push({
      id: row.id,
      source_type: row.source_type,
      source_id: row.source_id,
      title: row.title,
      content: row.content,
      score: Number(score.toFixed(4)),
      created_at: row.created_at,
    });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(Math.max(1, Number(topK) || 5), 20));
}

export function getUserVectorStats(userId) {
  const rows = getDb()
    .prepare('SELECT source_type, COUNT(*) AS count FROM vector_chunks WHERE user_id = ? GROUP BY source_type')
    .all(userId);
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  return {
    provider: 'local-tfidf-256 (pgvector schema parity)',
    dimensions: EMBEDDING_DIMENSIONS,
    totalChunks: total,
    bySource: rows,
  };
}

export function clearUserVectors(userId) {
  const info = getDb().prepare('DELETE FROM vector_chunks WHERE user_id = ?').run(userId);
  return { deleted: info.changes };
}
