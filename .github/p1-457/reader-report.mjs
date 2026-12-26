// Scoped to the two authenticated specs on a disposable local database.
export default class ReaderReport {
  onStdOut(chunk) { if (String(chunk).startsWith('PROBE')) console.log(String(chunk).trim()) }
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
      console.log('CASE',device,test.title,result.status,loc?.line,result.steps.filter(s=>s.error).map(s=>s.category));
    }
  }
  onEnd() {
    const tests=this.suite.allTests();
    const passed=tests.filter(t=>t.results.length===1&&t.results[0].status==='passed').length;
    const reports=tests.flatMap(t=>t.results).filter(r=>r.attachments.some(a=>a.name==='reader-note-save')).length;
    console.log('AUTHENTICATED',passed,'of',tests.length,'passed on first attempt. Save reports:',reports);
    if (passed!==30||tests.length!==30||reports!==6) return {status:'failed'};
  }
}
