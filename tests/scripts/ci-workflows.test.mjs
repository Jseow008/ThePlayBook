import { expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { load } from 'js-yaml';
import { classifyPaths } from '../../scripts/classify-ci-changes.mjs';

const workflow = (name) => load(readFileSync(`.github/workflows/${name}.yml`, 'utf8'));
const ci = workflow('ci');
const security = workflow('security');
const nightly = workflow('nightly-e2e');
const databaseSteps = [
  ...security.jobs['security-gate'].steps.filter(({ name }) => ['Setup local Supabase', 'Supabase SQL drift checks', 'Retain personal retrieval evidence'].includes(name)),
  ...security.jobs['catalog-search-evidence'].steps.filter(({ if: condition }) => condition),
];
function applies(step, outcome, outputs) {
  return runInNewContext(step.if, { steps: { scope: { outcome, outputs }, reuse: { outcome: 'skipped', outputs: {} } }, always: () => true });
}

it.each([
  { paths: ['app/globals.css'], expected: false },
  { paths: ['AGENTS.md'], expected: false },
  { paths: ['lib/admin/auth.ts'], expected: true },
  { paths: ['supabase/migrations/002.sql'], expected: true },
  { paths: ['unknown.ts'], expected: true },
])('selects actual security workflow steps for $paths', ({ paths, expected }) => {
  const scope = classifyPaths(paths);
  for (const step of databaseSteps) {
    expect(applies(step, 'success', { run_full: String(scope.runFull), run_database: String(scope.runDatabase) }), step.name).toBe(expected);
  }
});

it.each(['failure', 'skipped', 'success'])('runs database checks on missing output or classifier %s', (outcome) => {
  for (const step of databaseSteps) {
    expect(applies(step, outcome, {}), step.name).toBe(true);
    if (outcome !== 'success') expect(applies(step, outcome, { run_database: 'false' }), step.name).toBe(true);
  }
});

it.each([
  ['success', 'false', 'playwright test --project=desktop-chromium'],
  ['success', 'true', 'playwright test'],
  ['success', '', 'playwright test'],
  ['failure', 'false', 'playwright test'],
  ['skipped', 'false', 'playwright test'],
])('executes browser selection safely for outcome=%s output=%s', (outcome, responsive, expected) => {
  const step = ci.jobs.validate.steps.find(({ name }) => name === 'Test (E2E)');
  // Execute the workflow shell itself with a stub, never launch browsers here.
  const output = execFileSync('bash', ['-c', 'npx() { printf "%s\\n" "$*"; };\n' + step.run], {
    env: { ...process.env, SCOPE_OUTCOME: outcome, RUN_RESPONSIVE: responsive }, encoding: 'utf8',
  });
  expect(output.trim()).toBe(expected);
});

it('keeps required job identities and an unconditional full nightly matrix', () => {
  expect(ci.jobs.validate).toBeDefined();
  expect(security.jobs['security-gate'].name).toBe('Security Validation');
  const steps = nightly.jobs['responsive-e2e'].steps;
  expect(nightly.on.schedule).toHaveLength(1);
  expect(nightly.on).toHaveProperty('workflow_dispatch');
  const browser = steps.find(({ name }) => name === 'Full responsive E2E');
  expect(browser.if).toBeUndefined();
  const job = nightly.jobs['responsive-e2e'];
  expect(job['timeout-minutes']).toBe(45);
  expect(job.strategy).toEqual({ 'fail-fast': false, matrix: { shard: [1, 2] } });
  expect(steps.find(step => step.name === 'Build').if).toBe('matrix.shard == 1');
  expect(browser.run).toBe('npx playwright test --shard=${{ matrix.shard }}/2 --reporter=html,json,./scripts/ci-browser-profile.mjs');
  expect(browser.env.RESPONSIVE_LOCAL_AUTH).toBe('1');
  expect(steps.find(step => step.name === 'Upload Playwright Report').with.name)
    .toBe('nightly-responsive-report-${{ matrix.shard }}');
  expect(steps.find(({ name }) => name === 'Report executed and skipped coverage').if).toBe('always()');
});

it('starts both nightly shards with the same isolated database and restricted worker as CI', () => {
  const nightlySteps = nightly.jobs['responsive-e2e'].steps;
  const stages = ['Setup local Supabase', 'Export local Supabase environment', 'Configure disposable snapshot worker'];
  let previous = -1;
  for (const name of stages) {
    const index = nightlySteps.findIndex(step => step.name === name);
    expect(index).toBeGreaterThan(previous);
    const { run, env } = ci.jobs.validate.steps.find(step => step.name === name);
    expect(nightlySteps[index].if).toBeUndefined();
    expect(nightlySteps[index].run).toBe(run);
    expect(nightlySteps[index].env).toEqual(env);
    previous = index;
  }
  expect(previous).toBeLessThan(nightlySteps.findIndex(step => step.name === 'Build'));
  expect(JSON.stringify(nightly)).not.toContain('secrets.');
});

it('exports only valid local credentials and fails before writing partial or remote credentials', () => {
  const step = nightly.jobs['responsive-e2e'].steps.find(step => step.name === 'Export local Supabase environment');
  const directory = mkdtempSync(join(tmpdir(), 'ci-local-export-'));
  try {
    const file = join(directory, 'env');
    writeFileSync(join(directory, 'npx'), '#!/bin/sh\necho "$STATUS"\n', { mode: 0o700 });
    const run = (status) => spawnSync('bash', ['-c', step.run], {
      encoding: 'utf8', env: { PATH: directory + ':' + process.env.PATH, STATUS: status, GITHUB_ENV: file },
    });
    const base = 'NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321"\nNEXT_PUBLIC_SUPABASE_ANON_KEY="anon"';
    const valid = base + '\nSUPABASE_SERVICE_KEY="local.key"';
    writeFileSync(file, '');
    for (const status of [base, valid.replace('local.key', ''), valid.replace('127.0.0.1', 'example.org'),
      valid + '\nSUPABASE_SERVICE_KEY="other"', valid.replace('SUPABASE_SERVICE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY')]) {
      expect(run(status).status).not.toBe(0);
      expect(readFileSync(file, 'utf8')).toBe('');
    }
    const result = run(valid + '\nDB_URL="private"');
    expect(result.status).toBe(0);
    expect(result.stdout + result.stderr).not.toMatch(/private|local\.key/);
    expect(readFileSync(file, 'utf8')).toBe(valid.replaceAll('"', '') + '\n');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it('reports skipped coverage and rejects empty or missing browser evidence', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ci-e2e-report-'));
  try {
    const file = join(directory, 'report.json');
    const summary = join(directory, 'summary.md');
    const run = () => spawnSync(process.execPath, ['scripts/report-e2e-coverage.mjs', file, '1/2'], {
      encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
    });
    expect(run().status).not.toBe(0);
    writeFileSync(file, JSON.stringify({ stats: { expected: 12, unexpected: 0, flaky: 1, skipped: 4 } }));
    const result = run();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('::warning::');
    expect(result.stdout).toContain('shard 1/2');
    writeFileSync(file, JSON.stringify({ stats: { expected: 1, unexpected: 1, flaky: 0, skipped: 0 } }));
    expect(run().status).not.toBe(0);
    expect(readFileSync(summary, 'utf8')).toContain('skipped: 4');
    writeFileSync(file, JSON.stringify({ stats: { expected: 0, unexpected: 0, flaky: 0, skipped: 4 } }));
    expect(run().status).not.toBe(0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it('configures the disposable restricted snapshot worker before build and browser tests', () => {
  const steps = ci.jobs.validate.steps;
  const setup = steps.findIndex(({ name }) => name === 'Configure disposable snapshot worker');
  expect(setup).toBeGreaterThan(steps.findIndex(({ name }) => name === 'Export local Supabase environment'));
  expect(setup).toBeLessThan(steps.findIndex(({ name }) => name === 'Build'));
  expect(steps[setup].run).toBe('node scripts/configure-ci-snapshot-worker.mjs');
  expect(steps[setup].env.SUPABASE_LOCAL).toBe('1');
  expect(applies(steps[setup], 'success', { run_browser: 'true' })).toBe(true);
  expect(applies(steps[setup], 'success', { run_browser: 'false' })).toBe(false);
  expect(applies(steps[setup], 'failure', {})).toBe(true);
});

it.each([
  ['CI', ci.jobs.validate.steps, 'Test (E2E)'],
  ['nightly', nightly.jobs['responsive-e2e'].steps, 'Full responsive E2E'],
])('tests the compiled app before the existing %s browser suite', (_, steps, original) => {
  const index = (name) => steps.findIndex(step => step.name === name);
  const build = index('Build');
  const install = index('Install Playwright Browsers');
  const compiled = index('Test compiled public journeys');
  expect(build).toBeGreaterThan(0);
  expect(install).toBeGreaterThan(build);
  expect(steps[install].run).toContain('install --with-deps chromium webkit');
  expect(compiled).toBeGreaterThan(install);
  expect(compiled).toBeLessThan(index(original));
  expect(steps[compiled].if).toBe(steps[build].if);
  expect(steps[compiled].env).toEqual(steps[build].env);
  expect(steps[compiled].run).toBe('npx playwright test --config=playwright.compiled.config.ts');
  expect(steps[index('Upload Playwright Report')].with.path).toContain('playwright-report-compiled/');
});

it('partitions the local suite exactly once across both required checks', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  expect(ci.jobs.validate.steps.find(step => step.name === 'Test (Unit)').run).toBe('npm run test:ci');
  expect(scripts['test:ci']).toMatch(/ && npm run test:capacity-harness$/);
  const files = (script) => {
    // Ask the installed Vitest to discover files with the same shell glob expansion as CI.
    const command = scripts[script].split(' && ')[0];
    expect(command).toMatch(/^vitest run\b/);
    return execFileSync('bash', ['-c', command.replace(/^vitest run/, 'node_modules/.bin/vitest list --filesOnly')], {
      encoding: 'utf8',
    }).trim().split('\n');
  };
  const securityFiles = files('test:security');
  expect(securityFiles).toContain('tests/security/workflow-policy.test.ts');
  expect([...files('test:ci'), ...securityFiles].sort()).toEqual(files('test').sort());
}, 20000);

it.each([
  ['tests/components/Card.test.tsx', false],
  ['tests/hooks/useLibrary.test.ts', false],
  ['tests/lib/search/query.test.ts', false],
  ['tests/lib/setup.ts', true],
  ['tests/fixtures/example.test.ts', true],
  ['tests/e2e/home.spec.ts', true],
  ['tests/security/workflow-policy.test.ts', true],
  ['app/page.tsx', true],
])('selects the disposable stack for %s conservatively', (path, expected) => {
  const scope = classifyPaths([path, 'docs/guide.md']);
  const outputs = { run_full: String(scope.runFull), run_browser: String(scope.runBrowser), run_database: String(scope.runDatabase) };
  const steps = ci.jobs.validate.steps;
  const unit = steps.findIndex(step => step.name === 'Test (Unit)');
  expect(applies(steps[unit], 'success', outputs)).toBe(true);
  const securityUnit = security.jobs['security-gate'].steps.find(step => step.run === 'npm run test:security');
  expect(applies(securityUnit, 'success', outputs)).toBe(true);
  for (const step of [...steps.slice(unit + 1).filter(step => step.name !== 'Save Playwright binaries'), ...databaseSteps]) {
    expect(applies(step, 'success', outputs), step.name).toBe(expected);
    expect(applies(step, 'failure', outputs), step.name).toBe(true);
    expect(applies(step, 'success', {}), step.name).toBe(true);
  }
  expect(classifyPaths([path, 'lib/auth.ts'])).toMatchObject({ runBrowser: true, runDatabase: true, runResponsive: true });
});

it.each(['private', 'internal', undefined, 'public'])('limits credentialed dispatch for visibility %s', visibility => {
  const github = { event_name: 'workflow_dispatch', ref: 'refs/heads/main', ref_protected: true, event: { repository: { visibility } } };
  const evaluate = condition => runInNewContext(condition, { github, inputs: { base_url: 'https://www.netflux.blog' } });
  const smoke = security.jobs['production-public'];
  expect(evaluate(smoke.if)).toBe(true);
  const notice = smoke.steps.find(step => step.name === 'Report outstanding operator checks');
  expect(evaluate(notice.if)).toBe(visibility !== 'public');
  for (const id of ['production-database', 'production-verification']) {
    expect(evaluate(security.jobs[id].if)).toBe(visibility === 'public');
  }
});

it('reclassifies draft transitions and cancels superseded PR verification only', () => {
  for (const workflow of [ci, security]) {
    expect(workflow.on.pull_request.types).toEqual(expect.arrayContaining([
      'opened', 'reopened', 'synchronize', 'converted_to_draft', 'ready_for_review',
    ]));
    expect(workflow.concurrency['cancel-in-progress']).toBe("${{ github.event_name == 'pull_request' }}");
  }
  expect(security.jobs['security-gate'].steps.find(step => step.name === 'Run Gitleaks').if).toBeUndefined();
  expect(ci.jobs.validate.steps.find(step => step.name === 'Validate route-shell policy').if).toBeUndefined();
});

it('restores only browser binaries and saves only on main, with install still required', () => {
  const jobs = [ci.jobs.validate, nightly.jobs['responsive-e2e']];
  const keys = jobs.map(job => {
    const restore = job.steps.find(step => step.id === 'browsers');
    const save = job.steps.find(step => step.name === 'Save Playwright binaries');
    expect(job['runs-on']).toBe('ubuntu-24.04');
    expect(restore.with.path).toBe('~/.cache/ms-playwright');
    expect(save.with.path).toBe(restore.with.path);
    expect(restore.with.key).toContain("hashFiles('package-lock.json')");
    expect(restore.with.key).toContain('runner.arch');
    expect(save.with.key).toContain('cache-primary-key');
    expect(save.if).toContain("github.ref == 'refs/heads/main'");
    expect(save.if).toContain("github.event_name != 'pull_request'");
    expect(job.steps.find(step => step.name === 'Install Playwright Browsers').if ?? '').not.toContain('cache');
    return restore.with.key;
  });
  expect(keys[0]).toBe(keys[1]);
});

it('only reuses the development matrix on a positive, successful lookup', () => {
  const steps = ci.jobs.validate.steps;
  const lookup = steps.find(step => step.id === 'reuse');
  expect(lookup.if).toBe("github.event_name == 'push' && github.ref == 'refs/heads/main'");
  expect(lookup['continue-on-error']).toBe(true);
  for (const step of steps.filter(step => step.id !== 'e2e')) expect(step.if ?? '').not.toContain('steps.reuse');
  const condition = steps.find(step => step.id === 'e2e').if;
  for (const [outcome, reuse, run] of [['success', 'true', false], ['success', '', true], ['failure', 'true', true], ['skipped', 'true', true]]) {
    const steps = { scope: { outcome: 'success', outputs: { run_browser: 'true' } }, reuse: { outcome, outputs: { reuse } } };
    expect(runInNewContext(condition, { steps })).toBe(run);
  }
});

it('issues a tree-specific report only after the full PR matrix succeeds', () => {
  const dir = mkdtempSync(join(tmpdir(), 'netflux-pr-report-'));
  const step = ci.jobs.validate.steps.find(step => step.id === 'e2e');
  const run = (specs, responsive, code) => {
    const file = join(dir, 'output');
    writeFileSync(file, '');
    const result = spawnSync('bash', ['-c', 'npx() { echo "$*"; return "$RESULT"; }\n' + step.run], {
      encoding: 'utf8', env: { ...process.env, RESULT: String(code), SCOPE_OUTCOME: 'success', RUN_RESPONSIVE: responsive,
        BROWSER_SPECS: specs, GITHUB_OUTPUT: file, GITHUB_EVENT_NAME: 'pull_request', GITHUB_SHA: 'HEAD',
        PR_NUMBER: '100', GITHUB_RUN_ATTEMPT: '2' },
    });
    return [result.status, result.stdout.trim(), readFileSync(file, 'utf8').trim()];
  };
  try {
    const tree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim();
    expect(run('', 'true', 0)).toEqual([0, 'playwright test', 'report=playwright-report-full-100-' + tree + '-2']);
    expect(run('', 'true', 1)).toEqual([1, 'playwright test', '']);
    expect(run('', 'false', 0)).toEqual([0, 'playwright test --project=desktop-chromium', '']);
    const specs = 'tests/e2e/search.spec.ts tests/e2e/auth.spec.ts';
    expect(run(specs, 'true', 0)).toEqual([0, 'playwright test ' + specs, '']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
