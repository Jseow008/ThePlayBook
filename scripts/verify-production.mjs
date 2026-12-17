import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";
import { parseSmokeOrigin, parseSmokeReadPath, PRODUCTION_SMOKE_ORIGIN, SMOKE_CREDENTIALS } from "./production-smoke-policy.cjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

function printUsage() {
  console.log(`Usage: npm run verify:production -- --base-url <url> [--env-file <path>] [--skip-browser]

Runs the production readiness checklist:
  - production dependency audit
  - launch environment validation
  - Supabase migration parity, advisor and SQL security checks
  - lint, typecheck, unit/security tests, build
  - browser smoke tests against an explicitly approved deployment HTTPS origin

Browser smoke tests require HEALTH_CHECK_SECRET, SMOKE_ADMIN_EMAIL,
SMOKE_ADMIN_PASSWORD, and SMOKE_READ_PATH unless --skip-browser is set.`);
}

function parseArgs(argv) {
  const args = {
    baseUrl: "",
    envFile: "",
    skipBrowser: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    }

    if (arg === "--skip-browser") {
      args.skipBrowser = true;
      continue;
    }

    if (arg === "--base-url") {
      args.baseUrl = argv[index + 1] ?? "";
      index += 1;
      continue;
    }

    if (arg.startsWith("--base-url=")) {
      args.baseUrl = arg.slice("--base-url=".length);
      continue;
    }

    if (arg === "--env-file") {
      args.envFile = argv[index + 1] ?? "";
      index += 1;
      continue;
    }

    if (arg.startsWith("--env-file=")) {
      args.envFile = arg.slice("--env-file=".length);
      continue;
    }

    console.error(`Unknown argument: ${arg}`);
    printUsage();
    process.exit(1);
  }

  return args;
}

function requireEnv(names, context) {
  const missing = names.filter((name) => !process.env[name]?.trim());

  if (missing.length > 0) {
    console.error(
      `${context} is missing required environment variables: ${missing.join(", ")}`,
    );
    process.exit(1);
  }
}

function npmBin() {
  return process.platform === "win32" ? "npm.cmd" : "npm";
}

function npxBin() {
  return process.platform === "win32" ? "npx.cmd" : "npx";
}

function pickEnv(names) {
  return Object.fromEntries(names.map((name) => [name, process.env[name]]));
}

function runStep(name, command, args, env = nonBrowserEnv) {
  console.log(`\n==> ${name}`);

  const result = spawnSync(command, args, {
    cwd: root,
    env,
    stdio: "inherit",
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const args = parseArgs(process.argv.slice(2));
let smokeOrigin;
if (!args.skipBrowser) {
  try {
    smokeOrigin = parseSmokeOrigin(args.baseUrl);
    if (process.env.GITHUB_ACTIONS === "true" && smokeOrigin !== PRODUCTION_SMOKE_ORIGIN) {
      throw new Error("GitHub production smoke requires the approved origin.");
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

if (args.envFile) {
  const envPath = resolve(root, args.envFile);

  if (!existsSync(envPath)) {
    console.error(`Environment file not found: ${envPath}`);
    process.exit(1);
  }

  const result = loadDotenv({ path: envPath, override: false });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
}

let smokeReadPath;
if (!args.skipBrowser) {
  requireEnv([...SMOKE_CREDENTIALS, "SMOKE_READ_PATH"], "Production browser smoke verification");
  try {
    smokeReadPath = parseSmokeReadPath(process.env.SMOKE_READ_PATH);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

requireEnv(
  ["SUPABASE_ACCESS_TOKEN", "SUPABASE_PROJECT_REF"],
  "Supabase advisor verification",
);
requireEnv(["SUPABASE_DB_URL"], "Production Supabase SQL verification");

const nonBrowserEnv = { ...process.env };
for (const name of [...SMOKE_CREDENTIALS, "SMOKE_READ_PATH", "PRODUCTION_SMOKE_BASE_URL", "PRODUCTION_SMOKE_LOCAL", "PLAYWRIGHT_BASE_URL"]) {
  delete nonBrowserEnv[name];
}

const npm = npmBin();
const npx = npxBin();
const launchEnvArgs = args.envFile
  ? ["run", "validate:launch-env", "--", "--env-file", args.envFile]
  : ["run", "validate:launch-env"];

runStep("Production dependency audit", npm, ["run", "security:audit"]);
runStep("Launch environment validation", npm, launchEnvArgs, {
  ...nonBrowserEnv,
  HEALTH_CHECK_SECRET: process.env.HEALTH_CHECK_SECRET,
});
runStep("Production migration parity", npm, ["run", "check:migration-versions", "--", "--remote"]);
runStep("Supabase security advisors", npm, [
  "run",
  "security:supabase-advisors",
]);
runStep("Admin RPC ACL SQL check", npm, ["run", "security:admin-rpc-acls"]);
runStep("SECURITY DEFINER ACL SQL check", npm, [
  "run",
  "security:function-acls",
]);
runStep("Embedding table read SQL check", npm, [
  "run",
  "security:embedding-table-reads",
]);
runStep("Storage bucket listing SQL check", npm, [
  "run",
  "security:storage-bucket-listing",
]);
runStep("Analytics RLS SQL check", npm, ["run", "security:analytics-rls"]);
runStep("Lint", npm, ["run", "lint"]);
runStep("Typecheck", npm, ["run", "typecheck"]);
runStep("Tests", npm, ["run", "test"]);
runStep("Build", npm, ["run", "build"]);

if (!args.skipBrowser) {
  runStep(
    "Production browser smoke tests",
    npx,
    [
      "playwright",
      "test",
      "tests/e2e/production-smoke.spec.ts",
      "--project=desktop-chromium",
      "--reporter=line",
    ],
    {
      // Preserve only the runner essentials, not production DB/API keys loaded
      // for the other checks from the shell or --env-file.
      ...pickEnv(["PATH", "PATHEXT", "HOME", "USERPROFILE", "SystemRoot", "COMSPEC", "WINDIR",
        "TMPDIR", "TEMP", "TMP", "CI", "GITHUB_ACTIONS", "LANG", "LC_ALL", "PLAYWRIGHT_BROWSERS_PATH"]),
      ...pickEnv(SMOKE_CREDENTIALS),
      SMOKE_READ_PATH: smokeReadPath,
      PLAYWRIGHT_BASE_URL: smokeOrigin,
      PRODUCTION_SMOKE_BASE_URL: smokeOrigin,
    },
  );
}

console.log("\nProduction verification completed successfully.");
