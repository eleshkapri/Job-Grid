import dotenv from 'dotenv';
import { getJwtSecret, getPort, isProduction } from './src/config/env.js';
import { closeDatabase, initDatabase } from './src/config/database.js';
import { ensureAdminAccount } from './src/services/seed.service.js';
import { startBackupScheduler, stopBackupScheduler } from './src/services/backup.service.js';
import { attachWebSocketServer, closeAllWebSockets } from './src/services/ws.service.js';
import { logger } from './src/utils/logger.js';
import { createApp } from './src/app.js';

dotenv.config();

// Fail closed in production if JWT_SECRET is missing or weak
getJwtSecret();

if (!isProduction() && (!process.env.JWT_SECRET || process.env.JWT_SECRET.startsWith('replace_with'))) {
  logger.warn('jwt_secret_ephemeral', {
    detail: 'JWT_SECRET not set — using an ephemeral random secret for this dev session.',
  });
}

initDatabase();
await ensureAdminAccount();
startBackupScheduler();

const app = createApp();
const PORT = getPort();

const server = app.listen(PORT, () => {
  logger.info('server_started', {
    url: `http://localhost:${PORT}`,
    wsUrl: `ws://localhost:${PORT}/ws`,
    serviceMode: process.env.SERVICE_MODE || 'all',
    env: process.env.NODE_ENV || 'development',
  });
});

attachWebSocketServer(server);

// Explicit HTTP timeouts defend against slowloris / hanging connections
server.requestTimeout = 30000;
server.headersTimeout = 15000;
server.keepAliveTimeout = 65000;

function shutdown(signal) {
  logger.info('server_shutting_down', { signal });
  stopBackupScheduler();
  closeAllWebSockets();
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
  setTimeout(() => {
    closeDatabase();
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
