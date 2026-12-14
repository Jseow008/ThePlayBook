// This policy is shared by the Node CLI and the CommonJS Playwright runner.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { appendFileSync } = require("node:fs");

const PRODUCTION_SMOKE_ORIGIN = "https://www.netflux.blog";
const SMOKE_CREDENTIALS = [
  "HEALTH_CHECK_SECRET",
  "SMOKE_ADMIN_EMAIL",
  "SMOKE_ADMIN_PASSWORD",
];

// The approved operator CLI can name an exact HTTPS deployment. A dispatch
// does not authorize a new destination: its choice is fixed in reviewed code.
function parseSmokeOrigin(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Production smoke requires an exact HTTPS origin.");
  }
  if (url.protocol !== "https:" || (value !== url.origin && value !== `${url.origin}/`)) {
    throw new Error("Production smoke requires an exact HTTPS origin.");
  }
  return url.origin;
}

function parseSmokeReadPath(value) {
  if (typeof value !== "string" || !/^\/(?:preview\/[\w-]+|read\/[\w-]+(?:\/[\w-]+)?)$/.test(value) || value !== value.trim()) {
    throw new Error("SMOKE_READ_PATH must be a public /read/... or /preview/... path without a query or fragment.");
  }
  return value;
}

function validateGitHubSmokeInputs(requestedOrigin, readPath) {
  if (parseSmokeOrigin(requestedOrigin) !== PRODUCTION_SMOKE_ORIGIN) {
    throw new Error(`GitHub production smoke accepts only ${PRODUCTION_SMOKE_ORIGIN}.`);
  }
  return { origin: PRODUCTION_SMOKE_ORIGIN, readPath: parseSmokeReadPath(readPath) };
}

function resolveSmokeMode({ liveOrigin, localRehearsal, githubActions, baseUrl }) {
  if (localRehearsal === "1") {
    if (liveOrigin !== undefined || githubActions === "true") {
      throw new Error("The loopback-only smoke rehearsal is unavailable in live or GitHub runs.");
    }
    let url;
    try {
      url = new URL(baseUrl);
    } catch {
      throw new Error("Local smoke requires an explicit HTTP loopback origin and port.");
    }
    if (url.protocol !== "http:" || !["127.0.0.1", "[::1]"].includes(url.hostname)
        || !url.port || baseUrl !== url.origin) {
      throw new Error("Local smoke requires an explicit HTTP loopback origin and port.");
    }
    return { origin: url.origin, mode: "loopback" };
  }
  if (liveOrigin === undefined) return { origin: undefined, mode: "public" };
  const origin = parseSmokeOrigin(liveOrigin);
  if (githubActions === "true" && origin !== PRODUCTION_SMOKE_ORIGIN) {
    throw new Error("GitHub production smoke requires the approved origin.");
  }
  if (origin !== baseUrl) {
    throw new Error("Playwright's base URL must match the validated production smoke origin.");
  }
  return { origin, mode: "live" };
}

function isSmokeRequestOrigin(value, origin) {
  const url = new URL(value);
  return (url.protocol === "https:" || url.protocol === "http:")
      && url.origin === origin && !url.username && !url.password;
}

function isSmokeRedirect(status) {
  return status >= 300 && status < 400;
}

// Playwright's route handler is not reinvoked for a redirected URL. Do not
// let the browser process a redirect from a request that could carry cookies.
/** @param {import("@playwright/test").Route} route @param {string} origin */
async function guardSmokeBrowserRoute(route, origin) {
  if (!isSmokeRequestOrigin(route.request().url(), origin)) {
    await route.abort();
    return;
  }

  const response = await route.fetch({ maxRedirects: 0 }).catch(() => null);
  if (!response) {
    await route.abort();
    return;
  }
  try {
    if (isSmokeRedirect(response.status())) {
      await route.abort();
    } else {
      await route.fulfill({ response });
    }
  } finally {
    await response.dispose();
  }
}

exports.PRODUCTION_SMOKE_ORIGIN = PRODUCTION_SMOKE_ORIGIN;
exports.SMOKE_CREDENTIALS = SMOKE_CREDENTIALS;
exports.parseSmokeOrigin = parseSmokeOrigin;
exports.parseSmokeReadPath = parseSmokeReadPath;
exports.validateGitHubSmokeInputs = validateGitHubSmokeInputs;
exports.resolveSmokeMode = resolveSmokeMode;
exports.guardSmokeBrowserRoute = guardSmokeBrowserRoute;

if (require.main === module) {
  try {
    const { origin, readPath } = validateGitHubSmokeInputs(
      process.env.REQUESTED_PRODUCTION_ORIGIN,
      process.env.SMOKE_READ_PATH,
    );
    // Only the origin constant and a strictly validated path reach step output.
    appendFileSync(process.env.GITHUB_OUTPUT, `origin=${origin}\nread_path=${readPath}\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
