import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { closeDatabase, initDatabase } from '../src/config/database.js';
import { getDatabaseArchitectureInfo, POSTGRES_SCHEMA_PATH } from '../src/config/dbDialect.js';
import { createApp } from '../src/app.js';
import { attachWebSocketServer, closeAllWebSockets, emitToUser } from '../src/services/ws.service.js';
import { getCacheService, resetCacheForTests } from '../src/services/cache.service.js';
import { handleMcpRequest } from '../mcp/server.js';
import { scrubPii } from '../src/services/finetune.service.js';

function startTestServer({ serviceMode = 'all' } = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobgrid-plat-'));
  const dbPath = path.join(tmpDir, 'test.db');
  process.env.DB_PATH = dbPath;
  process.env.UPLOAD_DIR = path.join(tmpDir, 'uploads');
  process.env.JWT_SECRET = 'platform-architecture-test-secret-over-32-chars-2026';
  process.env.CORS_ORIGINS = 'http://localhost:5173';
  process.env.NODE_ENV = 'test';
  process.env.SERVICE_MODE = serviceMode;

  resetCacheForTests();
  initDatabase(dbPath);
  const app = createApp({ enableRateLimits: false });

  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      attachWebSocketServer(server);
      const { port } = server.address();
      resolve({
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        cleanup: () =>
          new Promise((done) => {
            closeAllWebSockets();
            server.close(() => {
              closeDatabase();
              delete process.env.SERVICE_MODE;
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

function connectRawWs(port, headers = {}) {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: '/ws',
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': key,
        ...headers,
      },
    });
    req.on('response', (res) => resolve({ upgraded: false, statusCode: res.statusCode }));
    req.on('upgrade', (res, socket, head) => {
      const messages = [];
      let buf = Buffer.from(head || []);
      const parse = () => {
        while (buf.length >= 2) {
          const len = buf[1] & 0x7f;
          if (len === 126) {
            if (buf.length < 4) break;
            const ext = buf.readUInt16BE(2);
            if (buf.length < 4 + ext) break;
            messages.push(JSON.parse(buf.subarray(4, 4 + ext).toString('utf8')));
            buf = buf.subarray(4 + ext);
          } else {
            if (buf.length < 2 + len) break;
            messages.push(JSON.parse(buf.subarray(2, 2 + len).toString('utf8')));
            buf = buf.subarray(2 + len);
          }
        }
      };
      parse();
      socket.on('data', (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        parse();
      });
      resolve({ upgraded: true, statusCode: res.statusCode, socket, messages });
    });
    req.on('error', reject);
    req.end();
  });
}

test('Redis-compatible cache adapter supports get/set/incr/del/pubsub & PostgreSQL parity schema exists', async () => {
  const cache = resetCacheForTests();
  assert.equal(await cache.set('k1', 'v1', 60), 'OK');
  assert.equal(await cache.get('k1'), 'v1');
  assert.equal(await cache.incr('cnt', 60), 1);
  assert.equal(await cache.incr('cnt', 60), 2);
  let received = null;
  const unsub = cache.subscribe('chan', (m) => { received = m; });
  await cache.publish('chan', 'hello');
  assert.equal(received, 'hello');
  unsub();
  assert.equal(await cache.del('k1'), 1);
  assert.equal(await cache.get('k1'), null);
  assert.equal(getCacheService().getStats().backend, 'memory-redis-compatible');

  // PostgreSQL + pgvector parity schema verification
  const pgSql = fs.readFileSync(POSTGRES_SCHEMA_PATH, 'utf8');
  for (const tbl of ['users', 'profiles', 'applications', 'token_blacklist', 'security_events', 'ats_reports', 'idempotency_keys', 'vector_chunks']) {
    assert.ok(pgSql.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing PG table ${tbl}`);
  }
  assert.ok(pgSql.includes('JSONB'));
  assert.ok(pgSql.includes('pgvector'));
  assert.equal(getDatabaseArchitectureInfo().postgresSchemaReady, true);
});

test('WebSockets (/ws) enforce auth, origin check, and strict per-user isolation', async () => {
  const { port, baseUrl, cleanup } = await startTestServer();
  try {
    const userA = await signup(baseUrl, 'Socket Alpha', 'wsa@test.local');
    const userB = await signup(baseUrl, 'Socket Beta', 'wsb@test.local');

    // Unauthenticated rejected
    const anon = await connectRawWs(port);
    assert.equal(anon.upgraded, false);
    assert.equal(anon.statusCode, 401);

    // Disallowed origin rejected
    const evilOrigin = await connectRawWs(port, {
      Origin: 'https://evil.example',
      Authorization: `Bearer ${userA.token}`,
    });
    assert.equal(evilOrigin.upgraded, false);
    assert.equal(evilOrigin.statusCode, 403);

    // Authenticated connections isolated per user
    const sockA = await connectRawWs(port, { Authorization: `Bearer ${userA.token}` });
    const sockB = await connectRawWs(port, { Authorization: `Bearer ${userB.token}` });
    assert.equal(sockA.upgraded, true);
    assert.equal(sockB.upgraded, true);

    emitToUser(userA.user.id, 'private:note', { secret: 'only-for-A' });
    await new Promise((r) => setTimeout(r, 80));

    assert.ok(sockA.messages.some((m) => m.event === 'connected'));
    assert.ok(sockA.messages.some((m) => m.event === 'private:note' && m.data.secret === 'only-for-A'));
    assert.ok(!sockB.messages.some((m) => m.event === 'private:note'));

    sockA.socket.destroy();
    sockB.socket.destroy();
  } finally {
    await cleanup();
  }
});

test('RAG vector store isolation, AI Career Agent workflow, and SFT fine-tuning export/eval', async () => {
  const { baseUrl, cleanup } = await startTestServer();
  try {
    const userA = await signup(baseUrl, 'Rag Alpha', 'raga@test.local');
    const userB = await signup(baseUrl, 'Rag Beta', 'ragb@test.local');

    // User A indexes private experience
    const idxRes = await fetch(`${baseUrl}/api/ai/rag/index`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userA.token}` },
      body: JSON.stringify({
        source_type: 'resume',
        title: 'Alpha Resume',
        text: 'Built React, Express 5, SQLite WAL, and hardened Argon2id auth services cutting API latency by 45%.',
      }),
    });
    assert.equal(idxRes.status, 201);
    assert.ok((await idxRes.json()).indexed >= 1);

    // User A retrieves it via semantic cosine similarity
    const qA = await fetch(`${baseUrl}/api/ai/rag/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userA.token}` },
      body: JSON.stringify({ query: 'Argon2id SQLite React', topK: 3 }),
    });
    const qAJson = await qA.json();
    assert.equal(qAJson.matches.length, 1);
    assert.ok(qAJson.matches[0].score > 0.2);

    // User B MUST see zero of User A's chunks
    const qB = await fetch(`${baseUrl}/api/ai/rag/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userB.token}` },
      body: JSON.stringify({ query: 'Argon2id SQLite React', topK: 3 }),
    });
    assert.equal((await qB.json()).matches.length, 0);

    // AI Career Agent executes bounded 5-step tool chain & skips auto-save by default
    const agentRes = await fetch(`${baseUrl}/api/ai/agent/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userA.token}` },
      body: JSON.stringify({ goal: 'Frontend React Engineer', remoteOnly: false, autoSave: false, topMatches: 2 }),
    });
    assert.equal(agentRes.status, 200);
    const agentJson = await agentRes.json();
    assert.equal(agentJson.steps.length, 5);
    assert.equal(agentJson.steps[4].status, 'skipped');
    assert.ok(agentJson.recommendations.length >= 1);
    assert.equal(agentJson.savedApplication, null);

    // Create ATS report with PII, then export PII-scrubbed SFT JSONL
    const repRes = await fetch(`${baseUrl}/api/ai/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userA.token}` },
      body: JSON.stringify({
        title: 'Frontend Engineer',
        company: 'Stripe',
        job_description: 'Required: React, TypeScript, CSS, REST API. Preferred: Figma.',
        self_description: 'Reach me at secret@example.com or +1 555-123-4567 https://private.example.com',
      }),
    });
    assert.equal(repRes.status, 201);

    const scrubbed = scrubPii('email me at a@b.com or +91 9876543210 https://x.dev');
    assert.ok(!scrubbed.includes('a@b.com'));
    assert.ok(!scrubbed.includes('9876543210'));
    assert.ok(!scrubbed.includes('https://x.dev'));

    const ftRes = await fetch(`${baseUrl}/api/ai/finetune/export`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    assert.equal(ftRes.status, 200);
    assert.equal(ftRes.headers.get('x-pii-scrubbed'), 'true');
    const jsonl = await ftRes.text();
    assert.ok(!jsonl.includes('secret@example.com'));
    assert.ok(!jsonl.includes('555-123-4567'));
    const row = JSON.parse(jsonl.trim());
    assert.equal(row.messages.length, 3);

    // Eval benchmark returns precision/recall/F1
    const evalRes = await fetch(`${baseUrl}/api/ai/finetune/eval`, {
      headers: { Authorization: `Bearer ${userA.token}` },
    });
    const evalJson = await evalRes.json();
    assert.equal(evalJson.precision, 1);
    assert.equal(evalJson.recall, 1);
    assert.equal(evalJson.f1, 1);
  } finally {
    await cleanup();
  }
});

test('MCP Server JSON-RPC 2.0 lifecycle, tools, fail-closed RAG, and microservice SERVICE_MODE', async () => {
  const { baseUrl, cleanup } = await startTestServer({ serviceMode: 'jobs' });
  try {
    // 1. Microservice split: SERVICE_MODE=jobs mounts /api/jobs & /api/health, not /api/auth
    assert.equal((await fetch(`${baseUrl}/api/health`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/jobs`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/auth/login`, { method: 'POST' })).status, 404);

    // 2. MCP JSON-RPC 2.0 lifecycle
    const init = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    assert.equal(init.result.serverInfo.name, 'job-grid-mcp');

    const tools = await handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.equal(tools.result.tools.length, 4);

    const callAnalyze = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'jobgrid_analyze_jd',
        arguments: {
          title: 'React Dev',
          jobDescription: 'Required: React, TypeScript, Docker experience.',
          skills: ['React'],
        },
      },
    });
    const parsedAnalyze = JSON.parse(callAnalyze.result.content[0].text);
    assert.ok(parsedAnalyze.matched_skills.includes('React'));
    assert.ok(parsedAnalyze.skill_gaps.some((g) => g.skill === 'Docker'));

    // Fail-closed RAG query without MCP_USER_ID
    const prevMcpUser = process.env.MCP_USER_ID;
    delete process.env.MCP_USER_ID;
    const ragDenied = await handleMcpRequest({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'jobgrid_rag_query', arguments: { query: 'React' } },
    });
    assert.equal(ragDenied.result.isError, true);
    if (prevMcpUser !== undefined) process.env.MCP_USER_ID = prevMcpUser;

    // Unknown method returns -32601
    const unknown = await handleMcpRequest({ jsonrpc: '2.0', id: 5, method: 'nope/missing' });
    assert.equal(unknown.error.code, -32601);
  } finally {
    await cleanup();
  }
});
