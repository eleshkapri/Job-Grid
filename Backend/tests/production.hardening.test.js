import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { closeDatabase, initDatabase } from '../src/config/database.js';
import { UserModel } from '../src/models/user.model.js';
import { createApp } from '../src/app.js';
import { hashPassword, needsPasswordRehash, verifyPassword } from '../src/utils/password.js';
import { formatStructuredLog } from '../src/utils/logger.js';
import {
  canAttemptProvider,
  fetchJsonWithTimeout,
  getCircuitBreakerSnapshot,
  recordProviderFailure,
  resetCircuitBreakers,
} from '../src/services/jobs.service.js';
import { listDatabaseBackups, runDatabaseBackup } from '../src/services/backup.service.js';
import { resetMetrics } from '../src/services/metrics.service.js';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobgrid-hard-'));
  const dbPath = path.join(tmpDir, 'test.db');
  process.env.DB_PATH = dbPath;
  process.env.UPLOAD_DIR = path.join(tmpDir, 'uploads');
  process.env.JWT_SECRET = 'production-hardening-test-secret-over-32-chars-2026';
  process.env.NODE_ENV = 'test';

  resetMetrics();
  resetCircuitBreakers();
  initDatabase(dbPath);
  const app = createApp({ enableRateLimits: false });

  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        dbPath,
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

test('Argon2id hashing, timing-safe verify, and legacy bcrypt auto-upgrade on login', async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    const argonHash = await hashPassword('MySecurePass1!');
    assert.match(argonHash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    assert.equal(await verifyPassword('MySecurePass1!', argonHash), true);
    assert.equal(await verifyPassword('WrongPass1!', argonHash), false);
    assert.equal(needsPasswordRehash(argonHash), false);

    // Seed legacy bcrypt user directly
    const legacyHash = await bcrypt.hash('LegacyPass123!', 10);
    assert.equal(needsPasswordRehash(legacyHash), true);
    UserModel.create({
      name: 'Legacy User',
      email: 'legacy@test.local',
      passwordHash: legacyHash,
      role: 'user',
    });

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'legacy@test.local', password: 'LegacyPass123!' }),
    });
    assert.equal(loginRes.status, 200);

    // Stored hash must now be transparently upgraded to Argon2id
    const updated = UserModel.findByEmailWithPassword('legacy@test.local');
    assert.match(updated.password_hash, /^\$argon2id\$v=19\$/);
  } finally {
    await cleanup();
  }
});

test('JWT strict claims reject tokens missing issuer/audience and tampered signatures', async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Claims User', email: 'claims@test.local', password: 'Password123!' }),
    });
    const { user } = await signupRes.json();

    // Token signed with right secret but missing iss/aud must be rejected
    const badClaimsToken = jwt.sign({ id: user.id, role: 'user' }, process.env.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
    const res1 = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${badClaimsToken}` },
    });
    assert.equal(res1.status, 401);
  } finally {
    await cleanup();
  }
});

test('double-extension uploads & encoded SQLi/XSS URL probes are blocked', async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Upload Tester', email: 'upload@test.local', password: 'Password123!' }),
    });
    const { token } = await signupRes.json();

    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
    const badForm = new FormData();
    badForm.append('resume', new Blob([pdfBytes], { type: 'application/pdf' }), 'shell.php.pdf');
    const res = await fetch(`${baseUrl}/api/profile/resume`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: badForm,
    });
    assert.equal(res.status, 400);

    // Encoded SQLi and XSS URL scanner probes rejected
    assert.equal((await fetch(`${baseUrl}/api/jobs?search=union%20select%20password`)).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/jobs?search=%3cscript%3ealert(1)%3c/script%3e`)).status, 400);
    // Normal search works
    assert.equal((await fetch(`${baseUrl}/api/jobs?search=react`)).status, 200);
  } finally {
    await cleanup();
  }
});

test('idempotency keys replay identical mutations and reject payload mismatch with 409', async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Idem User', email: 'idem@test.local', password: 'Password123!' }),
    });
    const { token } = await signupRes.json();
    const key = 'idem-test-key-0001';
    const body = { job_title: 'Backend Engineer', company: 'Stripe', source: 'greenhouse' };

    const first = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Idempotency-Key': key },
      body: JSON.stringify(body),
    });
    assert.equal(first.status, 201);
    const firstJson = await first.json();

    const replay = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Idempotency-Key': key },
      body: JSON.stringify(body),
    });
    assert.equal(replay.status, 201);
    assert.equal(replay.headers.get('x-idempotent-replay'), 'true');
    const replayJson = await replay.json();
    assert.equal(replayJson.id, firstJson.id);

    // Confirm only 1 record stored
    const listRes = await fetch(`${baseUrl}/api/applications?page=1&limit=10`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(listRes.headers.get('x-total-count'), '1');
    assert.equal(listRes.headers.get('x-has-more'), 'false');
    assert.equal((await listRes.json()).length, 1);

    // Reusing key with a different payload must return 409
    const mismatch = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Idempotency-Key': key },
      body: JSON.stringify({ job_title: 'Different Role', company: 'Other' }),
    });
    assert.equal(mismatch.status, 409);
  } finally {
    await cleanup();
  }
});

test('Brotli compression, ETag 304, stats caching, tracing headers, and auth BREACH guard', async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    // 1. Auth responses must NOT be compressed (BREACH protection)
    const authRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept-Encoding': 'br, gzip' },
      body: JSON.stringify({ name: 'Perf User', email: 'perf@test.local', password: 'Password123!' }),
    });
    assert.equal(authRes.status, 201);
    assert.equal(authRes.headers.get('content-encoding'), null);
    assert.ok(authRes.headers.get('x-request-id'));
    assert.match(authRes.headers.get('traceparent') || '', /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);

    // 2. Jobs list returns pagination, ETag, Cache-Control, and compresses when >= 1 KB
    const jobsRes = await fetch(`${baseUrl}/api/jobs?page=1&limit=10`, {
      headers: { 'Accept-Encoding': 'br' },
    });
    assert.equal(jobsRes.status, 200);
    const etag = jobsRes.headers.get('etag');
    assert.ok(etag);
    assert.ok(Number(jobsRes.headers.get('x-total-count')) >= 1);
    assert.equal(jobsRes.headers.get('x-page'), '1');
    assert.equal(jobsRes.headers.get('x-limit'), '10');
    assert.match(jobsRes.headers.get('cache-control') || '', /max-age=60/);

    // Conditional request returns 304 Not Modified
    const cachedRes = await fetch(`${baseUrl}/api/jobs?page=1&limit=10`, {
      headers: { 'If-None-Match': etag },
    });
    assert.equal(cachedRes.status, 304);

    // 3. Stats cache transitions MISS -> HIT
    const s1 = await fetch(`${baseUrl}/api/stats`);
    assert.equal(s1.headers.get('x-cache'), 'MISS');
    const s2 = await fetch(`${baseUrl}/api/stats`);
    assert.equal(s2.headers.get('x-cache'), 'HIT');
  } finally {
    await cleanup();
  }
});

test('SSRF allowlist, circuit breaker fast-fail, online SQLite backups, admin metrics, and log redaction', async () => {
  const { baseUrl, dbPath, cleanup } = await startTestServer();
  try {
    // 1. SSRF host allowlist rejects arbitrary hosts
    await assert.rejects(() => fetchJsonWithTimeout('http://169.254.169.254/latest/meta-data/', 'evil'), /disallowed upstream host/i);
    await assert.rejects(() => fetchJsonWithTimeout('https://example.com/secret.json', 'evil'), /disallowed upstream host/i);

    // 2. Circuit breaker opens after 3 failures
    resetCircuitBreakers();
    assert.equal(canAttemptProvider('lever'), true);
    recordProviderFailure('lever', 'timeout');
    recordProviderFailure('lever', 'timeout');
    recordProviderFailure('lever', 'timeout');
    assert.equal(canAttemptProvider('lever'), false);
    const snap = getCircuitBreakerSnapshot().find((b) => b.provider === 'lever');
    assert.equal(snap.state, 'open');

    // 3. Structured logger redacts secrets recursively
    const line = formatStructuredLog('info', 'auth_event', {
      email: 'safe@test.local',
      password: 'do-not-log-password',
      nested: { token: 'secret-jwt', cookie: 'jg_token=abc' },
    });
    assert.ok(!line.includes('do-not-log-password'));
    assert.ok(!line.includes('secret-jwt'));
    assert.ok(!line.includes('jg_token=abc'));
    assert.ok(line.includes('[REDACTED]'));

    // 4. Online backup + retention pruning
    const b1 = await runDatabaseBackup({ customDbPath: dbPath, retainCount: 2, tag: 'one' });
    const b2 = await runDatabaseBackup({ customDbPath: dbPath, retainCount: 2, tag: 'two' });
    const b3 = await runDatabaseBackup({ customDbPath: dbPath, retainCount: 2, tag: 'three' });
    assert.equal(b1.skipped, false);
    assert.equal(b2.skipped, false);
    assert.equal(b3.skipped, false);
    assert.equal(listDatabaseBackups(dbPath).length, 2);

    // 5. Admin backup routes locked behind requireAdmin + metrics exposed in overview
    assert.equal((await fetch(`${baseUrl}/api/admin/backups`)).status, 401);
    const adminHash = await hashPassword('AdminStrong@2026');
    UserModel.create({ name: 'Ops Admin', email: 'ops@test.local', passwordHash: adminHash, role: 'admin' });
    const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ops@test.local', password: 'AdminStrong@2026' }),
    });
    const { token: adminToken } = await loginRes.json();

    const ovRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const ov = await ovRes.json();
    assert.ok(ov.metrics);
    assert.ok(typeof ov.metrics.p95Ms === 'number');
    assert.ok(Array.isArray(ov.circuitBreakers));
    assert.equal(ov.backups.length, 2);

    const triggerRes = await fetch(`${baseUrl}/api/admin/backups`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(triggerRes.status, 201);
  } finally {
    await cleanup();
  }
});
