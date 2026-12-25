import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { closeDatabase, initDatabase } from '../src/config/database.js';
import { createApp } from '../src/app.js';
import { extractKeywords } from '../src/services/ai.service.js';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobgrid-ats-'));
  process.env.DB_PATH = path.join(tmpDir, 'test.db');
  process.env.UPLOAD_DIR = path.join(tmpDir, 'uploads');
  process.env.JWT_SECRET = 'ats-reports-test-secret-key-well-over-32-chars-2026';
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

async function signup(baseUrl, name, email) {
  const res = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password: 'StrongPassword1!' }),
  });
  assert.equal(res.status, 201);
  return res.json();
}

test('ATS keyword extraction avoids substring false positives (JavaScript != Java, good != Go)', () => {
  const found = extractKeywords('Looking for a good engineer strong in JavaScript and React.');
  assert.ok(found.includes('JavaScript'));
  assert.ok(found.includes('React'));
  assert.ok(!found.includes('Java'), 'Java should not match inside JavaScript');
  assert.ok(!found.includes('Go'), 'Go should not match inside good');
});

test('ATS reports: auth, magic-byte PDF parsing, severity gaps, cold emails, ownership 403, and export headers', async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    const userA = await signup(baseUrl, 'Asha Verma', 'asha@example.com');
    const userB = await signup(baseUrl, 'Rohan Mehta', 'rohan@example.com');

    // 1. Unauthenticated requests rejected
    assert.equal((await fetch(`${baseUrl}/api/ai/reports`)).status, 401);
    assert.equal(
      (await fetch(`${baseUrl}/api/ai/reports`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status,
      401
    );

    // 2. Reject javascript: job URL
    const badUrlRes = await fetch(`${baseUrl}/api/ai/reports`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userA.token}`,
      },
      body: JSON.stringify({
        title: 'Frontend Engineer',
        company: 'Accenture',
        job_url: 'javascript:alert(1)',
        job_description: 'Required: React, TypeScript, Node.js, Docker, REST API experience.',
        self_description: 'I build React apps.',
      }),
    });
    assert.equal(badUrlRes.status, 400);

    // 3. Reject disguised HTML uploaded as .pdf
    const fakeForm = new FormData();
    fakeForm.append('title', 'Frontend Engineer');
    fakeForm.append('job_description', 'Required: React, TypeScript, Node.js, SQLite experience.');
    fakeForm.append('resume', new Blob(['<html><script>alert(1)</script></html>'], { type: 'application/pdf' }), 'fake.pdf');
    const fakeRes = await fetch(`${baseUrl}/api/ai/reports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userA.token}` },
      body: fakeForm,
    });
    assert.equal(fakeRes.status, 400);

    // 4. Genuine PDF with readable stream text -> full report created & persisted
    const pdfPayload =
      '%PDF-1.4\n' +
      '1 0 obj << /Length 110 >> stream\n' +
      'BT (Built full-stack React, Node.js, Express, and SQLite apps cutting latency 45% with 5 passing security tests.) Tj ET\n' +
      'endstream endobj\n%%EOF\n';

    const realForm = new FormData();
    realForm.append('title', 'Full Stack Engineer');
    realForm.append('company', 'Accenture');
    realForm.append('job_url', 'https://www.accenture.com/in-en/careers/job/12345');
    realForm.append(
      'job_description',
      'Required: React, Node.js, SQLite, Docker, Kubernetes, and TypeScript. Must have Docker experience. Preferred: Figma.'
    );
    realForm.append('resume', new Blob([Buffer.from(pdfPayload)], { type: 'application/pdf' }), 'asha_cv.pdf');

    const createRes = await fetch(`${baseUrl}/api/ai/reports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userA.token}` },
      body: realForm,
    });
    assert.equal(createRes.status, 201);
    const { report } = await createRes.json();

    assert.equal(report.title, 'Full Stack Engineer');
    assert.equal(report.company, 'Accenture');
    assert.equal(report.used_resume_name, 'asha_cv.pdf');
    assert.ok(report.match_score >= 22 && report.match_score <= 98);
    assert.ok(report.matched_skills.includes('React'));
    assert.ok(report.matched_skills.includes('Node.js'));
    assert.ok(report.matched_skills.includes('SQLite'));

    const dockerGap = report.skill_gaps.find((g) => g.skill === 'Docker');
    assert.ok(dockerGap, 'Expected Docker in skill gaps');
    assert.equal(dockerGap.severity, 'high');

    const figmaGap = report.skill_gaps.find((g) => g.skill === 'Figma');
    assert.ok(figmaGap, 'Expected Figma in skill gaps');
    assert.equal(figmaGap.severity, 'low');

    assert.ok(report.technical_questions.length >= 4);
    assert.ok(report.behavioral_questions.length >= 3);
    assert.equal(report.preparation_plan.length, 5);
    assert.ok(report.cold_emails.referral.subject.includes('Accenture'));
    assert.ok(report.cold_emails.referral.body.includes('https://www.accenture.com/in-en/careers/job/12345'));
    assert.ok(report.cold_emails.hiringManager);
    assert.ok(report.cold_emails.followUp);

    // 5. Cross-user ownership enforcement (403 on read/export/delete)
    assert.equal(
      (await fetch(`${baseUrl}/api/ai/reports/${report.id}`, { headers: { Authorization: `Bearer ${userB.token}` } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/ai/reports/${report.id}/export`, { headers: { Authorization: `Bearer ${userB.token}` } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/ai/reports/${report.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${userB.token}` } })).status,
      403
    );

    // 6. Invalid ID -> 400; missing ID -> 404
    assert.equal(
      (await fetch(`${baseUrl}/api/ai/reports/invalid-id`, { headers: { Authorization: `Bearer ${userA.token}` } })).status,
      400
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/ai/reports/99999`, { headers: { Authorization: `Bearer ${userA.token}` } })).status,
      404
    );

    // 7. Export markdown prep sheet safely
    const expRes = await fetch(`${baseUrl}/api/ai/reports/${report.id}/export`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    assert.equal(expRes.status, 200);
    assert.match(expRes.headers.get('content-type') || '', /text\/markdown/);
    assert.match(expRes.headers.get('content-disposition') || '', /attachment;/);
    assert.equal(expRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(await expRes.text(), /ATS & Interview Prep Report/);

    // 8. List & delete owned report
    const listRes = await fetch(`${baseUrl}/api/ai/reports`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    const listJson = await listRes.json();
    assert.equal(listJson.reports.length, 1);

    const delRes = await fetch(`${baseUrl}/api/ai/reports/${report.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    assert.equal(delRes.status, 200);
  } finally {
    await cleanup();
  }
});
