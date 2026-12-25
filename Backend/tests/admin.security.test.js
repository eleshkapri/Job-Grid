import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { closeDatabase, initDatabase } from '../src/config/database.js';
import { UserModel } from '../src/models/user.model.js';
import { createApp } from '../src/app.js';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobgrid-admin-'));
  process.env.DB_PATH = path.join(tmpDir, 'test.db');
  process.env.UPLOAD_DIR = path.join(tmpDir, 'uploads');
  process.env.JWT_SECRET = 'admin-security-test-secret-well-over-32-chars-2026';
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

test('admin console isolation: 401 unauth, 403 user, private security telemetry, and user suspension', async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    // Seed an explicit admin account for test
    const adminHash = await bcrypt.hash('AdminSecret@2026', 12);
    UserModel.create({
      name: 'Platform Admin',
      email: 'admin@test.local',
      passwordHash: adminHash,
      role: 'admin',
    });

    // Regular user signs up
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Regular User', email: 'user@test.local', password: 'UserPass123!' }),
    });
    assert.equal(signupRes.status, 201);
    const { token: userToken, user: regularUser } = await signupRes.json();

    // 1. Anonymous callers denied (401)
    assert.equal((await fetch(`${baseUrl}/api/admin/overview`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/admin/users`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/security/overview`)).status, 401);

    // 2. Regular user blocked from admin & security telemetry (403)
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/overview`, { headers: { Authorization: `Bearer ${userToken}` } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/users`, { headers: { Authorization: `Bearer ${userToken}` } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/security/overview`, { headers: { Authorization: `Bearer ${userToken}` } })).status,
      403
    );

    // 3. Regular user rejected at /api/admin/login with uniform 401
    const userAsAdmin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user@test.local', password: 'UserPass123!' }),
    });
    assert.equal(userAsAdmin.status, 401);

    // 4. Generate a probe event so telemetry snapshot is non-empty
    assert.equal((await fetch(`${baseUrl}/.env`)).status, 404);

    // 5. Real admin logs in cleanly
    const adminLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@test.local', password: 'AdminSecret@2026' }),
    });
    assert.equal(adminLogin.status, 200);
    const { token: adminToken, user: adminUser } = await adminLogin.json();
    assert.equal(adminUser.role, 'admin');

    // 6. Admin can access overview, security report (zero raw IPs/secrets), and users list (no password_hash)
    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(overviewRes.status, 200);
    const overview = await overviewRes.json();
    assert.equal(overview.security.status, 'hardened');
    assert.ok(overview.security.snapshot.totalEvents >= 1);
    assert.equal(overview.security.controls.length, 9);
    assert.ok(!JSON.stringify(overview).includes('127.0.0.1'));
    assert.ok(!JSON.stringify(overview).includes(process.env.JWT_SECRET));

    const secRes = await fetch(`${baseUrl}/api/security/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(secRes.status, 200);

    const usersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(usersRes.status, 200);
    const { users } = await usersRes.json();
    assert.equal(users.length, 2);
    assert.ok(users.every((u) => u.password_hash === undefined));

    // 7. Admin cannot deactivate self
    const selfBlock = await fetch(`${baseUrl}/api/admin/users/${adminUser.id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ is_active: false }),
    });
    assert.equal(selfBlock.status, 400);

    // 8. Admin suspends regular user -> user's active JWT immediately gets 403
    const suspendRes = await fetch(`${baseUrl}/api/admin/users/${regularUser.id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ is_active: false }),
    });
    assert.equal(suspendRes.status, 200);

    const suspendedAccess = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.equal(suspendedAccess.status, 403);
  } finally {
    await cleanup();
  }
});
