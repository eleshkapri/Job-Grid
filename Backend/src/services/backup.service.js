import fs from 'fs';
import path from 'path';
import { getDb } from '../config/database.js';
import { getDbPath } from '../config/env.js';
import { logger } from '../utils/logger.js';

const BACKUP_FILE_RE = /^jobgrid-\d{8}-\d{6}(?:-[a-z0-9]+)?\.db$/;
const DEFAULT_RETENTION = 7;
let backupTimer = null;

export function getBackupDir(customDbPath = null) {
  const dbPath = customDbPath || getDbPath();
  if (dbPath === ':memory:') return null;
  return path.join(path.dirname(dbPath), 'backups');
}

function formatStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
  );
}

/**
 * Performs an online atomic SQLite backup using better-sqlite3's backup API
 * (safe while concurrent WAL reads/writes are happening) and prunes old snapshots.
 */
export async function runDatabaseBackup({ customDbPath = null, retainCount = DEFAULT_RETENTION, tag = '' } = {}) {
  const backupDir = getBackupDir(customDbPath);
  if (!backupDir) {
    return { skipped: true, reason: 'In-memory database does not require disk backups.' };
  }

  await fs.promises.mkdir(backupDir, { recursive: true });
  const safeTag = String(tag || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  const filename = `jobgrid-${formatStamp()}${safeTag ? `-${safeTag}` : ''}.db`;
  const destPath = path.join(backupDir, filename);

  const db = getDb();
  await db.backup(destPath);
  const stat = await fs.promises.stat(destPath);

  const pruned = await pruneOldBackups(backupDir, retainCount);
  logger.info('SQLite backup completed', { filename, sizeBytes: stat.size, pruned });

  return {
    skipped: false,
    filename,
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString(),
    pruned,
  };
}

export async function pruneOldBackups(backupDir, retainCount = DEFAULT_RETENTION) {
  if (!backupDir || !fs.existsSync(backupDir)) return 0;
  const entries = await fs.promises.readdir(backupDir);
  const matched = [];
  for (const name of entries) {
    if (!BACKUP_FILE_RE.test(name)) continue;
    const full = path.join(backupDir, name);
    const stat = await fs.promises.stat(full);
    matched.push({ name, full, mtimeMs: stat.mtimeMs });
  }
  matched.sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));

  let removed = 0;
  for (const item of matched.slice(Math.max(1, retainCount))) {
    await fs.promises.unlink(item.full).catch(() => {});
    removed += 1;
  }
  return removed;
}

export function listDatabaseBackups(customDbPath = null) {
  const backupDir = getBackupDir(customDbPath);
  if (!backupDir || !fs.existsSync(backupDir)) return [];

  const files = fs
    .readdirSync(backupDir)
    .filter((name) => BACKUP_FILE_RE.test(name))
    .map((name) => {
      const stat = fs.statSync(path.join(backupDir, name));
      return {
        filename: name,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.filename.localeCompare(a.filename));

  return files;
}

export function startBackupScheduler({ intervalMs = 24 * 60 * 60 * 1000 } = {}) {
  if (backupTimer) return;
  if (getDbPath() === ':memory:' || process.env.NODE_ENV === 'test') return;

  backupTimer = setInterval(() => {
    runDatabaseBackup().catch((err) => {
      logger.error('Scheduled SQLite backup failed', { error: err?.message || 'unknown' });
    });
  }, intervalMs);
  if (typeof backupTimer.unref === 'function') {
    backupTimer.unref();
  }
}

export function stopBackupScheduler() {
  if (backupTimer) {
    clearInterval(backupTimer);
    backupTimer = null;
  }
}
