import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const POSTGRES_SCHEMA_PATH = path.join(__dirname, 'postgres.schema.sql');

export function getDatabaseArchitectureInfo() {
  const configuredClient = String(process.env.DB_CLIENT || 'sqlite').trim().toLowerCase();
  const pgUrlRaw = String(process.env.DATABASE_URL || '').trim();
  const pgUrlValid = /^postgres(ql)?:\/\//i.test(pgUrlRaw);

  return {
    activeEngine: 'sqlite-wal',
    configuredClient,
    postgresSchemaReady: true,
    postgresUrlConfigured: pgUrlValid,
    pgvectorSchemaReady: true,
    note:
      configuredClient === 'postgres' && pgUrlValid
        ? 'PostgreSQL URL configured — apply Backend/src/config/postgres.schema.sql and swap repositories to pg pool.'
        : 'Running locally on better-sqlite3 (WAL mode). Parity PostgreSQL + pgvector schema ready at Backend/src/config/postgres.schema.sql.',
  };
}
