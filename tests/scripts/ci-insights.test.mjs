import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { completedMonth, measure, summary } from '../../scripts/actions-usage.mjs';
import { profile, renderProfile, skipReason } from '../../scripts/ci-browser-profile.mjs';

const workflow = name => load(readFileSync('.github/workflows/' + name + '.yml', 'utf8'));
const period = completedMonth('', new Date('2027-01-01T01:00:00Z'));
const time = offset => new Date(period.start + offset * 1000).toISOString();
const run = { id: 17, path: '.github/workflows/ci.yml', updated_at: time(600) };
const job = (id, start, seconds, conclusion = 'success') => ({
  id, name: 'validate', started_at: time(start), completed_at: time(start + seconds), conclusion,
});

it('uses a complete UTC period across January, leap years and invalid inputs', () => {
  expect(period.month).toBe('2026-12');
  expect(new Date(period.end).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  const leap = completedMonth('2024-02', new Date('2024-03-01'));
  expect(leap.end - leap.start).toBe(29 * 86400000);
  for (const month of ['2026-13', '2026-1', '2026-01&per_page=1', '2027-01']) {
    expect(() => completedMonth(month, new Date('2027-01-01'))).toThrow();
  }
});

it('counts parallel jobs and all attempts once, including reruns of earlier workflows', async () => {
  const requests = [];
  const get = async path => {
    requests.push(path);
    if (path.startsWith('actions/runs?')) {
      if (!path.includes('2026-10-31..')) return { total_count: 0, workflow_runs: [] };
      return { total_count: 2, workflow_runs: path.endsWith('page=1') ? [run] : [{ id: 9, updated_at: time(-1) }] };
    }
    expect(path).toContain('actions/runs/17/jobs?filter=all');
    const jobs = path.endsWith('page=1') ? [job(1, 0, 60), job(2, 0, 61, 'failure'), job(3, -2, 8)]
      : [job(2, 0, 61), job(4, 100, 2, 'cancelled'), job(5, 1, 10, 'skipped'), job(6, 1, 0), job(7, 31 * 86400, 30)];
    return { total_count: 8, jobs };
  };
  const result = await measure(period, get);
  expect(requests.some(path => path.includes('2026-12-31&'))).toBe(true);
  expect(result.total).toEqual({ jobs: 3, seconds: 123, minutes: 4, failed: 1, cancelled: 1 });
  expect(summary(result)).toContain('| ci.yml / validate | 3 | 4 | 1 | 1 |');
});

it('rejects incomplete API data and does not report user-controlled job names', async () => {
  await expect(measure(period, async () => ({ total_count: 1000, workflow_runs: [] }))).rejects.toThrow('limit');
  await expect(measure(period, async () => ({ total_count: 1, workflow_runs: [] }))).rejects.toThrow('Incomplete');
  const query = data => measure(period, async path => path.includes('/jobs?')
    ? { total_count: 1, jobs: [data] } : { total_count: 1, workflow_runs: [run] });
  await expect(query({ ...job(1, 0, 1), completed_at: null })).rejects.toThrow('timing');
  const result = await query({ ...job(1, 0, 1), name: 'untrusted | text' });
  expect(JSON.stringify(result)).not.toContain('untrusted');
});

it('schedules a read-only report on main without billing credentials', () => {
  const usage = workflow('actions-usage');
  expect(usage.on.schedule).toEqual([{ cron: '17 2 1 * *' }]);
  expect(usage.on).toHaveProperty('workflow_dispatch');
  expect(usage.jobs.usage.if).toBe("github.ref == 'refs/heads/main'");
  expect(usage.jobs.usage.permissions).toEqual({ actions: 'read', contents: 'read' });
  expect(JSON.stringify(usage)).not.toContain('secrets.');
});

it('accounts for both nightly shards without exposing arbitrary job labels', async () => {
  const result = await measure(period, async path => path.includes('/jobs?')
    ? { total_count: 2, jobs: [1, 2].map(id => ({ ...job(id, 0, 60), name: 'responsive-e2e (' + id + ')' })) }
    : { total_count: 1, workflow_runs: [{ ...run, path: '.github/workflows/nightly-e2e.yml' }] });
  expect(summary(result)).toContain('| nightly-e2e.yml / responsive-e2e | 2 | 2 | 0 | 0 |');
});

it('classifies the landscape and local Admin viewport restrictions', () => {
  for (const description of ['Landscape keyboard regression', 'Only for the disposable local desktop and mobile suite']) {
    expect(skipReason({ annotations: [{ type: 'skip', description }] })).toBe('Viewport or engine restriction');
  }
});

it('profiles retries by viewport and keeps arbitrary output and skip text out of reports', () => {
  const sample = {
    title: 'example', location: { file: '/tmp/private/page.spec.ts', line: 9 },
    parent: { project: () => ({ name: 'tablet-portrait' }) },
    results: [{ duration: 3000, stdout: 'sensitive' }, { duration: 123 }],
    outcome: () => 'flaky', annotations: [],
  };
  const rows = profile([{
    ...sample, results: [], outcome: () => 'skipped',
    annotations: [{ type: 'skip', description: 'RESPONSIVE_AUTH_EMAIL sensitive' }],
  }, sample]);
  expect(rows[0]).toMatchObject({ totalMs: 3123, project: 'tablet-portrait', attemptsMs: [3000, 123] });
  expect(JSON.stringify(rows)).not.toMatch(/sensitive|private/);
  const report = renderProfile(rows, 'responsive');
  expect(report).toContain('Signed-in account required (1)');
  expect(report).toContain('Passed after retry (1)');
});

it('exercises the seeded reader in CI and nightly without configuring a production target', () => {
  const sql = readFileSync('supabase/seed.sql', 'utf8');
  for (const [name, id, step] of [['ci', 'validate', 'Test (E2E)'], ['nightly-e2e', 'responsive-e2e', 'Full responsive E2E']]) {
    const steps = workflow(name).jobs[id].steps;
    const env = steps.find(s => s.name === step).env;
    expect(env.PLAYWRIGHT_BASE_URL).toBeUndefined();
    expect(env.SMOKE_READ_PATH).toMatch(/^\/read\/[a-f0-9-]{36}$/);
    const item = env.SMOKE_READ_PATH.slice(6);
    for (const order of [0, 1]) expect(sql).toContain("'" + item + "',\n  " + order + ',');
    expect(steps.find(s => s.name === 'Upload Playwright Report').with.path).toContain('browser-profiles/');
  }
});
