import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { closeDatabase, initDatabase } from '../src/config/database.js';
import { createApp } from '../src/app.js';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobgrid-own-'));
  process.env.DB_PATH = path.join(tmpDir, 'test.db');
  process.env.UPLOAD_DIR = path.join(tmpDir, 'uploads');
  process.env.JWT_SECRET = 'ownership-upload-test-secret-key-min-32-chars-2026';
  process.env.NODE_ENV = 'test';

  initDatabase(process.env.DB_PATH);
  const app = createApp({ enableRateLimits: false });

  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        uploadsDir: process.env.UPLOAD_DIR,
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

async function signupUser(baseUrl, name, email) {
  const res = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password: 'StrongPassword1!' }),
  });
  assert.equal(res.status, 201);
  return res.json();
}

test('ownership isolation, private magic-byte resume vault, profile sanitization, and formula-safe CSV export', async () => {
  const { baseUrl, uploadsDir, cleanup } = await startTestServer();
  try {
    const userA = await signupUser(baseUrl, 'User Alpha', 'alpha@example.com');
    const userB = await signupUser(baseUrl, 'User Beta', 'beta@example.com');

    // 1. User A creates application with formula-injection payload + HTML tags
    const createRes = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({
        job_title: '=CMD|\' /C calc\'!A0',
        company: '<scr<script>ipt>alert(1)</script>Stripe',
        source: 'greenhouse',
        source_url: 'https://boards.greenhouse.io/stripe',
        status: 'applied',
        notes: '+SUM(1,2)',
      }),
    });
    assert.equal(createRes.status, 201);
    const appA = await createRes.json();
    assert.equal(appA.company, 'alert(1)Stripe');

    // 2. Reject javascript: URL scheme on application creation
    const badUrlRes = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({
        job_title: 'Dev',
        company: 'Acme',
        source_url: 'javascript:alert(1)',
      }),
    });
    assert.equal(badUrlRes.status, 400);

    // 3. Cross-user ownership enforcement: User B gets 403 on PATCH/DELETE of User A's application
    const patchForbidden = await fetch(`${baseUrl}/api/applications/${appA.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userB.token}`,
      },
      body: JSON.stringify({ status: 'offer' }),
    });
    assert.equal(patchForbidden.status, 403);

    const delForbidden = await fetch(`${baseUrl}/api/applications/${appA.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userB.token}` },
    });
    assert.equal(delForbidden.status, 403);

    // 4. Invalid ID returns 400; nonexistent returns 404
    const badIdRes = await fetch(`${baseUrl}/api/applications/not-a-number`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({ status: 'interview' }),
    });
    assert.equal(badIdRes.status, 400);

    const missingIdRes = await fetch(`${baseUrl}/api/applications/99999`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    assert.equal(missingIdRes.status, 404);

    // 5. CSV export neutralizes formula injection cells
    const csvRes = await fetch(`${baseUrl}/api/applications/export`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get('content-type') || '', /text\/csv/);
    assert.equal(csvRes.headers.get('x-content-type-options'), 'nosniff');
    const csvText = await csvRes.text();
    assert.match(csvText, /"'=CMD\|/);
    assert.match(csvText, /"'\+SUM\(1,2\)"/);

    // 6. Profile email hijack/collision & javascript: URL rejected
    const badProfileRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({ linkedin_url: 'javascript:evil()' }),
    });
    assert.equal(badProfileRes.status, 400);

    const collideRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({ email: 'beta@example.com' }),
    });
    assert.equal(collideRes.status, 409);

    // 7. Magic-byte upload check rejects HTML disguised as PDF
    const fakeForm = new FormData();
    fakeForm.append(
      'resume',
      new Blob(['<html><script>alert(1)</script></html>'], { type: 'application/pdf' }),
      'resume.pdf'
    );
    const fakeUploadRes = await fetch(`${baseUrl}/api/profile/resume`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userA.token}` },
      body: fakeForm,
    });
    assert.equal(fakeUploadRes.status, 400);

    // 8. Genuine PDF upload succeeds and is NOT exposed on /uploads
    const realPdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
    const realForm = new FormData();
    realForm.append('resume', new Blob([realPdfBytes], { type: 'application/pdf' }), 'elesh_resume.pdf');
    const realUploadRes = await fetch(`${baseUrl}/api/profile/resume`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userA.token}` },
      body: realForm,
    });
    assert.equal(realUploadRes.status, 200);

    const storedFiles = fs.readdirSync(uploadsDir);
    assert.equal(storedFiles.length, 1);
    assert.match(storedFiles[0], /^[0-9a-f-]{36}\.pdf$/i);

    const publicExposureRes = await fetch(`${baseUrl}/uploads/${storedFiles[0]}`);
    assert.equal(publicExposureRes.status, 404);

    // 9. Private download requires auth and enforces owner isolation
    const unauthDl = await fetch(`${baseUrl}/api/profile/resume/download`);
    assert.equal(unauthDl.status, 401);

    const otherDl = await fetch(`${baseUrl}/api/profile/resume/download`, {
      headers: { Authorization: `Bearer ${userB.token}` },
    });
    assert.equal(otherDl.status, 404);

    const ownerDl = await fetch(`${baseUrl}/api/profile/resume/download`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    assert.equal(ownerDl.status, 200);
    assert.match(ownerDl.headers.get('content-disposition') || '', /attachment;/);
    assert.equal(ownerDl.headers.get('x-content-type-options'), 'nosniff');
    const dlBuf = Buffer.from(await ownerDl.arrayBuffer());
    assert.deepEqual(dlBuf, realPdfBytes);
  } finally {
    await cleanup();
  }
});
