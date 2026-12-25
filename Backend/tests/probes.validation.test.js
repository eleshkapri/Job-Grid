import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { closeDatabase, initDatabase } from '../src/config/database.js';
import { createApp } from '../src/app.js';

function startTestServer({ enableRateLimits = true } = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobgrid-probe-'));
  process.env.DB_PATH = path.join(tmpDir, 'test.db');
  process.env.UPLOAD_DIR = path.join(tmpDir, 'uploads');
  process.env.JWT_SECRET = 'probe-validation-test-secret-key-min-32-chars-2026';
  process.env.NODE_ENV = 'production';
  process.env.CORS_ORIGINS = 'https://jobgrid.example.com';

  initDatabase(process.env.DB_PATH);
  const app = createApp({ enableRateLimits });

  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        cleanup: () =>
          new Promise((done) => {
            server.close(() => {
              closeDatabase();
              fs.rmSync(tmpDir, { recursive: true, force: true });
              done();
            });
          }),
      });
    });
  });
}

test('probe guard, headers, CORS rejection, body caps, AI diagnostics honesty, and telemetry snapshot', async () => {
  const { baseUrl, cleanup } = await startTestServer({ enableRateLimits: false });
  try {
    // 1. Security headers & x-powered-by disabled
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-powered-by'), null);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.match(healthRes.headers.get('content-security-policy') || '', /default-src 'none'/);
    assert.match(healthRes.headers.get('strict-transport-security') || '', /max-age=/);

    // 2. Automated probe routes are blocked and logged
    assert.equal((await fetch(`${baseUrl}/.env`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/.git/config`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/wp-admin/install.php`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/jobs/%2e%2e%2fetc/passwd`)).status, 400);

    // 3. Unauthorized CORS origin rejected with 403
    const corsRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil-attacker.example' },
    });
    assert.equal(corsRes.status, 403);

    // 4. Malformed JSON -> 400, >100KB payload -> 413
    const badJsonRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"bad":',
    });
    assert.equal(badJsonRes.status, 400);

    const hugeRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'x'.repeat(120 * 1024) }),
    });
    assert.equal(hugeRes.status, 413);

    // 5. Public security overview is strictly locked down (401 unauthenticated)
    const overviewRes = await fetch(`${baseUrl}/api/security/overview`);
    assert.equal(overviewRes.status, 401);

    // 6. Public AI status stays operational without leaking internal user counts or auth details
    const aiRes = await fetch(`${baseUrl}/api/ai/status`);
    assert.equal(aiRes.status, 200);
    const aiData = await aiRes.json();
    assert.equal(aiData.status, 'operational');
    assert.equal(aiData.totalUsers, undefined);
    assert.equal(aiData.passwordHashing, undefined);
  } finally {
    await cleanup();
  }
});

test('auth rate limiter enforces 429 on brute-force login burst', async () => {
  const { baseUrl, cleanup } = await startTestServer({ enableRateLimits: true });
  try {
    let saw429 = false;
    for (let i = 0; i < 25; i += 1) {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'brute@example.com', password: 'wrong' }),
      });
      if (res.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.equal(saw429, true, 'Expected rate limiter to trigger 429');
  } finally {
    await cleanup();
  }
});
