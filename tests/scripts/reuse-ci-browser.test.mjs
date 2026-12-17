import { expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { checkPush, findBrowserRun } from '../../scripts/reuse-ci-browser.mjs';

const repository = 'owner/example';
const commit = 'a'.repeat(40);
const tree = 'b'.repeat(40);
const head = 'c'.repeat(40);
const now = Date.parse('2026-12-17T08:00:00Z');

function fixture() {
  const pr = {
    number: 52, merged_at: new Date(now).toISOString(), merge_commit_sha: commit,
    base: { ref: 'main', repo: { full_name: repository } },
    head: { sha: head, repo: { full_name: repository } },
  };
  const run = {
    id: 567, run_attempt: 2, path: '.github/workflows/ci.yml', event: 'pull_request',
    status: 'completed', conclusion: 'success', head_sha: head,
    repository: { full_name: repository }, head_repository: { full_name: repository },
    run_started_at: new Date(now - 3600000).toISOString(),
  };
  const name = 'playwright-report-full-52-' + tree + '-2';
  const artifact = { name, expired: false, size_in_bytes: 1024 };
  const job = {
    name: 'validate', conclusion: 'success',
    steps: ['Build', 'Test compiled public journeys', 'Test (E2E)', 'Upload Playwright Report']
      .map(name => ({ name, conclusion: 'success' })),
  };
  const pulls = [pr];
  const responses = new Map([
    ['commits/' + commit + '/pulls', pulls],
    ['actions/workflows/ci.yml/runs?event=pull_request&head_sha=' + head + '&per_page=1', { workflow_runs: [run] }],
    ['actions/runs/567/artifacts?name=' + name, { artifacts: [artifact] }],
    ['actions/runs/567/attempts/2/jobs', { jobs: [job] }],
  ]);
  const get = async path => {
    expect(responses.has(path)).toBe(true);
    return responses.get(path);
  };
  return { pulls, pr, run, artifact, job, options: { commit, tree, repository, now, get } };
}

it('accepts successful complete browser evidence tied to the exact merge tree and run attempt', async () => {
  await expect(findBrowserRun(fixture().options)).resolves.toEqual({ id: 567, number: 52 });
});

it.each([
  ['missing PR', f => f.pulls.pop()],
  ['ambiguous PR', f => f.pulls.push(f.pr)],
  ['unmerged', f => { f.pr.merged_at = null; }],
  ['another merge', f => { f.pr.merge_commit_sha = head; }],
  ['wrong base', f => { f.pr.base.ref = 'dev'; }],
  ['fork', f => { f.pr.head.repo.full_name = 'fork/example'; }],
  ['another head', f => { f.run.head_sha = commit; }],
  ['wrong workflow', f => { f.run.path = '.github/workflows/nightly-e2e.yml'; }],
  ['wrong event', f => { f.run.event = 'push'; }],
  ['different source', f => { f.run.head_repository.full_name = 'fork/example'; }],
  ['cancelled', f => { f.run.conclusion = 'cancelled'; }],
  ['in progress', f => { f.run.status = 'in_progress'; }],
  ['older than one day', f => { f.run.run_started_at = new Date(now - 86400001).toISOString(); }],
  ['invalid date', f => { f.run.run_started_at = null; }],
  ['different tree', f => { f.artifact.name = f.artifact.name.replace(tree, head); }],
  ['prior attempt', f => { f.artifact.name = f.artifact.name.replace(/-2$/, '-1'); }],
  ['targeted matrix', f => { f.artifact.name = 'playwright-report-2'; }],
  ['empty report', f => { f.artifact.size_in_bytes = 0; }],
  ['expired report', f => { f.artifact.expired = true; }],
  ['unsuccessful job', f => { f.job.conclusion = 'failure'; }],
  ['missing upload', f => f.job.steps.pop()],
  ['compiled failure', f => { f.job.steps[1].conclusion = 'failure'; }],
  ['matrix skipped', f => { f.job.steps[2].conclusion = 'skipped'; }],
])('requires full verification with %s', async (_, change) => {
  const data = fixture();
  change(data);
  await expect(findBrowserRun(data.options)).resolves.toBeUndefined();
});

it('falls back on API denial, network failure, wrong checkout and manual reruns without exposing the token', async () => {
  const env = {
    GITHUB_REPOSITORY: repository, GITHUB_SHA: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    GH_TOKEN: 'placeholder', GITHUB_REF: 'refs/heads/main', GITHUB_EVENT_NAME: 'push', GITHUB_RUN_ATTEMPT: '1',
  };
  const urls = [];
  const denied = async url => {
    urls.push(url);
    return { ok: false };
  };
  await expect(checkPush(env, denied)).resolves.toBeUndefined();
  await expect(checkPush(env, async () => { throw new Error('network failure'); })).resolves.toBeUndefined();
  for (const override of [{ GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_RUN_ATTEMPT: '2' },
    { GITHUB_SHA: commit }, { GH_TOKEN: '' }, { GITHUB_REF: 'refs/heads/other' }]) {
    await expect(checkPush({ ...env, ...override }, denied)).resolves.toBeUndefined();
  }
  expect(urls).toEqual(['https://api.github.com/repos/' + repository + '/commits/' + env.GITHUB_SHA + '/pulls']);
});
