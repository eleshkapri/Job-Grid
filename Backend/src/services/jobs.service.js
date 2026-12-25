import { sanitizeHttpUrl, sanitizeText } from '../utils/security.js';
import { getCachedJson, setCachedJson } from './cache.service.js';

const JOBS_CACHE_KEY = 'jobgrid:jobs:feed:v1';
const CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6000;
const CB_FAILURE_THRESHOLD = 3;
const CB_COOLDOWN_MS = 60 * 1000;

// Defense-in-depth SSRF allowlist: upstream fetches may only target these ATS hosts
export const ALLOWED_UPSTREAM_HOSTS = new Set([
  'boards-api.greenhouse.io',
  'api.lever.co',
  'api.ashbyhq.com',
  'apply.workable.com',
]);

const circuitBreakers = new Map();

function getBreaker(provider) {
  let state = circuitBreakers.get(provider);
  if (!state) {
    state = { failures: 0, openedAt: 0, state: 'closed', lastError: null };
    circuitBreakers.set(provider, state);
  }
  return state;
}

export function canAttemptProvider(provider, now = Date.now()) {
  const b = getBreaker(provider);
  if (b.state === 'open') {
    if (now - b.openedAt >= CB_COOLDOWN_MS) {
      b.state = 'half-open';
      return true;
    }
    return false;
  }
  return true;
}

export function recordProviderSuccess(provider) {
  const b = getBreaker(provider);
  b.failures = 0;
  b.openedAt = 0;
  b.state = 'closed';
  b.lastError = null;
}

export function recordProviderFailure(provider, reason = 'upstream_error', now = Date.now()) {
  const b = getBreaker(provider);
  b.failures += 1;
  b.lastError = String(reason || 'upstream_error').slice(0, 80);
  if (b.failures >= CB_FAILURE_THRESHOLD || b.state === 'half-open') {
    b.state = 'open';
    b.openedAt = now;
  }
}

export function getCircuitBreakerSnapshot() {
  const providers = ['greenhouse', 'lever', 'ashby', 'workable'];
  return providers.map((provider) => {
    const b = getBreaker(provider);
    return {
      provider,
      state: b.state,
      failures: b.failures,
      cooldownRemainingSec:
        b.state === 'open' ? Math.max(0, Math.ceil((CB_COOLDOWN_MS - (Date.now() - b.openedAt)) / 1000)) : 0,
    };
  });
}

export function resetCircuitBreakers() {
  circuitBreakers.clear();
}

let jobsCache = {
  data: [],
  timestamp: 0,
  lastMode: 'curated',
};

export const FALLBACK_CURATED_JOBS = [
  { id: 'gh_stripe_1', title: 'Frontend Engineer (New Grad)', company: 'Stripe', location: 'San Francisco, CA', type: 'On-site', source: 'greenhouse', url: 'https://boards.greenhouse.io/stripe' },
  { id: 'gh_figma_2', title: 'UI Engineer Intern', company: 'Figma', location: 'San Francisco, CA', type: 'On-site', source: 'greenhouse', url: 'https://boards.greenhouse.io/figma' },
  { id: 'gh_notion_3', title: 'Junior Web Developer', company: 'Notion', location: 'New York, NY', type: 'Hybrid', source: 'greenhouse', url: 'https://boards.greenhouse.io/notion' },
  { id: 'gh_discord_4', title: 'Software Engineer (Frontend)', company: 'Discord', location: 'Remote', type: 'Remote', source: 'greenhouse', url: 'https://boards.greenhouse.io/discord' },
  { id: 'lv_spotify_1', title: 'Software Engineer I', company: 'Spotify', location: 'New York, NY', type: 'Hybrid', source: 'lever', url: 'https://jobs.lever.co/spotify' },
  { id: 'lv_twitch_2', title: 'Full Stack Developer', company: 'Twitch', location: 'Remote', type: 'Remote', source: 'lever', url: 'https://jobs.lever.co/twitch' },
  { id: 'lv_netlify_3', title: 'Frontend Developer', company: 'Netlify', location: 'Remote', type: 'Remote', source: 'lever', url: 'https://jobs.lever.co/netlify' },
  { id: 'ashby_linear_1', title: 'React Frontend Developer', company: 'Linear', location: 'Remote', type: 'Remote', source: 'ashby', url: 'https://jobs.ashbyhq.com/linear' },
  { id: 'ashby_ramp_2', title: 'Software Engineer (Product)', company: 'Ramp', location: 'New York, NY', type: 'Hybrid', source: 'ashby', url: 'https://jobs.ashbyhq.com/ramp' },
  { id: 'ashby_replit_3', title: 'Frontend Infrastructure Intern', company: 'Replit', location: 'San Francisco, CA', type: 'On-site', source: 'ashby', url: 'https://jobs.ashbyhq.com/replit' },
  { id: 'ashby_postman_4', title: 'Software Engineer I (Frontend)', company: 'Postman', location: 'Bangalore, India', type: 'Hybrid', source: 'ashby', url: 'https://jobs.ashbyhq.com/postman' },
  { id: 'wrk_sentry_1', title: 'Full Stack Engineer', company: 'Sentry', location: 'San Francisco, CA', type: 'Hybrid', source: 'workable', url: 'https://apply.workable.com/sentry/' },
  { id: 'wrk_invision_2', title: 'Frontend Engineer (Design System)', company: 'InVision', location: 'Remote', type: 'Remote', source: 'workable', url: 'https://apply.workable.com/invision/' },
  { id: 'wrk_swiggy_3', title: 'Web Developer Intern', company: 'Swiggy', location: 'Bangalore, India', type: 'Hybrid', source: 'workable', url: 'https://apply.workable.com/swiggy/' },
];

function capitalize(str) {
  const s = sanitizeText(str, 80);
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

function inferWorkType(location, isRemote = false) {
  if (isRemote || /remote/i.test(location)) return 'Remote';
  if (/hybrid/i.test(location)) return 'Hybrid';
  return 'Full-time';
}

function normalizeJob(job) {
  const location = sanitizeText(job.location || 'Remote', 120) || 'Remote';
  const safeUrl = sanitizeHttpUrl(job.url);
  if (!safeUrl) return null;
  return {
    id: sanitizeText(job.id, 120),
    title: sanitizeText(job.title, 160),
    company: sanitizeText(job.company, 100),
    location,
    type: sanitizeText(job.type || inferWorkType(location, job.isRemote), 40),
    source: sanitizeText(job.source, 40).toLowerCase(),
    description: sanitizeText(job.description || '', 400),
    url: safeUrl,
  };
}

export async function fetchJsonWithTimeout(url, provider = 'unknown') {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !ALLOWED_UPSTREAM_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error('Blocked disallowed upstream host');
  }
  if (!canAttemptProvider(provider)) {
    throw new Error(`Circuit open for ${provider}`);
  }
  try {
    const res = await fetch(parsed.href, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    recordProviderSuccess(provider);
    return data;
  } catch (err) {
    recordProviderFailure(provider, err?.message || 'fetch_failed');
    throw err;
  }
}

async function fetchGreenhouse(token) {
  try {
    const data = await fetchJsonWithTimeout(
      `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs`,
      'greenhouse'
    );
    if (!Array.isArray(data?.jobs)) return [];
    return data.jobs
      .slice(0, 20)
      .map((job) =>
        normalizeJob({
          id: `gh_${token}_${job.id}`,
          title: job.title,
          company: capitalize(token),
          location: job.location?.name || 'Remote',
          url: job.absolute_url,
          source: 'greenhouse',
        })
      )
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function fetchLever(slug) {
  try {
    const data = await fetchJsonWithTimeout(
      `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`,
      'lever'
    );
    if (!Array.isArray(data)) return [];
    return data
      .slice(0, 20)
      .map((job) =>
        normalizeJob({
          id: `lv_${slug}_${job.id}`,
          title: job.text,
          company: capitalize(slug),
          location: job.categories?.location || 'Remote',
          description: job.descriptionPlain || '',
          url: job.hostedUrl,
          source: 'lever',
        })
      )
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function fetchAshby(slug) {
  try {
    const data = await fetchJsonWithTimeout(
      `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`,
      'ashby'
    );
    const list = Array.isArray(data?.jobs) ? data.jobs : Array.isArray(data?.postings) ? data.postings : [];
    return list
      .slice(0, 20)
      .map((job) =>
        normalizeJob({
          id: `ashby_${slug}_${job.id}`,
          title: job.title,
          company: capitalize(slug),
          location:
            typeof job.location === 'string'
              ? job.location
              : job.locationName || (job.isRemote ? 'Remote' : 'San Francisco, CA'),
          isRemote: Boolean(job.isRemote),
          description: job.descriptionPlain || '',
          url: job.applyUrl || `https://jobs.ashbyhq.com/${slug}/${job.id}`,
          source: 'ashby',
        })
      )
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function fetchWorkable(slug) {
  try {
    const data = await fetchJsonWithTimeout(
      `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(slug)}`,
      'workable'
    );
    if (!Array.isArray(data?.jobs)) return [];
    return data.jobs
      .slice(0, 20)
      .map((job) => {
        const loc = job.location
          ? `${job.location.city || ''}, ${job.location.country || ''}`.replace(/^,\s*|,\s*$/g, '').trim()
          : job.telecommute
            ? 'Remote'
            : 'Remote / Hybrid';
        return normalizeJob({
          id: `wrk_${slug}_${job.shortcode || job.id || 'role'}`,
          title: job.title,
          company: data.name || capitalize(slug),
          location: loc || 'Remote',
          isRemote: Boolean(job.telecommute),
          url: job.url || `https://apply.workable.com/${slug}/j/${job.shortcode}/`,
          source: 'workable',
        });
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function deduplicateJobs(list) {
  const seen = new Set();
  const out = [];
  for (const job of list) {
    const key = `${job.source}:${job.company.toLowerCase()}:${job.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(job);
  }
  return out;
}

export async function getAllJobsWithMeta({ forceRefresh = false } = {}) {
  if (!forceRefresh) {
    const sharedCached = await getCachedJson(JOBS_CACHE_KEY);
    if (Array.isArray(sharedCached) && sharedCached.length > 0) {
      return { data: sharedCached, cacheState: 'HIT', mode: jobsCache.lastMode };
    }
    if (jobsCache.data.length > 0 && Date.now() - jobsCache.timestamp < CACHE_TTL_MS) {
      return { data: jobsCache.data, cacheState: 'HIT', mode: jobsCache.lastMode };
    }
  }

  const results = await Promise.all([
    ...['stripe', 'figma', 'notion', 'discord', 'reddit'].map(fetchGreenhouse),
    ...['spotify', 'twitch', 'netlify'].map(fetchLever),
    ...['linear', 'ramp', 'replit', 'vanta'].map(fetchAshby),
    ...['sentry', 'invision'].map(fetchWorkable),
  ]);

  const liveJobs = results.flat();
  if (liveJobs.length === 0 && jobsCache.data.length > 0) {
    // Stale-while-revalidate fallback when upstream boards temporarily fail or trip breakers
    return { data: jobsCache.data, cacheState: 'STALE', mode: jobsCache.lastMode };
  }

  const combined = deduplicateJobs(
    liveJobs.length > 0 ? [...liveJobs, ...FALLBACK_CURATED_JOBS] : FALLBACK_CURATED_JOBS
  );

  jobsCache = {
    data: combined,
    timestamp: Date.now(),
    lastMode: liveJobs.length > 0 ? 'live+curated' : 'curated',
  };

  await setCachedJson(JOBS_CACHE_KEY, combined, Math.round(CACHE_TTL_MS / 1000)).catch(() => {});

  return { data: combined, cacheState: 'MISS', mode: jobsCache.lastMode };
}

export async function getAllJobs({ forceRefresh = false } = {}) {
  const { data } = await getAllJobsWithMeta({ forceRefresh });
  return data;
}

export function getCachedJobsStats() {
  return {
    cachedCount: jobsCache.data.length || FALLBACK_CURATED_JOBS.length,
    mode: jobsCache.lastMode,
    cacheAgeMs: jobsCache.timestamp ? Math.max(0, Date.now() - jobsCache.timestamp) : null,
  };
}
