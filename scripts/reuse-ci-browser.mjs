import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const sha = /^[0-9a-f]{40}$/;
const positive = value => Number.isSafeInteger(value) && value > 0;

// Ask GitHub for metadata only. Never unpack artifacts or execute PR code here.
export async function findBrowserRun({ repository, commit, tree, get, now = Date.now() }) {
  if (!sha.test(commit) || !sha.test(tree)) return;
  const pulls = await get('commits/' + commit + '/pulls');
  if (!Array.isArray(pulls) || pulls.length !== 1) return;
  const [pr] = pulls;
  if (!positive(pr.number) || !pr.merged_at || pr.merge_commit_sha !== commit ||
      pr.base?.ref !== 'main' || pr.base.repo?.full_name !== repository ||
      pr.head?.repo?.full_name !== repository || !sha.test(pr.head.sha)) return;

  const runs = await get('actions/workflows/ci.yml/runs?event=pull_request&head_sha=' + pr.head.sha + '&per_page=1');
  const run = runs.workflow_runs?.[0];
  if (!run || !positive(run.id) || !positive(run.run_attempt) ||
      run.path !== '.github/workflows/ci.yml' || run.event !== 'pull_request' ||
      run.repository?.full_name !== repository || run.head_repository?.full_name !== repository ||
      run.head_sha !== pr.head.sha || run.status !== 'completed' || run.conclusion !== 'success') return;

  const age = now - Date.parse(run.run_started_at);
  if (!Number.isFinite(age) || age < 0 || age > 24 * 60 * 60 * 1000) return;
  const name = 'playwright-report-full-' + pr.number + '-' + tree + '-' + run.run_attempt;
  const prefix = 'actions/runs/' + run.id;
  const { artifacts } = await get(prefix + '/artifacts?name=' + name);
  if (!Array.isArray(artifacts) || artifacts.length !== 1 || artifacts[0].name !== name ||
      artifacts[0].expired !== false || !(artifacts[0].size_in_bytes > 0)) return;

  const { jobs } = await get(prefix + '/attempts/' + run.run_attempt + '/jobs');
  const validate = jobs.filter(job => job.name === 'validate');
  if (validate.length !== 1 || validate[0].conclusion !== 'success') return;
  for (const name of ['Build', 'Test compiled public journeys', 'Test (E2E)', 'Upload Playwright Report']) {
    if (!validate[0].steps?.some(step => step.name === name && step.conclusion === 'success')) return;
  }
  return { id: run.id, number: pr.number };
}

export async function checkPush(env, request = fetch) {
  const { GITHUB_REPOSITORY: repository, GITHUB_SHA: commit, GH_TOKEN: token } = env;
  if (env.GITHUB_EVENT_NAME !== 'push' || env.GITHUB_REF !== 'refs/heads/main' ||
      env.GITHUB_RUN_ATTEMPT !== '1' || !token || !repository || !sha.test(commit)) return;
  const git = rev => execFileSync('git', ['rev-parse', rev], { encoding: 'utf8' }).trim();
  if (git('HEAD') !== commit) return;
  const tree = git('HEAD^{tree}');
  const signal = AbortSignal.timeout(15000);
  const get = async path => {
    const response = await request('https://api.github.com/repos/' + repository + '/' + path, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
      redirect: 'error', signal,
    });
    if (!response.ok) throw new Error('GitHub metadata unavailable');
    return response.json();
  };
  return findBrowserRun({ repository, commit, tree, get }).catch(() => undefined);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const run = await checkPush(process.env);
  const message = run
    ? 'Reusing six-viewport results for the identical tree from PR #' + run.number +
      ' (https://github.com/' + process.env.GITHUB_REPOSITORY + '/actions/runs/' + run.id + '). Compiled smoke runs again.'
    : 'No matching full PR browser report verified. Run all six viewports.';
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + '\n');
  if (run && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'reuse=true\n');
}
