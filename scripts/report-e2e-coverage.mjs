import { appendFileSync, readFileSync } from 'node:fs';

// A missing report is a failed run, not evidence of complete coverage.
const report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const stats = report.stats;
if (!stats || !['expected', 'unexpected', 'flaky', 'skipped'].every((key) => Number.isSafeInteger(stats[key]) && stats[key] >= 0)) {
  throw new Error('Playwright report has no valid coverage statistics.');
}
const shard = process.argv[3];
if (shard && !/^[12]\/2$/.test(shard)) throw new Error('Invalid nightly shard.');
const summary = '## Nightly browser coverage' + (shard ? ' for shard ' + shard : '') +
  '\n\nPassed: ' + stats.expected + ', failed: ' + stats.unexpected + ', flaky: ' + stats.flaky +
  ', skipped: ' + stats.skipped + '.\n\n' +
  (shard ? 'Combine both shard reports for the full matrix. ' : '') +
  'Skipped tests are **not verified coverage**. Inspect the HTML report for fixture requirements and skip reasons. This disposable local run does not verify production.\n';
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
if (stats.skipped) console.log('::warning::Browser tests were skipped. See the report for missing fixtures and viewport-specific exclusions.');
if (stats.expected + stats.unexpected + stats.flaky === 0) throw new Error('No browser tests executed.');
if (stats.unexpected) throw new Error('Unexpected browser failures.');
