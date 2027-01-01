import { appendFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const day = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0, 10);
export function completedMonth(input, now = new Date()) {
  const boundary = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const month = input || iso(boundary - day).slice(0, 7);
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Expected a UTC month in YYYY-MM format');
  const start = Date.parse(month + '-01T00:00:00Z');
  const end = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1);
  if (end > boundary) throw new Error('Select a completed UTC month');
  return { month, start, end };
}

// Public report: group unknown workflow and matrix names without copying
// arbitrary PR text or operational values to the log or summary.
const jobs = new Set(['validate', 'Security Validation', 'Catalog Search Evidence', 'PR scope',
  'Supabase Advisor Audit', 'Dependency Posture Audit', 'responsive-e2e',
  'process-personal-evidence-index', 'process-notification-queue', 'usage']);
const known = new Set(['ci.yml', 'security.yml', 'nightly-e2e.yml', 'pr-scope.yml',
  'process-personal-evidence.yml', 'process-request-notifications.yml', 'actions-usage.yml']);
function group(run, job) {
  const workflow = run.path?.split('/').at(-1);
  if (!known.has(workflow)) return 'Other workflows';
  if (workflow === 'nightly-e2e.yml' && /^responsive-e2e \([12]\)$/.test(job.name))
    return 'nightly-e2e.yml / responsive-e2e';
  return workflow + ' / ' + (jobs.has(job.name) ? job.name : 'other jobs');
}

async function* pages(get, route, key) {
  let fetched = 0;
  for (let page = 1; ; page++) {
    const data = await get(route + '&per_page=100&page=' + page);
    if (!Array.isArray(data[key]) || !Number.isSafeInteger(data.total_count) || data.total_count < 0)
      throw new Error('Invalid Actions response');
    if (key === 'workflow_runs' && data.total_count >= 1000) throw new Error('Weekly run window reached the API limit');
    yield* data[key];
    fetched += data[key].length;
    if (fetched >= data.total_count) return;
    if (!data[key].length) throw new Error('Incomplete Actions page');
  }
}

export async function measure({ month, start, end }, get) {
  const seen = new Set();
  const groups = new Map();
  const total = { jobs: 0, seconds: 0, minutes: 0, failed: 0, cancelled: 0 };
  // Reruns can target a run created up to 30 days earlier. Account for
  // individual attempts by job start, not by the initial workflow date.
  for (let from = start - 31 * day; from < end; from += 7 * day) {
    const to = Math.min(from + 7 * day, end);
    const range = iso(from) + '..' + iso(to - day);
    for await (const run of pages(get, 'actions/runs?created=' + range, 'workflow_runs')) {
      if (Date.parse(run.updated_at) < start) continue;
      if (!Number.isSafeInteger(run.id)) throw new Error('Missing workflow ID');
      for await (const job of pages(get, 'actions/runs/' + run.id + '/jobs?filter=all', 'jobs')) {
        if (job.conclusion === 'skipped' || (!job.started_at && job.conclusion === 'cancelled')) continue;
        const begin = Date.parse(job.started_at);
        if (!Number.isSafeInteger(job.id) || !Number.isFinite(begin)) throw new Error('Missing job identity or timing');
        if (begin < start || begin >= end || seen.has(job.id)) continue;
        const seconds = (Date.parse(job.completed_at) - begin) / 1000;
        if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Incomplete job timing. Repeat once jobs finish.');
        if (!seconds) continue;
        seen.add(job.id);
        const name = group(run, job);
        if (!groups.has(name)) groups.set(name, { name, jobs: 0, seconds: 0, minutes: 0, failed: 0, cancelled: 0 });
        for (const entry of [total, groups.get(name)]) {
          entry.jobs++;
          entry.seconds += seconds;
          entry.minutes += Math.ceil(seconds / 60);
          if (job.conclusion === 'failure') entry.failed++;
          if (job.conclusion === 'cancelled') entry.cancelled++;
        }
      }
    }
  }
  return { month, total, groups: [...groups.values()].sort((a, b) => b.minutes - a.minutes) };
}

export function summary({ month, total, groups }) {
  const row = item => '| ' + [item.name, item.jobs, item.minutes, item.failed, item.cancelled].join(' | ') + ' |';
  return ['## GitHub Actions usage for ' + month + ' UTC', '',
    'Jobs started in this month, including retries. Runner minutes rounded up per job. Excludes skipped and zero-duration jobs. This estimate does not calculate charges.', '',
    '| Workflow / job | Jobs | Runner minutes | Failed | Cancelled |', '| --- | ---: | ---: | ---: | ---: |',
    ...groups.map(row), row({ name: '**Total**', ...total }), ''].join('\n');
}

async function request(path) {
  const { GH_TOKEN, GITHUB_REPOSITORY } = process.env;
  if (!GH_TOKEN || !GITHUB_REPOSITORY) throw new Error('Missing GitHub context');
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch('https://api.github.com/repos/' + GITHUB_REPOSITORY + '/' + path, {
      headers: { Authorization: 'Bearer ' + GH_TOKEN, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(30000), redirect: 'error',
    });
    if (response.ok) {
      const left = response.headers.get('x-ratelimit-remaining');
      if (left !== null && Number(left) < 50) throw new Error('Insufficient API headroom. No partial report published.');
      return response.json();
    }
    if (response.status < 500 || attempt === 2) throw new Error('Actions request failed with HTTP ' + response.status);
    await delay(1000 * (attempt + 1));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await measure(completedMonth(process.env.USAGE_MONTH), request);
  writeFileSync('actions-usage.json', JSON.stringify(report, null, 2));
  const text = summary(report);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
}
