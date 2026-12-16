import { expect, test } from "@playwright/test";

import {
  guardSmokeBrowserRoute,
  resolveSmokeMode,
  parseSmokeReadPath,
  SMOKE_CREDENTIALS,
} from "../../scripts/production-smoke-policy.cjs";

const readPath = process.env.SMOKE_READ_PATH;

function smokeMode(baseURL: string | undefined) {
  return resolveSmokeMode({
    liveOrigin: process.env.PRODUCTION_SMOKE_BASE_URL,
    localRehearsal: process.env.PRODUCTION_SMOKE_LOCAL,
    githubActions: process.env.GITHUB_ACTIONS,
    baseUrl: baseURL,
  });
}

// Traces and screenshots can include credentials or session cookies. Blocking
// service workers makes network interception effective in the admin context.
test.use({ trace: "off", screenshot: "off", video: "off", serviceWorkers: "block" });

test.describe("Production smoke checks", () => {
  test.beforeAll(({ baseURL }) => {
    if (smokeMode(baseURL).mode === "public") return;
    parseSmokeReadPath(readPath);
    const missing = SMOKE_CREDENTIALS.filter((name) => !process.env[name]?.trim());
    if (missing.length) throw new Error(`Missing production smoke credentials: ${missing.join(", ")}.`);
  });

  test("login page renders", async ({ page }) => {
    await page.goto("/login");

    await expect(
      page
        .getByRole("button", { name: /continue with google/i })
        .or(page.locator('button:has-text("Google")')),
    ).toBeVisible();
  });

  test("auth callback rejects missing auth code", async ({ page }) => {
    await page.goto("/auth/callback");

    await expect(page).toHaveURL(/\/login\?error=AuthCodeError/);
  });

  test("public browse page renders", async ({ page }) => {
    const response = await page.goto("/browse");

    expect(response?.ok()).toBe(true);
    await expect(
      page.getByRole("main").or(page.locator("body")).first(),
    ).toBeVisible();
  });

  test("public read page renders", async ({ page, baseURL }) => {
    test.skip(
      !readPath,
      "Set SMOKE_READ_PATH to a known public read or preview path.",
    );

    const normalizedPath = smokeMode(baseURL).mode === "public"
      ? `/${readPath!.trim().replace(/^\/+/, "")}`
      : parseSmokeReadPath(readPath);
    const response = await page.goto(normalizedPath);

    expect(response?.ok()).toBe(true);
    // The loading shell can stream with HTTP 200 even when the content query fails.
    if (normalizedPath.startsWith("/preview/")) {
      const preview = page.getByTestId("content-preview");
      await expect(preview.getByRole("heading", { level: 1, name: /\S/ })).toBeVisible({ timeout: 15_000 });
      await expect(preview.locator('a[href^="/read/"]:visible').first()).toBeVisible();
    } else {
      await expect(page.getByRole("progressbar", { name: "Reading progress", exact: true })).toBeVisible({ timeout: 15_000 });
      await expect(page.locator("[data-reader-segment-id] button[aria-expanded]").first()).toBeVisible();
    }
  });

  test("admin access is denied without a session", async ({ page, baseURL }) => {
    const response = await page.goto("/admin");
    const status = response?.status() ?? 0;
    const currentUrl = new URL(page.url());

    expect(currentUrl.origin).toBe(new URL(baseURL!).origin);
    const deniedAtPlatform = [401, 403, 404].includes(status);
    const redirectedToLogin = ["/admin-login", "/login"].includes(currentUrl.pathname);

    expect(deniedAtPlatform || redirectedToLogin).toBe(true);
    await expect(page.getByRole("heading", { name: "Admin Dashboard", exact: true })).toHaveCount(0);
  });

  test("admin access is allowed for an admin session", { tag: "@authenticated" }, async ({ page, baseURL }) => {
    const { origin, mode } = smokeMode(baseURL);
    test.skip(!origin, "Use the explicit live or synthetic loopback smoke entry point for admin sign-in.");
    await page.context().route("**/*", (route) => guardSmokeBrowserRoute(route, origin!));

    await page.goto(`${origin}/admin-login`);
    await expect(page).toHaveURL(`${origin}/admin-login`);
    const emailInput = page.getByPlaceholder("Email address");
    const passwordInput = page.getByPlaceholder("Password");
    const submit = page.getByRole("button", { name: /sign in/i });
    await expect(emailInput).toBeVisible();
    await expect(passwordInput).toBeVisible();
    await expect(submit).toBeVisible();

    if (mode === "loopback") {
      // Exercise actual form submission only with the disposable local fixture.
      await emailInput.fill(process.env.SMOKE_ADMIN_EMAIL!.trim());
      await passwordInput.fill(process.env.SMOKE_ADMIN_PASSWORD!);
      await submit.click();
    } else {
      // Do not put live credentials in the DOM or follow a login POST redirect.
      // page.request talks to the same API as the form and shares its cookie jar.
      const loginStatus = await page.request.post(`${origin}/api/admin-login`, {
        data: {
          email: process.env.SMOKE_ADMIN_EMAIL?.trim(),
          password: process.env.SMOKE_ADMIN_PASSWORD,
        },
        maxRedirects: 0,
      }).then((response) => response.status(), () => null);
      expect(loginStatus, "Admin login must return HTTP 200 without redirecting").toBe(200);
      await page.goto(`${origin}/admin`);
    }
    await expect(page).toHaveURL(`${origin}/admin`);
    await expect(page.getByRole("heading", { name: "Admin Dashboard", exact: true })).toBeVisible();
  });

  test("health endpoint exposes shallow and authorized detailed status", { tag: "@authenticated" }, async ({
    request, baseURL,
  }) => {
    const { origin } = smokeMode(baseURL);
    test.skip(!origin, "Use the explicit live or synthetic loopback smoke entry point for detailed health.");
    const healthUrl = `${origin}/api/health`;

    const shallow = await request.get(healthUrl, { maxRedirects: 0 });
    expect(shallow.ok()).toBe(true);
    await expect(await shallow.json()).toEqual(
      expect.objectContaining({ status: "ok" }),
    );

    const detailed = await request.get(healthUrl, {
      headers: {
        "x-health-check-secret": process.env.HEALTH_CHECK_SECRET!.trim(),
      },
      maxRedirects: 0,
    }).catch(() => null);
    expect(detailed?.status(), "Detailed health must return HTTP 200 without redirecting").toBe(200);
    const details = await detailed?.json().catch(() => null);
    expect(
      details?.status === "ok" && details?.database === "reachable" && Boolean(details?.readiness),
      "The authenticated response must include database readiness, not only shallow status",
    ).toBe(true);
  });
});
