// Scoped to the two authenticated specs on a disposable local database.
export default class ReaderReport {
  onBegin(_, suite) {
    this.suite = suite;
    console.log('Discovered authenticated cases',suite.allTests().length);
  }
  onTestEnd(test,result) {
    const device=test.parent.project().name;
    const report=result.attachments.find(a=>a.name==='reader-note-save');
    if(report?.body) console.log('READER_SAVE',device,JSON.stringify(JSON.parse(report.body.toString())));
    if(result.status!=='passed') {
      const loc=result.error?.location;
      const msg=result.error?.message || '';
      const warnings=msg.split('\n').filter(l=>l.includes('console.error:'));
      console.log('CSP_DETAILS',warnings.length,warnings.filter(l=>l.includes("The Content Security Policy directive 'upgrade-insecure-requests' is ignored when delivered in a report-only policy.")).length,warnings[0]?.slice(0,150).replace(/[^ a-zA-Z0-9\x27.\-]/g,'_'));
      const marks=msg.match(/(?:Refused to execute script|MIME type|_vercel\/[a-z-]+|\b[45]\d\d\b|ERR_[A-Z_]+|Failed to fetch|Content Security Policy|Mixed Content|blocked by CORS|WebSocket|AuthRetryableFetchError|TypeError|Failed to load resource|Refused to connect|Failed to load analytics|Failed to resolve analytics|Minified React error #\d+|Hydration failed|CSP|localhost|127\.0\.0\.1:54321|Next.js|favicon|woff2)/gi);
      console.log('CLASSIFICATION',Array.from(new Set(marks)).join(','),msg.length);
      console.log('CASE',device,test.title,result.status,loc?.line,result.steps.filter(s=>s.error).map(s=>s.category));
    }
  }
  onEnd() {
    const tests=this.suite.allTests();
    const passed=tests.filter(t=>t.results.length===1&&t.results[0].status==='passed').length;
    const reports=tests.flatMap(t=>t.results).filter(r=>r.attachments.some(a=>a.name==='reader-note-save')).length;
    console.log('AUTHENTICATED',passed,'of',tests.length,'passed on first attempt. Save reports:',reports);
    if (passed!==Number(process.env.EXPECTED)||tests.length!==Number(process.env.EXPECTED)||reports!==2) return {status:'failed'};
  }
}
