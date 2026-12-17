import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { load } = createRequire(import.meta.url)('js-yaml') as { load: (source: string) => Workflow };
type Step = { name?: string; run?: string; uses?: string; with?: Record<string, unknown>; env?: Record<string, string> };
type Job = Step & { if?: string; permissions: Record<string, string>; environment?: string; steps?: Step[] };
type Workflow = { on: Record<string, unknown>; permissions: Record<string, string>; jobs: Record<string, Job> };

const dispatch = "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && github.ref_protected";
const scheduled = "github.event_name == 'schedule' || (" + dispatch + ")";
const production = dispatch + " && inputs.base_url != ''";
const reviewedProduction = production + " && github.event.repository.visibility == 'public'";
const privileged = new Map([
    ['security.yml/production-public', production],
    ['security.yml/production-database', reviewedProduction],
    ['security.yml/production-verification', reviewedProduction],
    ['security.yml/supabase-advisor-audit', scheduled],
    ['process-request-notifications.yml/process-notification-queue', scheduled],
    ['process-personal-evidence.yml/process-personal-evidence-index', scheduled],
]);

const approvedSecrets = new Map([
    ['production-database/Verify production migration parity and SQL security', ['PRODUCTION_VERIFY_SUPABASE_DB_URL']],
    ['production-database/Check production Supabase advisors', ['PRODUCTION_VERIFY_SUPABASE_ACCESS_TOKEN', 'PRODUCTION_VERIFY_SUPABASE_PROJECT_REF']],
    ['production-verification/Run live production browser smoke', ['PRODUCTION_SMOKE_HEALTH_CHECK_SECRET', 'PRODUCTION_SMOKE_ADMIN_EMAIL', 'PRODUCTION_SMOKE_ADMIN_PASSWORD']],
    ['supabase-advisor-audit/Run Supabase security advisors', ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF']],
    ['process-personal-evidence-index/Process a bounded personal evidence batch', ['CRON_SECRET']],
    ['process-notification-queue/Trigger request notification outbox', ['CRON_SECRET']],
]);

function checkAction({ uses, with: inputs }: Step) {
    if (!uses || uses.startsWith('./')) return;
    expect(uses).toMatch(/^[^@\s]+@[0-9a-f]{40}$/);
    if (/^actions\/checkout@/i.test(uses)) expect(inputs?.['persist-credentials']).toBe(false);
}

function noSecrets(value: unknown) {
    expect(JSON.stringify(value)).not.toMatch(/\$\{\{[^}]*\bsecrets\b|"secrets"\s*:/i);
}

function checkWorkflow(file: string, source: string) {
    const { jobs, ...workflow } = load(source);
    expect(workflow.permissions).toEqual({});
    noSecrets(workflow);
    if (file === 'security.yml') {
        expect(workflow.on).toHaveProperty('pull_request');
        expect(jobs['security-gate'].steps?.some(step => step.run === 'npm run test:security')).toBe(true);
    }
    for (const [id, { steps, ...job }] of Object.entries(jobs)) {
        const guard = privileged.get(file + '/' + id);
        if (guard) expect(job.if).toBe(guard);
        if (guard === reviewedProduction) expect(job.environment).toBe(id);
        else expect(job.environment).toBeUndefined();
        expect(job.permissions).toBeTypeOf('object');
        for (const permission of Object.values(job.permissions)) expect(permission).toBe('read');
        checkAction(job);
        noSecrets(job);
        const login = steps?.findIndex(step => step.env?.GHCR_TOKEN) ?? -1;
        if (login >= 0) {
            expect(steps?.[login].run).not.toContain('GITHUB_ENV');
            expect(steps?.[login + 1].run).toMatch(/start-supabase-ci\.mjs|npx supabase start/);
            expect(steps?.[login + 2].run).toContain('docker logout ghcr.io');
        }
        for (const { env, ...step } of steps ?? []) {
            checkAction(step);
            noSecrets(step);
            const allowed = guard && step.run && !step.uses ? approvedSecrets.get(id + '/' + step.name) : undefined;
            const bindings = allowed?.map(name => '${{ secrets.' + name + ' }}') ?? [];
            noSecrets(Object.fromEntries(Object.entries(env ?? {}).filter(([, value]) => !bindings.includes(value))));
        }
    }
}

describe('GitHub Actions trust boundaries', () => {
    for (const file of readdirSync('.github/workflows').filter(name => /\.ya?ml$/i.test(name))) {
        it(file, () => checkWorkflow(file, readFileSync('.github/workflows/' + file, 'utf8')));
    }

    it.each([
        'steps: [{uses: actions/checkout@v4}]',
        'uses: owner/repo/.github/workflows/test.yml@main',
        'secrets: inherit',
        'environment: production-verification',
        'steps: [{run: test, env: {KEY: "${{ secrets.PRODUCTION_KEY }}"}}]',
        'steps: [{run: "echo ${{ SECRETS[inputs.key] }}"}]',
        'steps: [{uses: actions/checkout@' + 'a'.repeat(40) + '}]',
    ])('rejects unsafe PR job %s', field => {
        const yaml = 'on: pull_request\npermissions: {}\njobs:\n  test:\n    permissions: {}\n    ' + field;
        expect(() => checkWorkflow('pr.yml', yaml)).toThrow();
    });
});
