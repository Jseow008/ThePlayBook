import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("security gate CI configuration", () => {
    const packageJson = JSON.parse(
        readFileSync(join(process.cwd(), "package.json"), "utf8"),
    ) as { scripts?: Record<string, string> };
    const workflow = readFileSync(
        join(process.cwd(), ".github/workflows/security.yml"),
        "utf8",
    );
    const gitleaksConfig = readFileSync(
        join(process.cwd(), ".gitleaks.toml"),
        "utf8",
    );
    const sqlRunner = readFileSync(
        join(process.cwd(), "scripts/run-supabase-sql-check.mjs"),
        "utf8",
    );
    const advisorScript = readFileSync(
        join(process.cwd(), "scripts/check-supabase-security-advisors.mjs"),
        "utf8",
    );
    const advisorAllowlist = readFileSync(
        join(process.cwd(), "scripts/supabase-security-advisor-allowlist.json"),
        "utf8",
    );
    const emailRpcMigration = readFileSync(
        join(process.cwd(), "supabase/migrations/20260722124111_restrict_public_email_rpcs.sql"),
        "utf8",
    );
    const emailRpcWrapper = readFileSync(
        join(process.cwd(), "lib/server/email-subscription-rpcs.ts"),
        "utf8",
    );
    const emailRouteSources = [
        "app/api/email-subscriptions/route.ts",
        "app/api/email-subscriptions/unsubscribe/route.ts",
        "app/api/notification-preferences/request-published/unsubscribe/route.ts",
    ].map((path) => readFileSync(join(process.cwd(), path), "utf8"));

    it("adds explicit npm security scripts", () => {
        expect(packageJson.scripts?.["security:audit"]).toBe(
            "node scripts/security-audit.mjs",
        );
        expect(packageJson.scripts?.["security:supabase-advisors"]).toBe(
            "node scripts/check-supabase-security-advisors.mjs",
        );
        expect(packageJson.scripts?.["security:admin-rpc-acls"]).toBe(
            "node scripts/check-supabase-admin-rpc-acls.mjs",
        );
        expect(packageJson.scripts?.["verify:production"]).toBe(
            "node scripts/verify-production.mjs",
        );
        expect(packageJson.scripts?.["test:security"]).toBe(
            "vitest run tests/proxy.test.ts tests/security/ tests/api/health.test.ts tests/api/activity-log.test.ts tests/api/admin-*.test.ts",
        );
    });

    it("runs PR SQL drift checks against local Supabase, not production", () => {
        expect(workflow).toContain("SUPABASE_LOCAL: \"1\"");
        expect(workflow).toContain("node scripts/start-supabase-ci.mjs");
        expect(workflow).toContain("npx supabase db reset");
        expect(workflow).toContain("npm run security:function-acls");
        expect(workflow).toContain("npm run security:admin-rpc-acls");
        expect(workflow).toContain("npm run security:embedding-table-reads");
        expect(workflow).toContain("npm run security:storage-bucket-listing");
        expect(workflow).toContain("npm run security:analytics-rls");
        expect(sqlRunner).toContain("process.env.SUPABASE_LOCAL");
        expect(sqlRunner).toContain('args.push("--local")');
        expect(sqlRunner).toContain('args.push("--linked")');
    });

    it("runs dependency, secret, env, and route authorization gates", () => {
        expect(workflow).toMatch(/uses: gitleaks\/gitleaks-action@[0-9a-f]{40}/);
        expect(workflow).toContain("npm run security:audit");
        expect(workflow).toContain("npm run validate:launch-env");
        expect(workflow).toContain("npm run test:security");
        expect(workflow).toContain("fetch-depth: 0");
    });

    it("validates public smoke before separate database and authenticated jobs", () => {
        const [publicJob, database, browser] = workflow.split(/\n  (?:production-public|production-database|production-verification|supabase-advisor-audit):\n/).slice(1);
        for (const job of [publicJob, database, browser]) {
            expect(job).toContain("github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && github.ref_protected");
            expect(job).toContain("persist-credentials: false");
            expect(job).not.toMatch(/run:[^\n]*inputs\./);
        }
        expect(publicJob).not.toMatch(/secrets\.|environment:/);
        expect(publicJob).toContain("REQUESTED_PRODUCTION_ORIGIN: ${{ inputs.base_url }}");
        expect(publicJob).toContain("SMOKE_READ_PATH: ${{ vars.SMOKE_READ_PATH }}");
        const validation = publicJob.indexOf("run: node scripts/production-smoke-policy.cjs");
        expect(validation).toBeGreaterThan(0);
        expect(publicJob.indexOf("run: npm ci")).toBeGreaterThan(validation);
        expect(publicJob).toContain("PLAYWRIGHT_BASE_URL: ${{ steps.production-target.outputs.origin }}");
        expect(publicJob).toContain("SMOKE_READ_PATH: ${{ steps.production-target.outputs.read_path }}");
        expect(publicJob).toContain("--grep-invert @authenticated");

        expect(database).toContain("needs: production-public");
        expect(database).toContain("environment: production-database");
        expect(database).toContain("check:migration-versions -- --remote");
        expect(database).toContain("security:admin-rpc-acls");
        expect(database).toContain("security:supabase-advisors");
        expect(database.match(/secrets\.\w+/g)).toEqual([
            "secrets.PRODUCTION_VERIFY_SUPABASE_DB_URL",
            "secrets.PRODUCTION_VERIFY_SUPABASE_ACCESS_TOKEN",
            "secrets.PRODUCTION_VERIFY_SUPABASE_PROJECT_REF",
        ]);
        expect(browser).toContain("needs: [production-public, production-database]");
        expect(browser).toContain("environment: production-verification");
        expect(browser).toContain("PLAYWRIGHT_BASE_URL: ${{ needs.production-public.outputs.origin }}");
        expect(browser).toContain("PRODUCTION_SMOKE_BASE_URL: ${{ needs.production-public.outputs.origin }}");
        expect(browser).toContain("SMOKE_READ_PATH: ${{ needs.production-public.outputs.read_path }}");
        expect(browser).toContain("--grep @authenticated");
        expect(browser.match(/secrets\.\w+/g)).toEqual([
            "secrets.PRODUCTION_SMOKE_HEALTH_CHECK_SECRET",
            "secrets.PRODUCTION_SMOKE_ADMIN_EMAIL",
            "secrets.PRODUCTION_SMOKE_ADMIN_PASSWORD",
        ]);
    });

    it("keeps generated cache exclusions narrow for secret scanning", () => {
        expect(gitleaksConfig).toContain(".npm-cache-temp");
        expect(gitleaksConfig).toContain("test-results");
        expect(gitleaksConfig).toContain("playwright-report");
        expect(gitleaksConfig).toContain(".next");
        expect(gitleaksConfig).toContain("node_modules");
        expect(gitleaksConfig).not.toContain("scripts/.*");
        expect(gitleaksConfig).not.toContain("docs/.*");
    });

    it("treats Supabase advisors as scheduled/manual audit with exact allowlists", () => {
        const advisorJob = workflow.split("  supabase-advisor-audit:\n")[1]
            .split("  dependency-posture-audit:\n")[0];
        expect(advisorJob).toContain("github.event_name == 'schedule' || (github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && github.ref_protected)");
        expect(advisorJob).toContain("npm run security:supabase-advisors");
        expect(advisorScript).toContain("https://api.supabase.com/v1/projects/");
        expect(advisorScript).toContain("SUPABASE_ACCESS_TOKEN");
        expect(advisorScript).toContain("SUPABASE_PROJECT_REF");
        expect(advisorScript).toContain('level === "ERROR" || level === "WARN"');
        expect(advisorAllowlist).not.toContain("subscribe_email_subscription");
        expect(advisorAllowlist).not.toContain("unsubscribe_email_subscription_by_token");
        expect(advisorAllowlist).not.toContain("unsubscribe_request_published_notifications_by_token");
        expect(advisorAllowlist).not.toContain("auth_leaked_password_protection");
    });

    it("keeps public email RPCs behind server-side rate limits and telemetry", () => {
        expect(emailRpcMigration).toContain("FROM PUBLIC, anon, authenticated");
        expect(emailRpcMigration.match(/TO service_role/g)).toHaveLength(3);
        expect(emailRpcWrapper).toContain('import { getAdminClient } from "@/lib/supabase/admin"');
        expect(emailRpcWrapper).toContain('getAdminClient().rpc("subscribe_email_subscription"');
        expect(emailRpcWrapper).toContain('getAdminClient().rpc("unsubscribe_email_subscription_by_token"');
        expect(emailRpcWrapper).toContain('"unsubscribe_request_published_notifications_by_token"');

        for (const routeSource of emailRouteSources) {
            expect(routeSource).toContain("@/lib/server/email-subscription-rpcs");
            expect(routeSource).not.toContain("@/lib/supabase/public-server");
            expect(routeSource).not.toContain("@/lib/supabase/admin");
        }
    });
});
