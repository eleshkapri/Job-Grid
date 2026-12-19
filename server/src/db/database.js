import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDbPath } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let dbInstance = null;
let dbInstancePath = null;

function safeAddColumn(db, table, columnDef) {
  try {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${columnDef};`);
  } catch {
    // Column already exists on upgraded database
  }
}

export function initDatabase(customPath = null) {
  const targetPath = customPath || getDbPath();
  if (dbInstance && dbInstancePath === targetPath) {
    return dbInstance;
  }

  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new Database(targetPath);
  if (targetPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schema);

  // Safe non-destructive migrations for existing jobgrid.db installations
  safeAddColumn(db, 'users', "role TEXT NOT NULL DEFAULT 'user'");
  safeAddColumn(db, 'users', 'is_active INTEGER NOT NULL DEFAULT 1');
  safeAddColumn(db, 'profiles', 'preferred_location TEXT');
  safeAddColumn(db, 'profiles', 'remote_only INTEGER DEFAULT 0');
  safeAddColumn(db, 'profiles', 'resume_original_name TEXT');
  safeAddColumn(db, 'profiles', 'resume_mime TEXT');
  safeAddColumn(db, 'applications', 'updated_at DATETIME');

  dbInstance = db;
  dbInstancePath = targetPath;
  return db;
}

export function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    dbInstancePath = null;
  }
}
