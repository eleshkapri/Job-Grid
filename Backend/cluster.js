import cluster from 'node:cluster';
import os from 'node:os';
import { logger } from './src/utils/logger.js';

const WORKER_COUNT = Math.min(
  Math.max(1, Number.parseInt(process.env.WEB_CONCURRENCY, 10) || Math.min(os.cpus().length, 2)),
  8
);

if (cluster.isPrimary) {
  logger.info('cluster_primary_started', { workers: WORKER_COUNT, pid: process.pid });

  for (let i = 0; i < WORKER_COUNT; i += 1) {
    cluster.fork();
  }

  let shuttingDown = false;
  cluster.on('exit', (worker, code, signal) => {
    logger.warn('cluster_worker_exit', { workerPid: worker.process.pid, code, signal });
    if (!shuttingDown) {
      cluster.fork();
    }
  });

  const stopAll = (sig) => {
    shuttingDown = true;
    logger.info('cluster_shutting_down', { signal: sig });
    for (const id of Object.keys(cluster.workers || {})) {
      cluster.workers[id]?.kill(sig);
    }
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => stopAll('SIGTERM'));
  process.on('SIGINT', () => stopAll('SIGINT'));
} else {
  await import('./server.js');
}
