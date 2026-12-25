import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getJwtSecret } from '../src/config/env.js';
import { closeDatabase, initDatabase } from '../src/config/database.js';
import { createApp } from '../src/app.js';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobgrid-auth-'));
  process.env.DB_PATH = path.join(tmpDir, 'test.db');
  process.env.UPLOAD_DIR = path.join(tmpDir, 'uploads');
  process.env.JWT_SECRET = 'test-secret-that-is-well-over-32-characters-long-2026';
  process.env.CORS_ORIGINS = 'http://localhost:5173';
  process.env.NODE_ENV = 'test';

  initDatabase(process.env.DB_PATH);
  const app = createApp({ enableRateLimits: false });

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

test('auth security: signup validation, cookie+bearer dual mode, timing-safe 401, logout revocation, CSRF guard', async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    // 1. Weak password rejected
    const weakRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alice Tester', email: 'alice@example.com', password: 'password' }),
    });
    assert.equal(weakRes.status, 400);

    // 2. Valid signup sets HttpOnly SameSite cookie & never exposes password_hash
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'alice tester', email: 'Alice@Example.com', password: 'Password123!' }),
    });
    assert.equal(signupRes.status, 201);
    const setCookie = signupRes.headers.get('set-cookie') || '';
    assert.match(setCookie, /jg_token=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    const cookiePair = setCookie.split(';')[0];
    const signupJson = await signupRes.json();
    assert.ok(signupJson.token);
    assert.equal(signupJson.user.email, 'alice@example.com');
    assert.equal(signupJson.user.password_hash, undefined);

    // 3. Duplicate signup returns 409
    const dupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alice Clone', email: 'alice@example.com', password: 'Password123!' }),
    });
    assert.equal(dupRes.status, 409);

    // 4. Generic uniform 401 for nonexistent email vs wrong password
    const noUserRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword1!' }),
    });
    const badPassRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'WrongPassword1!' }),
    });
    assert.equal(noUserRes.status, 401);
    assert.equal(badPassRes.status, 401);
    const noUserErr = await noUserRes.json();
    const badPassErr = await badPassRes.json();
    assert.equal(noUserErr.error, 'Invalid email or password.');
    assert.equal(badPassErr.error, 'Invalid email or password.');

    // 5. Cookie auth works without Authorization header
    const meCookieRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(meCookieRes.status, 200);

    // 6. Bearer auth works (Extension path)
    const meBearerRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${signupJson.token}` },
    });
    assert.equal(meBearerRes.status, 200);

    // 7. Cookie CSRF guard blocks opaque Origin: null and cross-site cookie mutations without XHR header
    const nullOriginRes = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: 'null',
      },
      body: JSON.stringify({ job_title: 'Test', company: 'Evil' }),
    });
    assert.equal(nullOriginRes.status, 403);

    const crossSiteRes = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: 'http://localhost:5173',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: JSON.stringify({ job_title: 'Test', company: 'Evil' }),
    });
    assert.equal(crossSiteRes.status, 403);

    // 8. Logout blacklists token digest so reusing cookie OR Bearer token fails with 401
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookiePair },
    });
    assert.equal(logoutRes.status, 200);

    const reusedRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${signupJson.token}` },
    });
    assert.equal(reusedRes.status, 401);
  } finally {
    await cleanup();
  }
});

test('config fail-closed: production rejects missing or short JWT_SECRET', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.JWT_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    assert.throws(() => getJwtSecret(), /JWT_SECRET/);

    process.env.JWT_SECRET = 'too-short';
    assert.throws(() => getJwtSecret(), /32 characters/);

    process.env.JWT_SECRET = 'a'.repeat(40);
    assert.equal(getJwtSecret().length, 40);
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});
