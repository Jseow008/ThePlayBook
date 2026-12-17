import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Route } from "@playwright/test";
import {
  guardSmokeBrowserRoute,
  parseSmokeOrigin,
  parseSmokeReadPath,
  PRODUCTION_SMOKE_ORIGIN,
  resolveSmokeMode,
  validateGitHubSmokeInputs,
} from "../../scripts/production-smoke-policy.cjs";

const readPath = "/read/fixture-id/public-title";

describe("production smoke target policy", () => {
  it("canonicalizes the permitted GitHub target without granting CLI preview approval to dispatch", () => {
    expect(validateGitHubSmokeInputs(PRODUCTION_SMOKE_ORIGIN, readPath)).toEqual({
      origin: PRODUCTION_SMOKE_ORIGIN, readPath,
    });
    expect(validateGitHubSmokeInputs(`${PRODUCTION_SMOKE_ORIGIN}/`, readPath).origin)
      .toBe(PRODUCTION_SMOKE_ORIGIN);
    expect(parseSmokeOrigin("https://deployment.invalid/")).toBe("https://deployment.invalid");
    expect(() => validateGitHubSmokeInputs("https://deployment.invalid", readPath))
      .toThrow("GitHub production smoke accepts only");
  });

  it("enforces the same GitHub destination in the operator CLI before requiring credentials", () => {
    const result = spawnSync(process.execPath, [
      "scripts/verify-production.mjs", "--base-url", "https://preview.invalid",
    ], { encoding: "utf8", env: { NODE_ENV: "test", GITHUB_ACTIONS: "true" } });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("requires the approved origin");
  });

  it("stops operator verification when migration parity fails, before SQL or browser work", () => {
    const dir = mkdtempSync(join(tmpdir(), "netflux-operator-"));
    try {
      writeFileSync(join(dir, "npm"), [
        "#!/bin/sh",
        'echo "$*"',
        'if [ "$*" = "run check:migration-versions -- --remote" ]; then exit 42; fi',
      ].join("\n"), { mode: 0o700 });
      const result = spawnSync(process.execPath, ["scripts/verify-production.mjs", "--skip-browser"], {
        encoding: "utf8",
        env: { NODE_ENV: "test", PATH: dir, SUPABASE_ACCESS_TOKEN: "fixture", SUPABASE_PROJECT_REF: "fixture", SUPABASE_DB_URL: "fixture" },
      });
      expect(result.status).toBe(42);
      expect(result.stdout).toContain("run check:migration-versions -- --remote");
      expect(result.stdout).not.toContain("run security:supabase-advisors");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    "", "http://www.netflux.blog", "https://netflux.blog", "https://www.netflux.blog:8443",
    "https://www.netflux.blog/browse", "https://www.netflux.blog?view=public", "https://www.netflux.blog#about",
  ])("refuses a noncanonical GitHub target: %s", (origin) => {
    expect(() => validateGitHubSmokeInputs(origin, readPath)).toThrow();
  });

  it("accepts only a literal public read or preview pathname", () => {
    expect(parseSmokeReadPath(readPath)).toBe(readPath);
    expect(parseSmokeReadPath("/preview/fixture-id")).toBe("/preview/fixture-id");
    for (const path of [undefined, "", "/browse", "/read/fixture-id?view=test", "/preview/fixture-id#about"])
      expect(() => parseSmokeReadPath(path)).toThrow("SMOKE_READ_PATH");
  });

  it("preflights workflow environment data without exposing rejected values or emitting an output", () => {
    const dir = mkdtempSync(join(tmpdir(), "netflux-smoke-policy-"));
    try {
      const outputFile = join(dir, "output");
      const run = (origin: string, path: string) => spawnSync(process.execPath, ["scripts/production-smoke-policy.cjs"], {
        encoding: "utf8",
        env: { NODE_ENV: "test", GITHUB_OUTPUT: outputFile, REQUESTED_PRODUCTION_ORIGIN: origin, SMOKE_READ_PATH: path },
      });
      const unapproved = "https://unapproved.invalid";
      const rejected = run(unapproved, readPath);
      expect(rejected.status).toBe(1);
      expect(rejected.stderr).not.toContain(unapproved);
      expect(existsSync(outputFile)).toBe(false);
      expect(run(PRODUCTION_SMOKE_ORIGIN, "/browse").status).toBe(1);
      expect(existsSync(outputFile)).toBe(false);
      expect(run(`${PRODUCTION_SMOKE_ORIGIN}/`, readPath).status).toBe(0);
      expect(readFileSync(outputFile, "utf8"))
        .toBe(`origin=${PRODUCTION_SMOKE_ORIGIN}\nread_path=${readPath}\n`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("explicit disposable loopback rehearsal", () => {
  const local = {
    liveOrigin: undefined, localRehearsal: "1", githubActions: undefined,
    baseUrl: "http://127.0.0.1:4310",
  };

  it("only accepts numeric loopback HTTP in explicitly opted-in local runs", () => {
    expect(resolveSmokeMode(local)).toEqual({ origin: local.baseUrl, mode: "loopback" });
    expect(resolveSmokeMode({ ...local, baseUrl: "http://[::1]:4310" }).mode).toBe("loopback");
    expect(resolveSmokeMode({ ...local, localRehearsal: undefined }).mode).toBe("public");
    for (const baseUrl of ["http://localhost:4310", "http://127.0.0.1", "http://example.invalid:4310", PRODUCTION_SMOKE_ORIGIN])
      expect(() => resolveSmokeMode({ ...local, baseUrl })).toThrow("explicit HTTP loopback");
  });

  it("does not permit local rehearsal in GitHub or when a live origin is supplied", () => {
    expect(() => resolveSmokeMode({ ...local, githubActions: "true" })).toThrow("unavailable in live or GitHub");
    expect(() => resolveSmokeMode({ ...local, liveOrigin: PRODUCTION_SMOKE_ORIGIN })).toThrow("unavailable in live or GitHub");
    const hosted = {
      ...local, localRehearsal: undefined, githubActions: "true",
      baseUrl: PRODUCTION_SMOKE_ORIGIN, liveOrigin: PRODUCTION_SMOKE_ORIGIN,
    };
    expect(resolveSmokeMode(hosted)).toEqual({ origin: PRODUCTION_SMOKE_ORIGIN, mode: "live" });
    expect(() => resolveSmokeMode({ ...hosted, baseUrl: local.baseUrl })).toThrow("must match");
    expect(() => resolveSmokeMode({
      ...hosted, baseUrl: "https://preview.invalid", liveOrigin: "https://preview.invalid",
    })).toThrow("approved origin");
  });
});

describe("authenticated browser request policy (mock transport)", () => {
  function mockRoute(url: string, status: number) {
    const response = { status: () => status, dispose: vi.fn(async () => {}) };
    const route = {
      request: () => ({ url: () => url }),
      fetch: vi.fn(async () => response),
      abort: vi.fn(async () => {}),
      fulfill: vi.fn(async () => {}),
    };
    return { route, response, run: () => guardSmokeBrowserRoute(route as unknown as Route, PRODUCTION_SMOKE_ORIGIN) };
  }

  it("aborts a request outside the approved origin before any fetch", async () => {
    const { run, route } = mockRoute("https://other.invalid/admin", 200);
    await run();
    expect(route.abort).toHaveBeenCalledOnce();
    expect(route.fetch).not.toHaveBeenCalled();
  });

  it.each([301, 302, 303, 307, 308])("never hands HTTP %s to the browser to follow", async (status) => {
    const { run, route, response } = mockRoute(`${PRODUCTION_SMOKE_ORIGIN}/admin`, status);
    await run();
    expect(route.fetch).toHaveBeenCalledExactlyOnceWith({ maxRedirects: 0 });
    expect(route.abort).toHaveBeenCalledOnce();
    expect(route.fulfill).not.toHaveBeenCalled();
    expect(response.dispose).toHaveBeenCalledOnce();
  });

  it("returns a direct response on the approved origin", async () => {
    const { run, route, response } = mockRoute(`${PRODUCTION_SMOKE_ORIGIN}/admin`, 200);
    await run();
    expect(route.fetch).toHaveBeenCalledExactlyOnceWith({ maxRedirects: 0 });
    expect(route.fulfill).toHaveBeenCalledExactlyOnceWith({ response });
    expect(route.abort).not.toHaveBeenCalled();
    expect(response.dispose).toHaveBeenCalledOnce();
  });
});
