import readline from 'readline';
import dotenv from 'dotenv';
import { initDatabase } from '../src/config/database.js';
import { getAllJobs } from '../src/services/jobs.service.js';
import { generateFullAtsReport } from '../src/services/ai.service.js';
import { queryUserVectors } from '../src/services/vector.service.js';
import { buildColdEmails } from '../src/templates/outreach.templates.js';
import { classifyPromptInput, sanitizeAiOutput } from '../src/utils/promptGuard.js';
import { sanitizeText } from '../src/utils/security.js';

dotenv.config();
initDatabase();

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'job-grid-mcp', version: '1.0.0' };

export const MCP_TOOLS = [
  {
    name: 'jobgrid_search_jobs',
    description: 'Search deduplicated openings from Greenhouse, Lever, Ashby, and Workable.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Role title, company, or stack keyword' },
        remoteOnly: { type: 'boolean', description: 'Restrict results to remote roles' },
        limit: { type: 'number', description: 'Max results (1-20)' },
      },
    },
  },
  {
    name: 'jobgrid_analyze_jd',
    description: 'Score a candidate profile/skills against a job description and list severity-ranked gaps.',
    inputSchema: {
      type: 'object',
      required: ['jobDescription'],
      properties: {
        title: { type: 'string' },
        company: { type: 'string' },
        jobDescription: { type: 'string' },
        skills: { type: 'array', items: { type: 'string' } },
        selfDescription: { type: 'string' },
      },
    },
  },
  {
    name: 'jobgrid_draft_referral',
    description: 'Generate concise cold referral, hiring manager, and follow-up email drafts.',
    inputSchema: {
      type: 'object',
      required: ['roleTitle', 'company'],
      properties: {
        candidateName: { type: 'string' },
        roleTitle: { type: 'string' },
        company: { type: 'string' },
        matchedSkills: { type: 'array', items: { type: 'string' } },
        jobUrl: { type: 'string' },
      },
    },
  },
  {
    name: 'jobgrid_rag_query',
    description: 'Query owner-scoped resume/profile vector chunks (requires MCP_USER_ID env var).',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: { type: 'string' },
        topK: { type: 'number' },
      },
    },
  },
];

export const MCP_RESOURCES = [
  {
    uri: 'jobgrid://architecture/stack',
    name: 'Job Grid Stack Overview',
    mimeType: 'application/json',
    description: 'High-level platform architecture and active storage/security controls.',
  },
];

export async function handleMcpRequest(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return {
      jsonrpc: '2.0',
      id: msg?.id ?? null,
      error: { code: -32600, message: 'Invalid Request' },
    };
  }

  const { id, method, params = {} } = msg;

  // Notifications have no id and expect no reply
  if (method.startsWith('notifications/')) {
    return null;
  }

  try {
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {}, resources: {} },
          serverInfo: SERVER_INFO,
        },
      };
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    }

    if (method === 'resources/list') {
      return { jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } };
    }

    if (method === 'resources/read') {
      if (params.uri !== 'jobgrid://architecture/stack') {
        return { jsonrpc: '2.0', id, error: { code: -32002, message: 'Resource not found' } };
      }
      return {
        jsonrpc: '2.0',
        id,
        result: {
          contents: [
            {
              uri: params.uri,
              mimeType: 'application/json',
              text: JSON.stringify({
                name: 'Job Grid',
                frontend: 'React 18 + Vite 6 + Tailwind v4 + Three.js/R3F',
                backend: 'Express 5 + SQLite WAL (Postgres/pgvector schema ready) + Argon2id + RFC-6455 WS',
                cache: 'Redis-compatible adapter (RESP2 when REDIS_URL is set)',
                extension: 'Chrome Manifest V3',
              }),
            },
          ],
        },
      };
    }

    if (method === 'tools/call') {
      const name = String(params.name || '');
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};

      // Stage 2: Scan all string arguments for prompt-extraction / override attacks
      for (const [argKey, argVal] of Object.entries(args)) {
        const textToCheck = Array.isArray(argVal) ? argVal.join(' ') : typeof argVal === 'string' ? argVal : '';
        if (!textToCheck) continue;
        const verdict = classifyPromptInput(textToCheck);
        if (verdict.blocked) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: `Blocked by AI safety guard (${argKey}: ${verdict.reason}).` }],
            },
          };
        }
      }

      if (name === 'jobgrid_search_jobs') {
        const q = sanitizeText(args.query || '', 120).toLowerCase();
        const remoteOnly = Boolean(args.remoteOnly);
        const limit = Math.min(Math.max(1, Number(args.limit) || 10), 20);
        let jobs = await getAllJobs();
        if (remoteOnly) jobs = jobs.filter((j) => /remote/i.test(`${j.location} ${j.type}`));
        if (q) {
          jobs = jobs.filter((j) => `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(q));
        }
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(jobs.slice(0, limit), null, 2) }],
          },
        };
      }

      if (name === 'jobgrid_analyze_jd') {
        const jd = sanitizeText(args.jobDescription || '', 5000);
        if (jd.length < 15) {
          return { jsonrpc: '2.0', id, error: { code: -32602, message: 'jobDescription must be at least 15 chars' } };
        }
        const report = generateFullAtsReport({
          user: { name: 'Candidate' },
          profile: { skills: Array.isArray(args.skills) ? args.skills.slice(0, 50) : [] },
          title: sanitizeText(args.title || '', 120),
          company: sanitizeText(args.company || '', 100),
          jobUrl: '',
          jobDescription: jd,
          selfDescription: sanitizeText(args.selfDescription || '', 2000),
          resumeText: '',
          resumeName: '',
        });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  sanitizeAiOutput({
                    match_score: report.match_score,
                    matched_skills: report.matched_skills,
                    skill_gaps: report.skill_gaps,
                  }).value,
                  null,
                  2
                ),
              },
            ],
          },
        };
      }

      if (name === 'jobgrid_draft_referral') {
        const roleTitle = sanitizeText(args.roleTitle || '', 120);
        const companyLabel = sanitizeText(args.company || '', 100);
        if (!roleTitle || !companyLabel) {
          return { jsonrpc: '2.0', id, error: { code: -32602, message: 'roleTitle and company are required' } };
        }
        const emails = buildColdEmails({
          candidateName: sanitizeText(args.candidateName || 'Candidate', 80),
          roleTitle,
          companyLabel,
          matchedSkills: Array.isArray(args.matchedSkills) ? args.matchedSkills.slice(0, 10) : [],
          jobUrl: sanitizeText(args.jobUrl || '', 500),
          portfolioUrl: '',
          linkedinUrl: '',
        });
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(sanitizeAiOutput(emails).value, null, 2) }] },
        };
      }

      if (name === 'jobgrid_rag_query') {
        // Fail closed: never expose any user's vector chunks unless explicitly scoped via env var
        const scopedUserId = Number(process.env.MCP_USER_ID || 0);
        if (!Number.isInteger(scopedUserId) || scopedUserId <= 0) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Set MCP_USER_ID env var to scope private RAG retrieval.' }],
            },
          };
        }
        const hits = queryUserVectors({
          userId: scopedUserId,
          query: sanitizeText(args.query || '', 300),
          topK: Math.min(Math.max(1, Number(args.topK) || 5), 10),
        });
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(sanitizeAiOutput(hits).value, null, 2) }] },
        };
      }

      return { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${name}` } };
    }

    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err?.message || 'Internal error' },
    };
  }
}

// Start stdio transport only when executed directly (`node mcp/server.js`)
const isDirectRun = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/mcp/server.js');
if (isDirectRun) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
      return;
    }
    const response = await handleMcpRequest(parsed);
    if (response) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  });
}
