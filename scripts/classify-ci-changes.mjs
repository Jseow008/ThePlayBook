import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const full = (reason) => ({ runFull: true, runBrowser: true, runDatabase: true, runResponsive: true, reason });

const isDocumentation = (path) => ['README.md', 'LICENSE', 'AGENTS.md', 'CHANGELOG.md', 'CONTRIBUTING.md'].includes(path)
  || /^docs\/(?:[^/]+\/)*[^/]+\.md$/.test(path)
  || /^\.github\/(?:ISSUE_TEMPLATE\/[^/]+\.(?:md|yml|yaml)|PULL_REQUEST_TEMPLATE(?:\.md|\/[^/]+\.md))$/.test(path);

// Skip lists, not trigger lists: new or ambiguous executable paths retain all gates.
// CSS and passive media cannot alter the database contract. JS/HTML/SVG remain unknown.
const isPresentationAsset = (path) => /^(?:app|components|styles)\/.+\.css$/.test(path)
  || /^public\/.+\.(?:png|jpe?g|webp|gif|avif|ico|woff2?|ttf|otf)$/.test(path);

// These verification-only paths do not ship to the browser. Application/API helpers,
// migrations, shared fixtures, dependencies and CI configuration deliberately stay full.
const isDatabaseHarness = (path) => /^tests\/database\/.+\.test\.(?:ts|mjs)$/.test(path)
  || /^scripts\/check-(?:database|supabase)-[^/]+\.mjs$/.test(path);

// Limit this to ordinary Vitest files. Helpers, runtime fixtures, browser
// specs and any mixed change still need the disposable application stack.
const isUnitTest = (path) => /^tests\/(?:components|hooks|lib)\/(?:[\w.-]+\/)*[\w.-]+\.test\.tsx?$/.test(path);

// Only literal, reviewed paths may reach Playwright's file filters.
const landingRoutes = new Set([
  'app/api/landing/category-content/route.ts',
  'app/api/landing/podcasts/route.ts',
  'app/api/landing/summary/[id]/route.ts',
]);
const spec = name => 'tests/e2e/' + name + '.spec.ts';
const landingSpecs = ['home', 'analytics', 'library', 'responsive-public', 'responsive-surfaces-public'].map(spec);
const standaloneSpecs = new Set([...landingSpecs, ...['auth', 'search', 'reduced-motion', 'critical-journey',
  'notes-panel-opening', 'notes-timestamps'].map(spec)]);

export function classifyPaths(paths) {
  if (!paths.length) return full('No changed paths could be established.');
  const executable = paths.filter((path) => !isDocumentation(path));
  if (!executable.length) return {
    runFull: false, runBrowser: false, runDatabase: false, runResponsive: false,
    reason: 'Only allowlisted documentation or LICENSE changed.',
  };
  if (executable.every(isUnitTest)) return {
    runFull: true, runBrowser: false, runDatabase: false, runResponsive: false,
    reason: 'Only isolated unit tests changed. Run both test suites without the disposable app or SQL harness.',
  };
  if (executable.every(path => landingRoutes.has(path))) return {
    ...full('Only landing data endpoints changed. Run landing journeys across all six viewports.'),
    browserSpecs: landingSpecs,
  };
  if (executable.every(path => standaloneSpecs.has(path))) return {
    ...full('Only independent browser specifications changed. Run those journeys across all six viewports.'),
    browserSpecs: executable,
  };
  if (executable.every(isPresentationAsset)) return {
    runFull: true, runBrowser: true, runDatabase: false, runResponsive: true,
    reason: 'Only presentation assets changed; retain all viewports, skip database-specific suites.',
  };
  if (executable.every(isDatabaseHarness)) return {
    runFull: true, runBrowser: true, runDatabase: true, runResponsive: false,
    reason: 'Only database verification harnesses changed; retain database suites and desktop E2E.',
  };
  return full('Application, configuration, migration, mixed, or unclassified paths changed.');
}

export function classifyEvent(eventName, event, cwd = process.cwd()) {
  if (eventName !== 'pull_request') return full('Full scope selected. Only an identical, verified PR may supply browser evidence on main.');
  if (event?.pull_request?.draft === true) return {
    runFull: false, runBrowser: false, runDatabase: false, runResponsive: false,
    reason: 'Draft PR. Run route policy and secret scanning now. Reclassify the complete diff on ready_for_review.',
  };
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    let base = event.pull_request?.base?.sha;
    const head = event.pull_request?.head?.sha;
    const validSha = (sha) => typeof sha === 'string' && /^[a-f0-9]{40}$/i.test(sha) && !/^0+$/.test(sha);
    if (!validSha(base) || !validSha(head)) return full('Missing or invalid comparison commits.');
    git('cat-file', '-e', `${base}^{commit}`);
    git('cat-file', '-e', `${head}^{commit}`);
    base = git('merge-base', base, head);
    // Disable rename detection so both the removed and added paths are classified.
    const names = execFileSync('git', ['diff', '--name-only', '-z', '--no-renames', base, head], {
      cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    }).split('\0').filter(Boolean);
    const scope = classifyPaths(names);
    if (scope.browserSpecs) {
      // Never turn a deletion, rename or type change into a partial test run.
      const changed = git('diff', '--name-only', '--no-renames', '--diff-filter=DT', base, head);
      if (changed) return full('A browser input was removed or changed type.');
    }
    return scope;
  } catch {
    return full('Comparison history is unavailable; full verification is required.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let result;
  try {
    result = classifyEvent(process.env.GITHUB_EVENT_NAME, JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')));
  } catch {
    result = full('Event data is unavailable; full verification is required.');
  }
  console.log(result.reason);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `run_full=${result.runFull}\nrun_browser=${result.runBrowser}\nrun_database=${result.runDatabase}\nrun_responsive=${result.runResponsive}\n`);
  if (result.browserSpecs && process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, 'browser_specs=' + result.browserSpecs.join(' ') + '\n');
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `### Verification scope\n\n${result.reason}\n\nApplication checks: **${result.runFull ? 'required' : 'not applicable'}**.\nBuild and browser checks: **${result.runBrowser ? 'required' : 'not applicable'}**.\nDatabase suites: **${result.runDatabase ? 'required' : 'not applicable'}**.\nAll viewports: **${result.runResponsive ? 'required' : 'not applicable'}**.\n`);
}
