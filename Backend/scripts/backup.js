import dotenv from 'dotenv';
import { closeDatabase, initDatabase } from '../src/config/database.js';
import { runDatabaseBackup } from '../src/services/backup.service.js';

dotenv.config();
initDatabase();

try {
  const result = await runDatabaseBackup({ tag: 'manual' });
  console.log(JSON.stringify(result));
} finally {
  closeDatabase();
}
