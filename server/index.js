import dotenv from 'dotenv';
import { getJwtSecret, getPort, isProduction } from './src/config/env.js';
import { initDatabase } from './src/db/database.js';
import { ensureAdminAccount } from './src/services/seed.service.js';
import { createApp } from './src/app.js';

dotenv.config();

// Fail closed in production if JWT_SECRET is missing or weak
getJwtSecret();

if (!isProduction() && (!process.env.JWT_SECRET || process.env.JWT_SECRET.startsWith('replace_with'))) {
  console.warn('[security] JWT_SECRET not set — using an ephemeral random secret for this dev session.');
}

initDatabase();
await ensureAdminAccount();

const app = createApp();
const PORT = getPort();

app.listen(PORT, () => {
  console.log(`Job Grid API listening on http://localhost:${PORT}`);
});
