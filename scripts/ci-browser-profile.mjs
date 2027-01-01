import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

// Keep only test identifiers, outcomes and durations. Never publish cookies,
// snapshots, stdout or arbitrary runtime exception/annotation text here.
export function skipReason(test) {
  const note = test.annotations.find(a => a.type === 'skip' || a.type === 'fixme')?.description ?? '';
  for (const [pattern, label] of [
    [/RESPONSIVE_AUTH_EMAIL/, 'Signed-in account required'],
    [/E2E_ADMIN_ALLOW_MUTATIONS/, 'Admin writes disabled'],
    [/CONTENT_CONTINUITY_DATABASE_URL/, 'Disposable continuity database required'],
    [/authenticated citation fixture/, 'Citation fixture or project restriction'],
    [/explicit live or synthetic loopback/, 'Explicit protected smoke only'],
    [/SMOKE_READ_PATH|RESPONSIVE_READ_PATH|RESPONSIVE_PREVIEW_PATH/, 'Public route fixture missing'],
    [/two sections/, 'Second section missing'],
    [/Touch gesture probe|bottom navigation|tablet-portrait project|Landscape keyboard regression|Only for the disposable local desktop and mobile suite/, 'Viewport or engine restriction'],
    [/data set|feed cards|takeaways opener/i, 'Content fixture missing'],
    [/disposable local Supabase credentials/, 'Local Supabase credentials missing'],
  ]) if (pattern.test(note)) return label;
  return 'Other or no skip annotation';
}

export function profile(tests) {
  return tests.map(test => {
    const outcome = test.outcome();
    const attemptsMs = test.results.map(result => result.duration);
    return {
      file: basename(test.location.file), line: test.location.line, title: test.title,
      project: test.parent.project()?.name ?? 'default', outcome, attemptsMs,
      totalMs: attemptsMs.reduce((sum, duration) => sum + duration, 0),
      ...(outcome === 'skipped' ? { reason: skipReason(test) } : {}),
    };
  }).sort((a, b) => b.totalMs - a.totalMs);
}

const label = text => text.replace(/[^a-zA-Z0-9 .,:/()_-]/g, ' ').slice(0, 110);
export function renderProfile(rows, suite) {
  const reasons = new Map();
  for (const { reason } of rows) if (reason) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  const lines = ['## Browser profile (' + suite + ')', '',
    'Slowest cases including retries. All case timings are in the browser report artifact.', '',
    '| Test | Project | Seconds | Attempts | Result |', '| --- | --- | ---: | ---: | --- |'];
  const row = t => '| ' + label(t.title) + ' | ' + label(t.project) + ' | ' +
    (t.totalMs / 1000).toFixed(2) + ' | ' + t.attemptsMs.length + ' | ' + t.outcome + ' |';
  lines.push(...rows.filter(t => !t.reason).slice(0, 10).map(row));
  const flaky = rows.filter(t => t.outcome === 'flaky');
  lines.push('', '### Passed after retry (' + flaky.length + ')', '');
  for (const t of flaky.slice(0, 20)) lines.push('- ' + label(t.title) + ' (' + label(t.project) + ')');
  lines.push('', '### Skipped cases by reason', '');
  for (const [reason, count] of [...reasons].sort((a, b) => b[1] - a[1])) lines.push('- ' + reason + ' (' + count + ')');
  if (!reasons.size) lines.push('No skipped cases.');
  return lines.join('\n') + '\n\n';
}

export default class BrowserProfile {
  constructor(options = {}) { this.name = options.compiled ? 'compiled' : 'responsive'; }
  onBegin(_config, suite) { this.suite = suite; }
  onEnd() {
    if (!process.env.GITHUB_STEP_SUMMARY) return;
    const rows = profile(this.suite.allTests());
    mkdirSync('browser-profiles', { recursive: true });
    writeFileSync('browser-profiles/' + this.name + '.json', JSON.stringify(rows, null, 2));
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, renderProfile(rows, this.name));
  }
}
